// A server's certificates for its web side (docs/decisions/0170-signing-in-to-a-server-from-a-browser.md),
// as whoever runs it chooses: its own files (`--tls-cert`, `--tls-key`), read again when they change;
// or, with neither, from Let's Encrypt (ACME, acme-client), kept in its folder (staging's apart) and
// renewed a month before they end, a server starting meanwhile serving the one it has while it asks:
// Let's Encrypt out of reach stops nothing. Let's Encrypt asks over plain HTTP on port 80 (its
// http-01 challenge), where the server answers that and sends everything else to HTTPS. Behind a
// proxy that does HTTPS (`--behind-proxy`), none of this: the proxy has the certificates.
import { createHash } from 'node:crypto';
import { watchFile, unwatchFile } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { join } from 'node:path';
import type { SecureContextOptions } from 'node:tls';
import { absent, writePrivate } from '@kuraa-writer/host';

export interface Certificates {
  /** The certificate and key now. */
  current: SecureContextOptions;
  /** Called with new ones, renewed or changed on the disk. */
  onChange(fn: (tls: SecureContextOptions) => void): void;
  close(): Promise<void>;
}

/** Certificates of one's own, from files: read again when either changes (renewed by another program). */
export async function fromFiles(certFile: string, keyFile: string, log: (m: string) => void = () => undefined): Promise<Certificates> {
  const read = async (): Promise<SecureContextOptions> => ({ cert: await readFile(certFile), key: await readFile(keyFile) });
  let current = await read();
  const listeners: ((tls: SecureContextOptions) => void)[] = [];
  let stamp = digest(current);
  const changed = () => void read().then((next) => {
    const s = digest(next);
    if (s === stamp) return;
    stamp = s;
    current = next;
    log('tls: the certificate changed on the disk: taken');
    for (const fn of listeners) fn(next);
  }, (e: Error) => log(`tls: could not read the certificate again: ${e.message}`));
  // Polled, not watched: a renewal replaces the file (a rename), which a watch on the old one does not see.
  watchFile(certFile, { interval: 60_000 }, changed);
  watchFile(keyFile, { interval: 60_000 }, changed);
  return {
    get current() {
      return current;
    },
    onChange: (fn) => void listeners.push(fn),
    close: async () => {
      unwatchFile(certFile);
      unwatchFile(keyFile);
    },
  };
}

const day = (t: number) => new Date(t).toISOString().slice(0, 10);

const digest = (t: SecureContextOptions) => createHash('sha256').update(String(t.cert)).update(String(t.key)).digest('hex');

export interface AcmeOptions {
  /** The server's folder: the account key and certificates go in `tls/` there. */
  data: string;
  domain: string;
  /** Where Let's Encrypt asks (port 80), and where else is sent: the web side's origin. */
  httpHost: string;
  httpPort: number;
  origin: string;
  /** An address Let's Encrypt writes to before a certificate ends, if renewing fails (optional). */
  email?: string;
  /** Let's Encrypt's staging service: certificates no browser trusts, for trying it out. */
  staging?: boolean;
  /** Tests: an ACME service of their own, in place of Let's Encrypt's. */
  directoryUrl?: string;
  log?: (m: string) => void;
}

const DAY_MS = 24 * 3600_000;
/** Renewed this long before the certificate ends. */
const RENEW_BEFORE_MS = 30 * DAY_MS;

/**
 * Certificates from Let's Encrypt: the ones kept, while they have not ended; else new ones, asked for now (the web
 * side waits for them: its first start). Renewed a month before they end, from then on each day until it works: at
 * start too, but not waited for, the one kept served meanwhile, so that a server starting while Let's Encrypt cannot
 * be reached still starts (its peers too), saying how long its certificate has left.
 */
