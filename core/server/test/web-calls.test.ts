// The sign-in page's API and an account's calls (0170, 0611, 0643), as the wire has them (0831 R4): each call's
// refusals its own (status and words), a call no one knows refused as each asks (a session first; POST first), anything
// that went wrong said as that and logged, never its message. A server device's store and the accounts stood in for.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Web } from '../src/web.js';
import { AccountRefused } from '../src/accounts.js';

const dirs: string[] = [];
const closing: Web[] = [];
afterEach(async () => {
  for (const w of closing.splice(0)) await w.close();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const COOKIE = '__Host-kuraa=signed-in';

async function site(accounts: object | null = null): Promise<{ ask: (method: string, path: string, o?: { body?: string; type?: string; signedIn?: boolean }) => Promise<Response>; logged: string[]; read: string[] }> {
  const staticDir = mkdtempSync(join(tmpdir(), 'kuraa-web-calls-'));
  dirs.push(staticDir);
  writeFileSync(join(staticDir, 'auth.html'), '<!doctype html><title>Sign in</title>');
  const logged: string[] = [];
  // Each session read, by its cookie: one, signed in lately elsewhere than on a shared computer, but not confirmed now.
  const read: string[] = [];
  const signedIn = { serverDevice: { id: 'ab'.repeat(16), name: 'Ada', kind: 'person', person: 'cd'.repeat(32) }, session: { hash: 'h', shared: false } };
  const serverDevices = {
    onSessionsEnded: () => undefined,
    onDied: () => undefined,
    session: async () => null,
    sessionOf: async (cookie: string | undefined) => (read.push(String(cookie)), cookie === 'signed-in' ? signedIn : null),
    findPasskey: async () => null,
    sealedBy: async () => {
      throw new Error('the store is broken');
    },
    endSessions: async () => undefined,
  };
  const web = new Web({ domain: 'localhost', origin: 'http://localhost', host: '127.0.0.1', port: 0, staticDir, serverDevices: serverDevices as never, server: {} as never, serverKey: 'ab'.repeat(32), name: 'Field server', accounts: accounts as never, log: (m) => logged.push(m) });
  const { port } = await web.start();
  closing.push(web);
  const ask = (method: string, path: string, o: { body?: string; type?: string; signedIn?: boolean } = {}) =>
    fetch(`http://127.0.0.1:${port}${path}`, {
      method,
      redirect: 'manual',
      headers: { origin: 'http://localhost', ...(o.body !== undefined ? { 'content-type': o.type ?? 'application/json' } : {}), ...(o.signedIn ? { cookie: COOKIE } : {}) },
      ...(o.body !== undefined ? { body: o.body } : {}),
    });
  return { ask, logged, read };
}

const said = async (r: Response) => [r.status, await r.json()];

describe('the sign-in page’s API (0170, 0702)', () => {
  it('asks a session of a call it does not know, and with one says there is none', async () => {
    const { ask } = await site();
    expect(await said(await ask('GET', '/auth/api/nothing'))).toEqual([401, { error: 'Sign in first' }]);
    expect(await said(await ask('GET', '/auth/api/nothing', { signedIn: true }))).toEqual([404, { error: 'Not found' }]);
    // An open call's path by another method is none of them.
    expect(await said(await ask('GET', '/auth/api/signin'))).toEqual([401, { error: 'Sign in first' }]);
    expect(await said(await ask('GET', '/auth/api/signin', { signedIn: true }))).toEqual([404, { error: 'Not found' }]);
    expect(await said(await ask('DELETE', '/auth/api/passkeys/abc'))).toEqual([401, { error: 'Sign in first' }]);
  });

  it('reads a session once for a call that asks one, and none for an open call', async () => {
    const { ask, read } = await site();
    expect(await said(await ask('POST', '/auth/api/signout', { signedIn: true }))).toEqual([200, { ok: true }]);
    expect(read).toEqual(['signed-in']);
    read.length = 0;
    expect((await ask('POST', '/auth/api/signin', { signedIn: true })).status).toBe(200);
    expect(read).toEqual([]);
  });

  it('refuses as each call says: what it is sent, a link gone, a change not confirmed', async () => {
    const { ask } = await site();
    expect(await said(await ask('POST', '/auth/api/device', { body: '{' }))).toEqual([400, { error: 'Invalid JSON' }]);
    expect(await said(await ask('POST', '/auth/api/device', { body: 'token', type: 'text/plain' }))).toEqual([415, { error: 'A request with a body says it is JSON (content-type: application/json)' }]);
    expect(await said(await ask('POST', '/auth/api/device', { body: JSON.stringify({ token: 'x'.repeat(300 * 1024) }) }))).toEqual([413, { error: 'Request too large' }]);
    expect(await said(await ask('POST', '/auth/api/device', { body: JSON.stringify({ token: 'gone' }) }))).toEqual([404, { error: 'This link was used already, or is too old: make this server one of your devices again, from the Kuraa app' }]);
    expect(await said(await ask('POST', '/auth/api/device/finish', { body: '{}' }))).toEqual([400, { error: 'Start again' }]);
    expect(await said(await ask('POST', '/auth/api/signin/finish', { body: '{}' }))).toEqual([400, { error: 'This took too long: start again' }]);
    expect(await said(await ask('POST', '/auth/api/passkeys', { signedIn: true }))).toEqual([403, { error: 'Confirm it is you with your passkey first', confirm: true }]);
    expect(await said(await ask('POST', '/auth/api/confirm/finish', { body: '{}', signedIn: true }))).toEqual([400, { error: 'This took too long: start again' }]);
  });

  it('says that something went wrong, and logs it, never its message', async () => {
    const { ask, logged } = await site();
    expect(await said(await ask('GET', '/auth/api/me', { signedIn: true }))).toEqual([500, { error: 'Something went wrong on the server' }]);
    expect(logged.some((m) => m.includes('GET /auth/api/me: the store is broken'))).toBe(true);
  });
});

describe('an account’s calls (0611, 0643)', () => {
  const accounts = {
    forget: () => undefined,
    confirm: async () => {
      throw new AccountRefused(429, 'Too many tries at this code', { retryAfter: 30 });
    },
    signIn: async () => {
      throw new Error('the accounts are broken');
    },
    keepYou: async (body: unknown) => ({ kept: body }),
  };

  it('takes only POST, and says which calls there are not', async () => {
    const { ask } = await site(accounts);
    expect(await said(await ask('GET', '/auth/api/account/you'))).toEqual([405, { error: 'POST' }]);
    expect(await said(await ask('GET', '/auth/api/account/nothing'))).toEqual([405, { error: 'POST' }]);
    expect(await said(await ask('POST', '/auth/api/account/nothing', { body: '{}' }))).toEqual([404, { error: 'No such call' }]);
    expect(await said(await ask('POST', '/auth/api/account'))).toEqual([404, { error: 'No such call' }]);
    // Its body read before the call is chosen.
    expect(await said(await ask('POST', '/auth/api/account/nothing', { body: '{' }))).toEqual([400, { error: 'Invalid JSON' }]);
  });

  it('answers each call with what it gives, and refuses as each refuses', async () => {
    const { ask, logged } = await site(accounts);
    expect(await said(await ask('POST', '/auth/api/account/you', { body: JSON.stringify({ a: 1 }) }))).toEqual([200, { kept: { a: 1 } }]);
    const refused = await ask('POST', '/auth/api/account/confirm', { body: '{}' });
    expect(refused.headers.get('retry-after')).toBe('30');
    expect(await said(refused)).toEqual([429, { error: 'Too many tries at this code', retryAfter: 30 }]);
    expect(await said(await ask('POST', '/auth/api/account/passkey/used', { body: '{}' }))).toEqual([400, { error: 'This took too long: start again' }]);
    expect(await said(await ask('POST', '/auth/api/account/signin', { body: '{}' }))).toEqual([500, { error: 'Something went wrong on the server' }]);
    expect(logged.some((m) => m.includes('POST /auth/api/account/signin: the accounts are broken'))).toBe(true);
  });
});
