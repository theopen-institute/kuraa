// Accounts in the app (0611, 0643): a host's routes (/api/person/account/…) against a server's web side keeping
// accounts, as Settings › You and the welcome use them, and the server's page approving what they ask, by the account's
// passkey (a software authenticator here). An account made on the page, signed in to on two devices; an act needing
// the identity's key done there by a grant; the identity taken back to a device, then moved to an account again. No
// password anywhere.
import { afterEach, describe, expect, it } from 'vitest';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer as createNetServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { nextDigest } from '../../host/src/peers/kel.js';
import { PersonKeys } from '../../host/src/peers/person.js';
import { startHost, type RunningHost } from '../../host/test/kuraa-host.js';
import { Accounts, type AskFor } from '../src/accounts.js';
import type { Mail } from '../src/mail.js';
import { Web } from '../src/web.js';
import { sentWithPrf, SoftAuthenticator } from './softAuthenticator.js';

/** The server's key (0709: its sign-in page's word for it signed by it), and its origin: where the test's server is. */
const serverPair = crypto.keyPair();
const SERVER = serverPair.publicKey.toString('hex');
let ORIGIN = '';

/** A port free now, for the server's origin to be known before it starts. */
const freePort = () => new Promise<number>((done, fail) => {
  const probe = createNetServer();
  probe.once('error', fail);
  probe.listen(0, '127.0.0.1', () => {
    const { port } = probe.address() as AddressInfo;
    probe.close(() => done(port));
  });
});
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
const codeIn = (m: Mail) => /\b(\d{3} \d{3})\b/.exec(m.text)![1]!.replace(' ', '');

async function serverWithAccounts(more: { recoveryKey?: Buffer } = {}) {
  const mails: Mail[] = [];
  const clock = { now: Date.now() };
  const file = join(tmp('kuraa-account-app-server-'), 'accounts.json');
  const free = await freePort();
  ORIGIN = `http://127.0.0.1:${free}`;
  const accounts = new Accounts({ file, mail: async (m) => void mails.push(m), serverKey: SERVER, name: 'Field server', origin: ORIGIN, now: () => clock.now, ...more });
  const serverDevices = { onSessionsEnded: () => undefined, session: async () => null, sessionOf: async () => null, findPasskey: async () => null };
  const site = new Web({ accounts, domain: 'localhost', origin: ORIGIN, host: '127.0.0.1', port: free, staticDir: '/nonexistent', serverDevices: serverDevices as never, server: {} as never, serverKey: SERVER, sign: (m) => crypto.sign(m, serverPair.secretKey).toString('hex'), name: 'Field server' });
  const { port } = await site.start();
  closing.push(site);
  return { accounts, file, mails, clock, server: `http://127.0.0.1:${port}` };
}
type S = Awaited<ReturnType<typeof serverWithAccounts>>;

