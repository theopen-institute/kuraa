// Vaults in the app (0620): a host's routes (/api/person/account/…) against a server's web side keeping vaults it
// cannot open. An identity made in a vault on one device, signed in to on another by its password (OPAQUE, run on the
// device); an act needing the identity's key done there by the password; the password changed; the identity taken back
// to a device, then moved into a vault again. And an account at the same server still signed in to, a vault tried first.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startHost, type RunningHost } from '../../host/test/kuraa-host.js';
import { Accounts } from '../src/accounts.js';
import type { Mail } from '../src/mail.js';
import { Web } from '../src/web.js';

const SERVER = 'ee'.repeat(32);
const PASSWORD = 'correct horse battery';
const NEXT = 'staple the battery again';
const dirs: string[] = [];
const closing: { close(): Promise<unknown> }[] = [];
afterEach(async () => {
  for (const c of closing.splice(0)) await c.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});
const tmp = (prefix: string) => {
  const d = mkdtempSync(join(tmpdir(), prefix));
  dirs.push(d);
  return d;
};

const call = (r: RunningHost, path: string, body?: unknown, headers: Record<string, string> = {}) =>
  fetch(r.url + path, { method: body === undefined ? 'GET' : 'POST', headers: { authorization: `Bearer ${r.token}`, 'content-type': 'application/json', ...headers }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
const json = async <T = Record<string, unknown>>(r: Response): Promise<T> => (await r.json()) as T;
type Identity = { id: string; name: string; keyHere: string | null } | null;
const identityOf = async (h: RunningHost) => (await json<{ person: { identity: Identity } }>(await call(h, '/api/person'))).person.identity;
const lent = (password: string) => ({ 'x-kuraa-account-password': Buffer.from(password).toString('base64url') });

async function serverWithVaults() {
  const mails: Mail[] = [];
  const clock = { now: Date.now() };
  const dir = tmp('kuraa-vault-app-server-');
  const accounts = new Accounts({ file: join(dir, 'accounts.json'), mail: async (m) => void mails.push(m), serverKey: SERVER, name: 'Field server', origin: 'http://localhost', now: () => clock.now });
  const seats = { onSessionsEnded: () => undefined, session: async () => null, sessionOf: async () => null };
  const site = new Web({ accounts, domain: 'localhost', origin: 'http://localhost', host: '127.0.0.1', port: 0, staticDir: '/nonexistent', seats: seats as never, server: {} as never, serverKey: SERVER, name: 'Field server' });
  const { port } = await site.start();
  closing.push(site);
  return { accounts, mails, clock, dir, server: `http://127.0.0.1:${port}` };
}

async function device() {
  const h = await startHost({ dir: tmp('kuraa-vault-app-ws-'), init: true, managePerson: true, personFile: join(tmp('kuraa-vault-app-person-'), 'person.json') });
  closing.push(h);
  return h;
}

async function prove(h: RunningHost, s: Awaited<ReturnType<typeof serverWithVaults>>, email: string) {
  s.clock.now += 61_000;
  const asked = await call(h, '/api/person/account/passcode', { server: s.server, email });
  expect(asked.status).toBe(202);
  const { id } = await json<{ id: string }>(asked);
  const code = /\b(\d{8})\b/.exec(s.mails.at(-1)!.text)![1];
  return (await json<{ proof: string }>(await call(h, '/api/person/account/confirm', { server: s.server, id, code }))).proof;
}

describe('vaults in the app', { timeout: 120_000 }, () => {
  it('makes an identity in a vault, signs in to it elsewhere, lends its key for an act, changes its password, and moves it out and in', async () => {
    const s = await serverWithVaults();
    const laptop = await device();
    expect(await json(await call(laptop, '/api/person/account/server', { server: s.server }))).toMatchObject({ accounts: { vaults: true } });

    // Made in a vault: the identity made on the laptop, moved into the vault; the laptop vouched for, holding no key.
    const proof = await prove(laptop, s, 'ada@example.org');
    const made = await call(laptop, '/api/person/account/create', { server: s.server, email: 'ada@example.org', proof, password: PASSWORD, name: 'Ada', vault: true });
    expect(made.status).toBe(201);
    const ada = await identityOf(laptop);
    expect(ada).toMatchObject({ name: 'Ada', keyHere: null });
    expect(await json(await call(laptop, '/api/person/account'))).toMatchObject({ account: { server: s.server, email: 'ada@example.org', vault: true, opaqueKey: expect.any(String) } });
    expect(await s.accounts.vaults.list()).toMatchObject([{ email: 'ada@example.org', person: ada!.id, pending: false }]);
    expect(await s.accounts.list()).toEqual([]);
    // The server never had the password.
    expect(readFileSync(join(s.dir, 'vaults.json'), 'utf8')).not.toContain(PASSWORD);

    // Another device signs in by the password: the vault opened there, the device vouched for by the key in it.
    const phone = await device();
    const wrong = await call(phone, '/api/person/account/sign-in', { server: s.server, email: 'ada@example.org', password: 'not the password' });
    expect([wrong.status, (await json<{ error: string }>(wrong)).error]).toEqual([400, 'That address and password do not match']);
    expect((await call(phone, '/api/person/account/sign-in', { server: s.server, email: 'ada@example.org', password: PASSWORD })).status).toBe(200);
    expect(await identityOf(phone)).toMatchObject({ id: ada!.id, keyHere: null });
    expect(s.mails.at(-1)!.subject).toMatch(/opened your vault/);

    // An act needing the identity's key: done with the password, the vault opened for it; held for that request alone.
    expect((await call(phone, '/api/person/export')).status).toBe(428);
    expect((await call(phone, '/api/person/export', undefined, lent('not the password'))).status).toBe(400);
    const mailed = s.mails.length;
    expect((await call(phone, '/api/person/export', undefined, lent(PASSWORD))).status).toBe(200);
    expect((await call(phone, '/api/person/export')).status).toBe(428);
    // Each opening mailed, whatever it said it was for; and seen from the laptop, in Settings › You.
    expect(s.mails.slice(mailed).map((m) => m.subject)).toEqual([expect.stringMatching(/opened your vault/)]);
    const seen = await json<{ account: { openings: { for: string }[] } }>(await call(laptop, '/api/person/account'));
    expect(seen.account.openings.map((o) => o.for)).toEqual(['check', 'sign-in', 'act']);
    // Not to anyone else: an ask not signed by a device the vault's key vouched for is refused.
    expect((await fetch(`${s.server}/auth/api/account/vault/openings`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'ada@example.org', key: 'ab'.repeat(32), vouch: '00'.repeat(64), name: 'Ada', at: s.clock.now, sig: '00'.repeat(64) }) })).status).toBe(403);

    // The password changed on the phone: the old one opens nothing, the new one opens it, on the laptop too.
    expect((await call(phone, '/api/person/account/password', { password: PASSWORD, next: NEXT })).status).toBe(200);
    expect((await call(laptop, '/api/person/export', undefined, lent(PASSWORD))).status).toBe(400);
    expect((await call(laptop, '/api/person/export', undefined, lent(NEXT))).status).toBe(200);

    // Taken back to the laptop: held there, no recovery key made (the vault never had it); the vault deleted.
    const out = await call(laptop, '/api/person/account/move-out', { password: NEXT });
    expect(out.status).toBe(200);
    const taken = await json(out);
    expect(taken).toMatchObject({ recoveryMade: false });
    expect(taken).not.toHaveProperty('leftOnServer');
    expect((await identityOf(laptop))?.keyHere).toBeTruthy();
    expect(await json(await call(laptop, '/api/person/account'))).toEqual({ account: null });
    expect(await s.accounts.vaults.list()).toEqual([]);

    // And moved into a vault again, from the laptop holding it.
    const again = await prove(laptop, s, 'ada@example.org');
    expect((await call(laptop, '/api/person/account/move-in', { server: s.server, email: 'ada@example.org', proof: again, password: PASSWORD, vault: true })).status).toBe(200);
    expect(await identityOf(laptop)).toMatchObject({ id: ada!.id, keyHere: null });
    expect(await s.accounts.vaults.list()).toMatchObject([{ email: 'ada@example.org', person: ada!.id, pending: false }]);
    expect((await call(laptop, '/api/person/export', undefined, lent(PASSWORD))).status).toBe(200);
  });

  it('takes the identity back by its recovery key when the password is forgotten, the vault deleted', async () => {
    const s = await serverWithVaults();
    const laptop = await device();
    const proof = await prove(laptop, s, 'di@example.org');
    expect((await call(laptop, '/api/person/account/create', { server: s.server, email: 'di@example.org', proof, password: PASSWORD, name: 'Di', vault: true })).status).toBe(201);
    // A forgotten password: no passcode can reset a vault, and the mail says to use the recovery key.
    s.clock.now += 61_000;
    expect((await call(laptop, '/api/person/account/passcode', { server: s.server, email: 'di@example.org', reset: true })).status).toBe(202);
    expect(s.mails.at(-1)!.subject).toMatch(/cannot be reset/);
    expect(s.mails.at(-1)!.text).not.toMatch(/\b\d{8}\b/);
    // The recovery key, made on the laptop with the identity, takes it back there.
    const { line } = await json<{ line: string }>(await call(laptop, '/api/person/recovery'));
    expect((await call(laptop, '/api/person/recover', { line })).status).toBe(200);
    expect((await identityOf(laptop))?.keyHere).toBeTruthy();
    expect(await json(await call(laptop, '/api/person/account'))).toEqual({ account: null });
    expect(await s.accounts.vaults.list()).toEqual([]);
  });

  it('signs in to an account at a server keeping vaults, counting a wrong password once', async () => {
    const s = await serverWithVaults();
    const laptop = await device();
    const proof = await prove(laptop, s, 'bo@example.org');
    expect((await call(laptop, '/api/person/account/create', { server: s.server, email: 'bo@example.org', proof, password: PASSWORD, name: 'Bo' })).status).toBe(201);
    const phone = await device();
    // Four wrong passwords: under the five an address has before it waits, as each is counted once.
    for (let i = 0; i < 4; i++) expect((await call(phone, '/api/person/account/sign-in', { server: s.server, email: 'bo@example.org', password: `wrong ${i} password` })).status).toBe(400);
    expect((await call(phone, '/api/person/account/sign-in', { server: s.server, email: 'bo@example.org', password: PASSWORD })).status).toBe(200);
    expect(await json(await call(phone, '/api/person/account'))).toEqual({ account: { server: s.server, email: 'bo@example.org' } });
  });
});