export async function fromAcme(o: AcmeOptions): Promise<Certificates> {
  const acme = await import('acme-client');
  const log = o.log ?? (() => undefined);
  const dir = join(o.data, 'tls');
  await mkdir(dir, { recursive: true, mode: 0o700 });
  // Staging's certificates, which no browser trusts, kept apart: a start without --acme-staging never serves one.
  const certFile = join(dir, o.staging ? `${o.domain}.staging.crt` : `${o.domain}.crt`);
  const keyFile = join(dir, o.staging ? `${o.domain}.staging.key` : `${o.domain}.key`);
  const accountFile = join(dir, o.staging ? 'account-staging.key' : 'account.key');
  // Port 80: Let's Encrypt's questions; anything else sent to HTTPS.
  const answers = new Map<string, string>();
  const http: Server = createServer((req, res) => {
    const m = /^\/\.well-known\/acme-challenge\/([A-Za-z0-9_-]+)$/.exec(req.url ?? '');
    const answer = m ? answers.get(m[1]!) : undefined;
    if (answer) {
      res.writeHead(200, { 'content-type': 'text/plain' });
      return void res.end(answer);
    }
    res.writeHead(301, { location: `${o.origin}${(req.url ?? '/').startsWith('/') ? req.url : '/'}` });
    res.end();
  });
  await new Promise<void>((done, fail) => {
    http.once('error', (e: NodeJS.ErrnoException) => fail(new Error(e.code === 'EACCES' ? `Port ${o.httpPort} needs leave to be used (Let's Encrypt asks there): see docs/wiki/Servers.md, or use --tls-cert and --tls-key, or --behind-proxy` : `Port ${o.httpPort}: ${e.message}`)));
    http.listen(o.httpPort, o.httpHost, () => done());
  });

  /** The certificate kept, and when it ends, if it has not ended. */
  const kept = async (): Promise<{ tls: SecureContextOptions; ends: number } | null> => {
    try {
      const cert = await readFile(certFile);
      const key = await readFile(keyFile);
      const info = acme.crypto.readCertificateInfo(cert);
      // One of staging's under production's names (they were not kept apart before): not taken, but asked for anew.
      if (!o.staging && (info.issuer.commonName ?? '').includes('(STAGING)')) return null;
      const ends = info.notAfter.getTime();
      return ends > Date.now() ? { tls: { cert, key }, ends } : null;
      // eslint-disable-next-line kuraa/read-not-absent -- a certificate asked for anew
    } catch {
      return null;
    }
  };
  const ask = async (): Promise<{ tls: SecureContextOptions; ends: number }> => {
    // Made only where there is none (0832): one that cannot be read is thrown, never written over by a new account's.
    let accountKey = await readFile(accountFile).catch((e) => absent<Buffer | null>(e, null));
    if (!accountKey) {
      accountKey = await acme.crypto.createPrivateEcdsaKey();
      await writePrivate(accountFile, accountKey.toString());
    }
    const client = new acme.Client({ directoryUrl: o.directoryUrl ?? (o.staging ? acme.directory.letsencrypt.staging : acme.directory.letsencrypt.production), accountKey });
    const [key, csr] = await acme.crypto.createCsr({ commonName: o.domain, altNames: [o.domain] }, await acme.crypto.createPrivateEcdsaKey());
    log(`tls: asking Let's Encrypt${o.staging ? ' (staging)' : ''} for a certificate for ${o.domain}…`);
    const cert = await client.auto({
      csr,
      ...(o.email ? { email: o.email } : {}),
      termsOfServiceAgreed: true,
      challengePriority: ['http-01'],
      challengeCreateFn: async (_authz, challenge, keyAuthorization) => void answers.set(challenge.token, keyAuthorization),
      challengeRemoveFn: async (_authz, challenge) => void answers.delete(challenge.token),
    });
    await writePrivate(keyFile, key.toString());
    await writePrivate(certFile, cert);
    const ends = acme.crypto.readCertificateInfo(cert).notAfter.getTime();
    log(`tls: a certificate for ${o.domain} from Let's Encrypt, until ${day(ends)}`);
    return { tls: { cert: Buffer.from(cert), key }, ends };
  };

  let current: SecureContextOptions;
  let ends: number;
  try {
    ({ tls: current, ends } = (await kept()) ?? (await ask()));
  } catch (e) {
    await new Promise<void>((done) => http.close(() => done()));
    throw new Error(`Could not get a certificate for ${o.domain} from Let's Encrypt: ${(e as Error).message}. Its name must lead to this computer, and port ${o.httpPort} be open to the internet`, { cause: e });
  }
  const listeners: ((tls: SecureContextOptions) => void)[] = [];
  let renewing = false;
  const renew = async () => {
    if (renewing || ends - Date.now() > RENEW_BEFORE_MS) return;
    renewing = true;
    try {
      ({ tls: current, ends } = await ask());
      for (const fn of listeners) fn(current);
    } catch (e) {
      // Said each time, plainly: browsers refuse the server once it ends.
      const left = Math.floor((ends - Date.now()) / DAY_MS);
      log(`tls: could not renew the certificate for ${o.domain}, which ${left > 0 ? `ends in ${left} day${left === 1 ? '' : 's'}` : left === 0 ? 'ends today' : 'has ended'} (${day(ends)}): ${(e as Error).message}. Tried again tomorrow; its name must lead to this computer, and port ${o.httpPort} be open to the internet`);
    } finally {
      renewing = false;
    }
  };
  if (ends - Date.now() <= RENEW_BEFORE_MS) {
    log(`tls: the certificate kept for ${o.domain} ends on ${day(ends)}: served while a new one is asked for`);
    void renew();
  }
  const timer = setInterval(() => void renew(), DAY_MS);
  timer.unref();
  return {
    get current() {
      return current;
    },
    onChange: (fn) => void listeners.push(fn),
    close: async () => {
      clearInterval(timer);
      // Its connections ended now, not waited for (a browser keeps one open).
      const closed = new Promise<void>((done) => http.close(() => done()));
      http.closeAllConnections();
      await closed;
    },
  };
}