/** The server's page in a browser with a passkey authenticator of its own: as apps/web/src/auth.ts calls it. */
function page(s: S) {
  const auth = new SoftAuthenticator();
  const post = async <T = Record<string, unknown>>(path: string, body: unknown): Promise<T> => {
    const r = await fetch(`${s.server}/auth/api/account${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(sentWithPrf(body)) });
    const answer = await json<T & { error?: string }>(r);
    if (!r.ok) throw Object.assign(new Error(answer.error), { status: r.status, answer });
    return answer;
  };
  return {
    auth,
    post,
    /** An address proved by the passcode mailed to it. */
    async prove(email: string) {
      s.clock.now += 61_000;
      const { id } = await post<{ id: string }>('/passcode', { email });
      return post<{ proof: string; account: boolean }>('/confirm', { id, code: codeIn(s.mails.at(-1)!) });
    },
    /** A passkey made for the address proved: an account (with a name), a passkey lost, or a move here. */
    async made<T>(proof: string, name: string | null, extra: { app?: string; recovery?: string } = {}) {
      const { challenge, options } = await post<{ challenge: string; options: never }>('/passkey/new', { proof });
      // An account made: its recovery key made here, as the page makes it in its person's browser (0702).
      const recovery = name && !extra.recovery ? { recovery: crypto.keyPair().publicKey.toString('hex') } : {};
      return post<T>('/passkey/made', { challenge, response: auth.create(options, ORIGIN), proof, ...(name ? { name } : {}), ...recovery, ...extra });
    },
    /** The account's passkey used, to approve an app's ask. */
    async used<T>(extra: { app?: string }) {
      const { challenge, options } = await post<{ challenge: string; options: never }>('/passkey/use', extra.app ? { ask: extra.app } : {});
      return post<T>('/passkey/used', { challenge, response: auth.get(options, ORIGIN), ...extra });
    },
  };
}

/** A device of the person's: a host managing its own person file, with no identity yet. */
async function device() {
  const h = await startHost({ dir: tmp('kuraa-account-app-ws-'), init: true, managePerson: true, keys: new PersonKeys(join(tmp('kuraa-account-app-person-'), 'person.json')) });
  closing.push(h);
  return h;
}

/**
 * An ask from a device, as the app makes one: its secret kept, its hash sent; the page's address opened, and approved
 * there by `approve` (the ask's id) with the code it shows. The grant the app then gives.
 */
async function asked(h: RunningHost, kind: AskFor, approve: (id: string) => Promise<{ code: string }>, server?: string, act?: unknown) {
  const secret = randomBytes(24).toString('base64url');
  const r = await call(h, '/api/person/account/ask', { ...(server ? { server } : {}), for: kind, hash: createHash('sha256').update(secret).digest('hex'), ...(act ? { act } : {}) });
  expect(r.status).toBe(201);
  const { id, url } = await json<{ id: string; url: string }>(r);
  expect(url).toBe(`${ORIGIN}/auth/app#ask=${id}`);
  const { code } = await approve(id);
  return { ask: id, code, secret };
}
const header = (g: { ask: string; code: string; secret: string }) => ({ 'x-kuraa-account-grant': `${g.ask}.${g.code}.${g.secret}` });

describe('accounts in the app', { timeout: 60_000 }, () => {
  it('makes an account on the page, signs in to it on two devices, has the server sign an act, and moves the identity back and forth', async () => {
    const s = await serverWithAccounts();
    const browser = page(s);
    const laptop = await device();

    // The server says it keeps accounts, by passkey.
    const said = await json<{ name: string; accounts: unknown }>(await call(laptop, '/api/person/account/server', { server: s.server }));
    expect(said).toMatchObject({ name: 'Field server', accounts: { passkeys: true } });

    // Signing in, with no account yet: the page proves the address, makes the account, its passkey and its recovery key
    // (in the browser: shown to save, never the server's), and approves.
    const recoveryKey = crypto.keyPair();
    let born: unknown[] = [];
    const first = await asked(laptop, 'sign-in', async (id) => {
      const shown = await browser.post<{ for: string; device: string }>('/ask/show', { ask: id });
      expect(shown).toMatchObject({ for: 'sign-in' });
      const { proof, account } = await browser.prove('Ada@Example.org');
      expect(account).toBe(false);
      const r = await browser.made<{ code: string; events: unknown[] }>(proof, 'Ada', { app: id, recovery: recoveryKey.publicKey.toString('hex') });
      born = r.events;
      return r;
    }, s.server);
    // A grant typed wrong is refused; right, the device is signed in.
    const wrongCode = first.code === '000000' ? '111111' : '000000';
    expect((await call(laptop, '/api/person/account/sign-in', { server: s.server, grant: { ...first, code: wrongCode } })).status).toBe(400);
    expect((await call(laptop, '/api/person/account/sign-in', { server: s.server, grant: first })).status).toBe(200);
    const made = await identityOf(laptop);
    expect(made).toMatchObject({ name: 'Ada', keyHere: null });
    expect(await json(await call(laptop, '/api/person/account'))).toEqual({ account: { server: s.server, email: 'ada@example.org' } });

    // Another device signs in, approved by the passkey: the same identity, vouched for by the server.
    const phone = await device();
    const second = await asked(phone, 'sign-in', (id) => browser.used<{ code: string }>({ app: id }), s.server);
    // The secret is the phone's: the code alone, on another device, is no use.
    expect((await call(laptop, '/api/person/account/sign-in', { server: s.server, grant: { ...second, secret: randomBytes(24).toString('base64url') } })).status).toBe(403);
    expect((await call(phone, '/api/person/account/sign-in', { server: s.server, grant: second })).status).toBe(200);
    expect(await identityOf(phone)).toMatchObject({ id: made!.id, keyHere: null });

    // The identity's line is given nowhere any more (0702: its key is never copied).
    expect((await call(phone, '/api/person/export')).status).toBe(404);

    // The address changed on the laptop: the phone, knowing the old one, still reaches the account by the identity's id,
    // and learns the new address from the server's answer.
    s.clock.now += 61_000;
    const passcode = await json<{ id: string }>(await call(laptop, '/api/person/account/passcode', { email: 'ada@elsewhere.org' }));
    const { proof: moved } = await json<{ proof: string }>(await call(laptop, '/api/person/account/confirm', { id: passcode.id, code: codeIn(s.mails.at(-1)!) }));
    const email = await asked(laptop, 'email', (id) => browser.used<{ code: string }>({ app: id }));
    expect((await call(laptop, '/api/person/account/email', { proof: moved, grant: email })).status).toBe(200);
    expect(await json(await call(laptop, '/api/person/account'))).toEqual({ account: { server: s.server, email: 'ada@elsewhere.org' } });
    expect(s.mails.slice(-2).map((m) => m.to)).toEqual(['ada@example.org', 'ada@elsewhere.org']);

    // The phone removed from the laptop, by a grant: the server no longer counts it among the account's devices, and a
    // removal not signed by the identity is refused.
    const phoneKey = (await json<{ person: { signing: string } }>(await call(phone, '/api/person'))).person.signing;
    expect(await s.accounts.list()).toMatchObject([{ devices: 2, passkeys: 1 }]);
    expect((await fetch(`${s.server}/auth/api/account/devices/forget`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'ada@elsewhere.org', key: phoneKey, sig: '00'.repeat(64) }) })).status).toBe(403);
    // The removal named as it is asked for (0702): signed by the server, for that act alone, the key never lent.
    const needed = await call(laptop, '/api/person/revoke', { key: phoneKey });
    expect(needed.status).toBe(428);
    const { act } = await json<{ needIdentity: true; act: { kind: string; key: string } }>(needed);
    expect(act).toMatchObject({ kind: 'revoke', key: phoneKey, lost: false });
    const revoke = await asked(laptop, 'act', async (id) => {
      expect(await browser.post('/ask/show', { ask: id })).toMatchObject({ for: 'act', act });
      return browser.used<{ code: string }>({ app: id });
    }, undefined, act);
    expect((await call(laptop, '/api/person/revoke', { key: phoneKey }, header(revoke))).status).toBe(200);
    // Spent: the same grant signs nothing more.
    expect((await call(laptop, '/api/person/revoke', { key: phoneKey }, header(revoke))).status).toBe(401);
    expect(await s.accounts.list()).toMatchObject([{ devices: 1 }]);

    // Taken back to the laptop: held there now, its recovery key the one the page made (no new one: the server never
    // had it); the account gone, with its passkey.
    const out = await asked(laptop, 'move-out', (id) => browser.used<{ code: string }>({ app: id }));
    const left = await call(laptop, '/api/person/account/move-out', { grant: out });
    expect(left.status).toBe(200);
    expect(await json(left)).toMatchObject({ recoveryMade: false });
    expect((await identityOf(laptop))?.keyHere).toBeTruthy();
    expect(await json(await call(laptop, '/api/person/account'))).toEqual({ account: null });
    expect(await s.accounts.list()).toEqual([]);
    // The passkey no longer approves anything here.
    const gone = await call(laptop, '/api/person/account/ask', { server: s.server, for: 'sign-in', hash: 'ab'.repeat(32) });
    await expect(browser.used({ app: (await json<{ id: string }>(gone)).id })).rejects.toMatchObject({ status: 403 });

    // And moved to an account again, from the laptop holding it: approved by the new address and a passkey made for it;
    // the server holds it, the laptop vouched for.
    const moveIn = await asked(laptop, 'move-in', async (id) => {
      // Never by an account's passkey.
      await expect(browser.used({ app: id })).rejects.toBeTruthy();
      const { proof } = await browser.prove('ada@example.org');
      return browser.made<{ code: string }>(proof, null, { app: id });
    }, s.server);
    // Its last answer lost (0702, M9): the server keeps the identity, the laptop still holds its key, and says to try again.
    const finish = s.accounts.moveInFinish.bind(s.accounts);
    s.accounts.moveInFinish = async (b) => {
      await finish(b);
      throw new Error('the answer lost');
    };
    expect((await call(laptop, '/api/person/account/move-in', { server: s.server, grant: moveIn })).status).toBe(502);
    expect(await s.accounts.list()).toMatchObject([{ person: made!.id }]);
    expect((await identityOf(laptop))?.keyHere).toBeTruthy();
    // Tried again: the move begun is finished, the server giving the same move back, and the laptop lets its key go.
    s.accounts.moveInFinish = finish;
    expect((await call(laptop, '/api/person/account/move-in', { server: s.server, grant: moveIn })).status).toBe(200);
    expect(await identityOf(laptop)).toMatchObject({ id: made!.id, keyHere: null });
    expect(await s.accounts.list()).toMatchObject([{ email: 'ada@example.org', person: made!.id, passkeys: 1 }]);

    // Recovered with the recovery key the page made (it stays the person's, saved as the page showed it): the account,
    // whose key acts as no one now, deleted on the log that shows it; the laptop holds the identity, no longer the account's.
    const recovery = `kuraa-recovery:${Buffer.from(JSON.stringify({ name: 'Ada', secretKey: recoveryKey.secretKey.toString('hex'), events: born })).toString('base64url')}`;
    expect((await call(laptop, '/api/person/recover', { line: recovery })).status).toBe(200);
    expect((await identityOf(laptop))?.keyHere).toBeTruthy();
    expect(await json(await call(laptop, '/api/person/account'))).toEqual({ account: null });
    expect(await s.accounts.list()).toEqual([]);
    expect(s.mails.at(-1)!.subject).toMatch(/was deleted/);
  });

  it('makes an account from an invitation on the page, its token as the mail’s link gives it, then signs in from the app (0642)', async () => {
    const s = await serverWithAccounts();
    const browser = page(s);
    await s.accounts.invite({ email: 'cy@example.org', name: 'Cy' }, { id: 'owner', name: 'The owner' });
    const link = new URL(/https?:\/\/\S+\/auth\/invitation#\S+/.exec(s.mails.at(-1)!.text)![0]);
    const given = new URLSearchParams(link.hash.slice(1));
    expect([given.get('email'), given.get('name')]).toEqual(['cy@example.org', 'Cy']);
    // A wrong token refused; the right one gives the proof an address's passcode gives, and the name the owner gave.
    await expect(browser.post('/invitation', { email: 'cy@example.org', invite: 'x'.repeat(22) })).rejects.toMatchObject({ status: 404 });
    const { proof, name } = await browser.post<{ proof: string; name: string }>('/invitation', { email: 'cy@example.org', invite: given.get('invite') });
    expect(name).toBe('Cy');
    // Its recovery key made in the browser, as the page makes it (0702): only its public half sent, the log given back.
    const recovery = crypto.keyPair().publicKey.toString('hex');
    const made = await browser.made<{ name: string; email: string; events: { next: string }[] }>(proof, name, { recovery });
    expect(made).toMatchObject({ name: 'Cy', email: 'cy@example.org', events: [{ t: 'icp', next: nextDigest(recovery) }] });
    expect(JSON.parse(readFileSync(s.file, 'utf8')).accounts['cy@example.org'].recovery).toBeUndefined();
    expect(await s.accounts.invitations()).toEqual([]);
    // In Kuraa then: signed in by the passkey made there.
    const laptop = await device();
    const grant = await asked(laptop, 'sign-in', (id) => browser.used<{ code: string }>({ app: id }), s.server);
    expect((await call(laptop, '/api/person/account/sign-in', { server: s.server, grant })).status).toBe(200);
    expect(await identityOf(laptop)).toMatchObject({ name: 'Cy', keyHere: null });
  });

  it('gives an account kept without a passkey one, by its address, and approves with it', async () => {
    // Its key opened by the server's copy (0709), its recovery key kept outside the data folder: mail restores it.
    const s = await serverWithAccounts({ recoveryKey: randomBytes(32) });
    const browser = page(s);
    // An account from before passkeys: none kept with it.
    const { proof } = await browser.prove('dee@example.org');
    await s.accounts.create({ proof, name: 'Dee', recovery: crypto.keyPair().publicKey.toString('hex') }, { id: 'old', publicKey: 'AA', counter: 0, created: 1, lastUsed: null, label: 'old' }, createHash('sha256').update('old').digest());
    const kept = (await (s.accounts as unknown as { load(): Promise<Record<string, { person: string; passkeys?: unknown[] }>> }).load())['dee@example.org']!;
    delete kept.passkeys;
    const laptop = await device();
    await call(laptop, '/api/person/account/sign-in', { server: s.server, grant: await asked(laptop, 'sign-in', async (id) => {
      const signIn = await browser.prove('dee@example.org');
      expect(signIn.account).toBe(true);
      return browser.made<{ code: string }>(signIn.proof, null, { app: id });
    }, s.server) });
    expect(await identityOf(laptop)).toMatchObject({ id: kept.person, name: 'Dee' });
    // An act for that identity, where its account has no passkey: the passkey the browser has is refused as no account's
    // (its person uses their address); never said before one is used (0702, low).
    delete kept.passkeys;
    const r = await call(laptop, '/api/person/account/ask', { for: 'act', hash: 'ab'.repeat(32), act: { kind: 'name', name: 'Dee', key: 'ab'.repeat(32) } });
    await expect(browser.used({ app: (await json<{ id: string }>(r)).id })).rejects.toMatchObject({ status: 403 });
  });

  it('refuses to delete an account on a log that leaves the identity on its key', async () => {
    const s = await serverWithAccounts();
    const browser = page(s);
    const { proof } = await browser.prove('bo@example.org');
    await browser.made(proof, 'Bo', {});
    // The account's own log, as the server keeps it: the identity still on the key kept here.
    const kept = (await (s.accounts as unknown as { load(): Promise<Record<string, { person: string; events: unknown[] }>> }).load())['bo@example.org']!;
    const removing = (events: unknown) => fetch(`${s.server}/auth/api/account/remove`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'bo@example.org', person: kept.person, events }) });
    // Answered as where no account is kept (0702, low): which identities are kept here is not said.
    expect(await (await removing(kept.events)).json()).toEqual({ removed: false });
    expect(await (await removing([])).json()).toEqual({ removed: false });
    expect(await s.accounts.list()).toHaveLength(1);
  });
});
