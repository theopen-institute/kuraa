// Accounts in the app (0611): a host's routes (/api/person/account/…) against a server's web side keeping accounts, as
// Settings › You and the welcome use them. An account made on one device, signed in to on another; an act needing the
// identity's key done there by the account's password; the identity taken back to a device, then moved to an account
// again.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startHost, type RunningHost } from '../../host/test/kuraa-host.js';
import { Accounts } from '../src/accounts.js';
import type { Mail } from '../src/mail.js';
import { Web } from '../src/web.js';

const SERVER = 'ee'.repeat(32);
const PASSWORD = 'correct horse battery';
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

async function serverWithAccounts() {
  const mails: Mail[] = [];
  const clock = { now: Date.now() };
  const accounts = new Accounts({ file: join(tmp('kuraa-account-app-server-'), 'accounts.json'), mail: async (m) => void mails.push(m), serverKey: SERVER, name: 'Field server', origin: 'http://localhost', now: () => clock.now });
  const seats = { onSessionsEnded: () => undefined, session: async () => null, sessionOf: async () => null };
  const site = new Web({ accounts, domain: 'localhost', origin: 'http://localhost', host: '127.0.0.1', port: 0, staticDir: '/nonexistent', seats: seats as never, server: {} as never, serverKey: SERVER, name: 'Field server' });
  const { port } = await site.start();
  closing.push(site);
  return { accounts, mails, clock, server: `http://127.0.0.1:${port}` };
}

/** A device of the person's: a host managing its own person file, with no identity yet. */
async function device() {
  const h = await startHost({ dir: tmp('kuraa-account-app-ws-'), init: true, managePerson: true, personFile: join(tmp('kuraa-account-app-person-'), 'person.json') });
  closing.push(h);
  return h;
}

/** An address proved through the host, as the page asks: its proof. */
async function prove(h: RunningHost, s: Awaited<ReturnType<typeof serverWithAccounts>>, email: string) {
  s.clock.now += 61_000;
  const asked = await call(h, '/api/person/account/passcode', { server: s.server, email });
  expect(asked.status).toBe(202);
  const { id } = await json<{ id: string }>(asked);
  const code = /\b(\d{8})\b/.exec(s.mails.at(-1)!.text)![1];
  return (await json<{ proof: string }>(await call(h, '/api/person/account/confirm', { server: s.server, id, code }))).proof;
}

