// A server's certificates from Let's Encrypt (tls.ts): what a start takes of those kept, with Let's Encrypt out of
// reach (an ACME service at an address where nothing answers). Certificates made by openssl, self-signed.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as acme from 'acme-client';
import { fromAcme, type Certificates } from '../src/tls.js';

// Nothing answering is said at once: acme-client tries again for a minute and more before it gives up.
const settings = (acme.axios.defaults as unknown as { acmeSettings: { retryMaxAttempts: number } }).acmeSettings;
const retries = settings.retryMaxAttempts;
beforeAll(() => {
  settings.retryMaxAttempts = 0;
});
afterAll(() => {
  settings.retryMaxAttempts = retries;
});

const dirs: string[] = [];
const open: Certificates[] = [];
afterEach(async () => {
  for (const c of open.splice(0)) await c.close();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** A server's folder, with a certificate kept in it under `name` (`<domain>.crt` and `.key`), issued by `issuer`, ending in `days`. */
function withCertificate(name: string, days: number, issuer = 'localhost'): string {
  const data = mkdtempSync(join(tmpdir(), 'kuraa-tls-'));
  dirs.push(data);
  mkdirSync(join(data, 'tls'));
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', String(days), '-subj', `/CN=${issuer}`, '-keyout', join(data, 'tls', `${name}.key`), '-out', join(data, 'tls', `${name}.crt`)], { stdio: 'ignore' });
  return data;
}

/** Certificates as a server's start takes them, Let's Encrypt not to be reached. */
async function start(data: string, said: string[], staging = false): Promise<Certificates> {
  const c = await fromAcme({ data, domain: 'localhost', httpHost: '127.0.0.1', httpPort: 0, origin: 'https://localhost', directoryUrl: 'http://127.0.0.1:9/directory', staging, log: (m) => said.push(m) });
  open.push(c);
  return c;
}

describe('certificates from Let’s Encrypt', () => {
  it('serves one kept that ends within the month while Let’s Encrypt cannot be reached, saying so', async () => {
    const data = withCertificate('localhost', 10);
    const said: string[] = [];
    const certs = await start(data, said);
    expect(String(certs.current.cert)).toBe(readFileSync(join(data, 'tls', 'localhost.crt'), 'utf8'));
    expect(said.join('\n')).toMatch(/the certificate kept for localhost ends on \d{4}-\d\d-\d\d: served while a new one is asked for/);
    await expect.poll(() => said.join('\n'), { timeout: 10_000 }).toMatch(/could not renew the certificate for localhost, which ends in (9|10) days/);
  });

  it('keeps staging’s certificates apart: a start without --acme-staging never serves one', async () => {
    // Kept by a server that tried staging first, under production's names (before they were apart): not served.
    const before = withCertificate('localhost', 60, '(STAGING) Ersatz Edamame E1');
    await expect(start(before, [])).rejects.toThrow('Could not get a certificate for localhost');
    // Staging's own, where staging keeps it now: served with --acme-staging, and only then.
    const data = withCertificate('localhost.staging', 60, '(STAGING) Ersatz Edamame E1');
    const said: string[] = [];
    expect(String((await start(data, said, true)).current.cert)).toBe(readFileSync(join(data, 'tls', 'localhost.staging.crt'), 'utf8'));
    expect(said).toEqual([]);
    await expect(start(data, [])).rejects.toThrow('Could not get a certificate for localhost');
  });
});
