// A server's certificates for its web side (docs/decisions/0170-signing-in-to-a-server-from-a-browser.md),
// as whoever runs it chooses: its own files (`--tls-cert`, `--tls-key`), read again when they change;
// or, with neither, from Let's Encrypt (ACME, acme-client), kept in its folder and renewed a month
// before they end. Let's Encrypt asks over plain HTTP on port 80 (its http-01 challenge), where the
// server answers that and sends everything else to HTTPS. Behind a proxy that does HTTPS
// (`--behind-proxy`), none of this: the proxy has the certificates.
import { createHash } from 'node:crypto';
import { watchFile, unwatchFile } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { join } from 'node:path';
import type { SecureContextOptions } from 'node:tls';
import { writePrivate } from '@kuraa/host';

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
  log?: (m: string) => void;
}

/** Renewed this long before the certificate ends. */
const RENEW_BEFORE_MS = 30 * 24 * 3600_000;

/**
 * Certificates from Let's Encrypt: the ones kept, if they last a month more; else
 * new ones, asked for now (the web side waits for them, its first start). Looked
 * at again each day.
 */
export async function fromAcme(o: AcmeOptions): Promise<Certificates> {
  const acme = await import('acme-client');
  const log = o.log ?? (() => undefined);
  const dir = join(o.data, 'tls');
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const certFile = join(dir, `${o.domain}.crt`);
  const keyFile = join(dir, `${o.domain}.key`);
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
    http.once('error', (e: NodeJS.ErrnoException) => fail(new Error(e.code === 'EACCES' ? `Port ${o.httpPort} needs leave to be used (Let's Encrypt asks there): see the README, or use --tls-cert and --tls-key, or --behind-proxy` : `Port ${o.httpPort}: ${e.message}`)));
    http.listen(o.httpPort, o.httpHost, () => done());
  });

  const kept = async (): Promise<SecureContextOptions | null> => {
    try {
      const cert = await readFile(certFile);
      const key = await readFile(keyFile);
      const info = acme.crypto.readCertificateInfo(cert);
      if (info.notAfter.getTime() - Date.now() < RENEW_BEFORE_MS) return null;
      return { cert, key };
    } catch {
      return null;
    }
  };
  const ask = async (): Promise<SecureContextOptions> => {
    let accountKey: Buffer;
    try {
      accountKey = await readFile(accountFile);
    } catch {
      accountKey = await acme.crypto.createPrivateEcdsaKey();
      await writePrivate(accountFile, accountKey.toString());
    }
    const client = new acme.Client({ directoryUrl: o.staging ? acme.directory.letsencrypt.staging : acme.directory.letsencrypt.production, accountKey });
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
    log(`tls: a certificate for ${o.domain} from Let's Encrypt, until ${acme.crypto.readCertificateInfo(cert).notAfter.toISOString().slice(0, 10)}`);
    return { cert: Buffer.from(cert), key };
  };

  let current: SecureContextOptions;
  try {
    current = (await kept()) ?? (await ask());
  } catch (e) {
    await new Promise<void>((done) => http.close(() => done()));
    throw new Error(`Could not get a certificate for ${o.domain} from Let's Encrypt: ${(e as Error).message}. Its name must lead to this computer, and port ${o.httpPort} be open to the internet`, { cause: e });
  }
  const listeners: ((tls: SecureContextOptions) => void)[] = [];
  const timer = setInterval(() => void (async () => {
    if (await kept()) return;
    try {
      current = await ask();
      for (const fn of listeners) fn(current);
    } catch (e) {
      log(`tls: could not renew the certificate (tried again tomorrow): ${(e as Error).message}`);
    }
  })(), 24 * 3600_000);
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