describe('accounts in the app', { timeout: 60_000 }, () => {
  it('makes an account, signs in to it on another device, lends the key for an act, and moves the identity back and forth', async () => {
    const s = await serverWithAccounts();
    const laptop = await device();

    // The server says it keeps accounts.
    const said = await json<{ name: string; accounts: { passwordLeast: number } }>(await call(laptop, '/api/person/account/server', { server: s.server }));
    expect(said).toMatchObject({ name: 'Field server', accounts: { passwordLeast: 10 } });

    // Made: the identity is the server's; this device vouched for.
    const proof = await prove(laptop, s, 'ada@example.org');
    expect((await call(laptop, '/api/person/account/create', { server: s.server, email: 'Ada@Example.org', proof, password: PASSWORD, name: 'Ada' })).status).toBe(201);
    const made = await identityOf(laptop);
    expect(made).toMatchObject({ name: 'Ada', keyHere: null });
    expect(await json(await call(laptop, '/api/person/account'))).toEqual({ account: { server: s.server, email: 'ada@example.org' } });

    // Another device signs in: the same identity, vouched for by the server.
    const phone = await device();
    const wrong = await call(phone, '/api/person/account/sign-in', { server: s.server, email: 'ada@example.org', password: 'not the password' });
    expect([wrong.status, (await json<{ error: string }>(wrong)).error]).toEqual([400, 'That address and password do not match']);
    expect((await call(phone, '/api/person/account/sign-in', { server: s.server, email: 'ada@example.org', password: PASSWORD })).status).toBe(200);
    expect(await identityOf(phone)).toMatchObject({ id: made!.id, keyHere: null });

    // An act needing the identity's key (its line copied): asked for, then done with the account's password.
    const asked = await call(phone, '/api/person/export');
    expect(asked.status).toBe(428);
    expect(await json(asked)).toMatchObject({ needIdentity: true });
    const lent = (password: string) => ({ 'x-kuraa-account-password': Buffer.from(password).toString('base64url') });
    expect((await call(phone, '/api/person/export', undefined, lent('not the password'))).status).toBe(400);
    const line = await call(phone, '/api/person/export', undefined, lent(PASSWORD));
    expect(line.status).toBe(200);
    expect((await json<{ line: string }>(line)).line).toMatch(/^kuraa-id:/);
    // Held for that request alone.
    expect((await call(phone, '/api/person/export')).status).toBe(428);

    // The address changed on the laptop: the phone, knowing the old one, still reaches the account by the identity's id,
    // and learns the new address from the server's answer.
    const moved = await prove(laptop, s, 'ada@elsewhere.org');
    expect((await call(laptop, '/api/person/account/email', { proof: moved, password: PASSWORD })).status).toBe(200);
    expect(await json(await call(laptop, '/api/person/account'))).toEqual({ account: { server: s.server, email: 'ada@elsewhere.org' } });
    expect(s.mails.slice(-2).map((m) => m.to)).toEqual(['ada@example.org', 'ada@elsewhere.org']);
    expect((await call(phone, '/api/person/export', undefined, lent(PASSWORD))).status).toBe(200);
    expect(await json(await call(phone, '/api/person/account'))).toEqual({ account: { server: s.server, email: 'ada@elsewhere.org' } });

    // The phone removed from the laptop, by the password: the server no longer counts it among the account's devices,
    // and a removal not signed by the identity is refused.
    const phoneKey = (await json<{ person: { signing: string } }>(await call(phone, '/api/person'))).person.signing;
    expect(await s.accounts.list()).toMatchObject([{ devices: 2 }]);
    expect((await fetch(`${s.server}/auth/api/account/devices/forget`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'ada@elsewhere.org', key: phoneKey, sig: '00'.repeat(64) }) })).status).toBe(403);
    expect((await call(laptop, '/api/person/revoke', { key: phoneKey }, lent(PASSWORD))).status).toBe(200);
    expect(await s.accounts.list()).toMatchObject([{ devices: 1 }]);

    // Taken back to the laptop: held there now, a new recovery key made; the account gone.
    const out = await call(laptop, '/api/person/account/move-out', { password: PASSWORD });
    expect(out.status).toBe(200);
    expect(await json(out)).toMatchObject({ recoveryMade: true });
    expect((await identityOf(laptop))?.keyHere).toBeTruthy();
    expect(await json(await call(laptop, '/api/person/account'))).toEqual({ account: null });
    expect(await s.accounts.list()).toEqual([]);

    // And moved to an account again, from the laptop holding it: the server holds it, the laptop vouched for.
    const again = await prove(laptop, s, 'ada@example.org');
    expect((await call(laptop, '/api/person/account/move-in', { server: s.server, email: 'ada@example.org', proof: again, password: PASSWORD })).status).toBe(200);
    expect(await identityOf(laptop)).toMatchObject({ id: made!.id, keyHere: null });
    expect(await s.accounts.list()).toMatchObject([{ email: 'ada@example.org', person: made!.id }]);

    // Recovered with the recovery key the laptop made as it took the identity back (it stays the person's): the account,
    // whose key acts as no one now, deleted on the log that shows it; the laptop holds the identity, no longer the account's.
    const { line: recovery } = await json<{ line: string }>(await call(laptop, '/api/person/recovery'));
    expect((await call(laptop, '/api/person/recover', { line: recovery })).status).toBe(200);
    expect((await identityOf(laptop))?.keyHere).toBeTruthy();
    expect(await json(await call(laptop, '/api/person/account'))).toEqual({ account: null });
    expect(await s.accounts.list()).toEqual([]);
    expect(s.mails.at(-1)!.subject).toMatch(/was deleted/);
  });

  it('makes an account from an invitation, its token as the mail\'s link gives it (0639)', async () => {
    const s = await serverWithAccounts();
    const laptop = await device();
    await s.accounts.invite({ email: 'cy@example.org', name: 'Cy' }, { id: 'owner', name: 'The owner' });
    const link = new URL(/https?:\/\/\S+\/auth\/invitation#\S+/.exec(s.mails.at(-1)!.text)![0]);
    const given = new URLSearchParams(link.hash.slice(1));
    expect(given.get('email')).toBe('cy@example.org');
    expect(given.get('name')).toBe('Cy');
    const invite = given.get('invite')!;
    // A wrong token refused; the right one gives the proof an address's passcode gives, and the name the owner gave.
    expect((await call(laptop, '/api/person/account/invitation', { server: s.server, email: 'cy@example.org', invite: 'x'.repeat(22) })).status).toBe(404);
    const accepted = await call(laptop, '/api/person/account/invitation', { server: s.server, email: 'cy@example.org', invite });
    expect(accepted.status).toBe(200);
    const { proof, name } = await json<{ proof: string; name: string }>(accepted);
    expect(name).toBe('Cy');
    expect((await call(laptop, '/api/person/account/create', { server: s.server, email: 'cy@example.org', proof, password: PASSWORD, name })).status).toBe(201);
    expect(await identityOf(laptop)).toMatchObject({ name: 'Cy', keyHere: null });
    expect(await s.accounts.invitations()).toEqual([]);
  });

  it('refuses to delete an account on a log that leaves the identity on its key', async () => {
    const s = await serverWithAccounts();
    const laptop = await device();
    const proof = await prove(laptop, s, 'bo@example.org');
    expect((await call(laptop, '/api/person/account/create', { server: s.server, email: 'bo@example.org', proof, password: PASSWORD, name: 'Bo' })).status).toBe(201);
    // The account's own log, as the server keeps it: the identity still on the key kept here.
    const kept = (await (s.accounts as unknown as { load(): Promise<Record<string, { person: string; events: unknown[] }>> }).load())['bo@example.org']!;
    const asked = (events: unknown) => fetch(`${s.server}/auth/api/account/remove`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'bo@example.org', person: kept.person, events }) });
    expect((await asked(kept.events)).status).toBe(400);
    expect((await asked([])).status).toBe(400);
    expect(await s.accounts.list()).toHaveLength(1);
  });
});
