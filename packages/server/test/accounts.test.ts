// Accounts (0611, step 1): an address proved by a passcode, an identity kept sealed under a password by OPAQUE, signed
// for by the identity, given back only to a login that proves the password; answers alike for addresses with an
// account and without; logins begun limited.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import * as opaque from '@serenity-kit/opaque';
import { accountMessage, type KeyEvent } from '@kuraa-writer/host';
import { identityId, incept, move } from '../../host/src/peers/kel.js';
import { edSigner } from '../../host/src/peers/keyKinds.js';
import { randomBytes } from 'node:crypto';
import { Accounts, AccountRefused, accountSession, emailOf, FREE_LOGINS, openVault, PASSCODE_MS, RESET_WAIT_MS, sealVault, type AccountsOptions } from '../src/accounts.js';
import type { Mail } from '../src/mail.js';
import { Web } from '../src/web.js';

const SERVER = 'ee'.repeat(32);
const STRETCH = 'memory-constrained' as const;
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function accounts(o: Partial<AccountsOptions> = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-accounts-'));
  dirs.push(dir);
  const mails: Mail[] = [];
  const clock = { now: 1_000_000 };
  const file = join(dir, 'accounts.json');
  const make = () => new Accounts({ file, mail: async (m) => void mails.push(m), serverKey: SERVER, name: 'Field server', origin: 'https://field.example.org', now: () => clock.now, ...o });
  return { a: make(), make, mails, clock, file };
}

/** An identity: its key, its recovery key, its log. */
function identity() {
  const key = crypto.keyPair();
  const recovery = crypto.keyPair();
  const icp = incept(key, recovery);
  return { key, recovery, log: [icp] as KeyEvent[], id: '' };
}

const codeIn = (m: Mail) => /\b(\d{8})\b/.exec(m.text)?.[1];

/** An address proved: its proof. */
async function prove(a: Accounts, mails: Mail[], email: string): Promise<string> {
  const { id } = await a.passcode(email);
  return (await a.confirm(id, codeIn(mails.at(-1)!)!)).proof;
}

const WRAP = 'c2VhbGVkLWtleQ';
const VAULT = 'c2VhbGVkLWlkZW50aXR5';

/** A registration, as a device of the identity's makes it: OPAQUE's two steps, what is kept signed by `signer`. */
const personOf = (who: ReturnType<typeof identity>) => identityId(who.log[0] as never);

async function register(a: Accounts, auth: { proof?: string; session?: string }, email: string, password: string, who: ReturnType<typeof identity>, o: { signer?: { secretKey: Buffer }; version?: number; vault?: string; recover?: string | false } = {}) {
  const r = opaque.client.startRegistration({ password });
  const { response } = await a.registerStart({ ...auth, request: r.registrationRequest });
  const f = opaque.client.finishRegistration({ password, registrationResponse: response, clientRegistrationState: r.clientRegistrationState, keyStretching: STRETCH });
  const person = personOf(who);
  const vault = o.vault ?? VAULT;
  const sig = crypto.sign(accountMessage(SERVER, emailOf(email)!, person, o.version ?? 1, f.registrationRecord, WRAP, vault), (o.signer ?? who.key).secretKey).toString('hex');
  return { done: await a.registerFinish({ ...auth, record: f.registrationRecord, wrap: WRAP, vault, log: who.log, sig, ...(o.recover !== undefined ? { recover: o.recover } : {}) }), exportKey: f.exportKey, record: f.registrationRecord, person };
}

/** A recoverable account made: its identity, its vault key, and what it keeps. */
async function recoverable(a: Accounts, mails: Mail[], email = 'ada@example.org', password = 'first password') {
  const who = identity();
  const key = randomBytes(32);
  const vault = sealVault(key, Buffer.from('the identity, its log, the settings key'), personOf(who));
  const made = await register(a, { proof: await prove(a, mails, email) }, email, password, who, { vault, recover: key.toString('base64url') });
  return { who, key, vault, made };
}

/** A reset begun at an address: what the device that began it is given. */
async function beginReset(a: Accounts, mails: Mail[], email = 'ada@example.org') {
  const { id } = await a.passcode(email, 'reset');
  const { proof } = await a.confirm(id, codeIn(mails.at(-1)!)!);
  return a.resetStart(proof);
}

const stopIn = (m: Mail) => /\/auth\/account\/stop\?t=([A-Za-z0-9_-]+)/.exec(m.text)?.[1];

/** A login, as a device makes it: null where the password is wrong (the device finds so, and sends nothing more). */
async function login(a: Accounts, email: string, password: string) {
  const c = opaque.client.startLogin({ password });
  const { id, response } = await a.loginStart(email, c.startLoginRequest);
  const f = opaque.client.finishLogin({ clientLoginState: c.clientLoginState, loginResponse: response, password, keyStretching: STRETCH });
  if (!f) return null;
  return { ...(await a.loginFinish(id, f.finishLoginRequest)), session: accountSession(f.sessionKey), exportKey: f.exportKey };
}

const refused = async (p: Promise<unknown>, status: number) => {
  const e = await p.then(() => null, (x: unknown) => x);
  expect(e).toBeInstanceOf(AccountRefused);
  expect((e as AccountRefused).status).toBe(status);
  return e as AccountRefused;
};

describe('accounts', { timeout: 60_000 }, () => {
  it('makes an account from an address proved, and gives the sealed boxes only to the password, across a restart', async () => {
    const { a, make, mails, file } = accounts();
    const who = identity();
    const proof = await prove(a, mails, ' Ada@Example.org ');
    expect(mails[0]!.to).toBe('ada@example.org');
    const made = await register(a, { proof }, 'ada@example.org', 'correct horse battery staple', who);
    expect(made.done.version).toBe(1);
    expect(mails.at(-1)!.subject).toBe('Your account on Field server');
    // The proof is used up.
    await refused(register(a, { proof }, 'ada@example.org', 'another', who), 401);

    expect(await login(a, 'ada@example.org', 'wrong password')).toBeNull();
    const got = (await login(make(), 'ADA@example.org', 'correct horse battery staple'))!;
    expect(got).toMatchObject({ person: made.person, wrap: WRAP, vault: VAULT, version: 1 });
    // The export key is the device's alone: the same at each login, and nowhere in what the server keeps.
    expect(got.exportKey).toBe(made.exportKey);
    const kept = readFileSync(file, 'utf8');
    expect(kept).not.toContain(made.exportKey);
    expect(kept).not.toContain('correct horse');
  });

  it('answers an address with an account as one without, and mails its owner instead of a passcode', async () => {
    const { a, mails, clock } = accounts();
    await register(a, { proof: await prove(a, mails, 'ada@example.org') }, 'ada@example.org', 'pw one two three', identity());
    clock.now += 61_000;
    const again = await a.passcode('ada@example.org');
    expect(Object.keys(again).sort()).toEqual(['expires', 'id']);
    expect(mails.at(-1)!.subject).toBe('You have an account on Field server');
    expect(codeIn(mails.at(-1)!)).toBeUndefined();
    await refused(a.confirm(again.id, '00000000'), 400);
    // A login at an address with no account is answered (OPAQUE's answer for none), and comes to nothing.
    expect(await login(a, 'nobody@example.org', 'pw one two three')).toBeNull();
  });

  it('takes a passcode only within ten minutes and five tries', async () => {
    const { a, mails, clock } = accounts();
    const { id } = await a.passcode('ada@example.org');
    for (let i = 0; i < 4; i++) expect((await refused(a.confirm(id, '1234 5678'), 400)).message).toBe('That passcode is not right');
    expect((await refused(a.confirm(id, '1234 5678'), 400)).message).toMatch(/Too many/);
    await refused(a.confirm(id, codeIn(mails.at(-1)!)), 404);
    clock.now += 61_000;
    const late = await a.passcode('ada@example.org');
    clock.now += PASSCODE_MS + 1;
    await refused(a.confirm(late.id, codeIn(mails.at(-1)!)), 404);
  });

  it('mails an address at most once a minute, and only at the domains offered', async () => {
    const { a, clock } = accounts({ domains: ['example.org'] });
    await a.passcode('ada@example.org');
    await refused(a.passcode('ada@example.org'), 429);
    clock.now += 61_000;
    await a.passcode('ada@example.org');
    expect((await refused(a.passcode('ada@elsewhere.net'), 403)).message).toMatch(/example\.org/);
    await refused(a.passcode('not an address'), 400);
  });

  it('keeps only what the identity’s key as it is now signed', async () => {
    const { a, mails } = accounts();
    const who = identity();
    const proof = await prove(a, mails, 'ada@example.org');
    await refused(register(a, { proof }, 'ada@example.org', 'pw', who, { signer: crypto.keyPair() }), 403);
    await refused(register(a, { proof }, 'ada@example.org', 'pw', who, { version: 2 }), 403);
    // The identity moved to a new key: the old one signs nothing new, here or once the server has seen the move.
    const next = crypto.keyPair();
    who.log.push(await move(who.log, edSigner(who.key), edSigner(next), []));
    await refused(register(a, { proof }, 'ada@example.org', 'pw', who), 403);
    await register(a, { proof }, 'ada@example.org', 'pw', who, { signer: next });
  });

  it('seals again only by a session, at the next version, signed by the identity', async () => {
    const { a, mails } = accounts();
    const who = identity();
    const made = await register(a, { proof: await prove(a, mails, 'ada@example.org') }, 'ada@example.org', 'first password', who);
    const s = (await login(a, 'ada@example.org', 'first password'))!;
    const sealed = (version: number, signer = who.key) => ({
      session: s.session, wrap: 'bmV3LXdyYXA', vault: 'bmV3LXZhdWx0', version, log: who.log,
      sig: crypto.sign(accountMessage(SERVER, 'ada@example.org', made.person, version, made.record, 'bmV3LXdyYXA', 'bmV3LXZhdWx0'), signer.secretKey).toString('hex'),
    });
    await refused(a.seal({ ...sealed(2), session: 'not-a-session' }), 401);
    expect((await refused(a.seal(sealed(3)), 409)).more).toEqual({ version: 1 });
    await refused(a.seal(sealed(2, crypto.keyPair())), 403);
    expect(await a.seal(sealed(2))).toEqual({ version: 2, recoverable: false });
    expect((await login(a, 'ada@example.org', 'first password'))!.vault).toBe('bmV3LXZhdWx0');

    // A new password, by a session: the old one opens nothing after.
    const s2 = (await login(a, 'ada@example.org', 'first password'))!;
    expect((await register(a, { session: s2.session }, 'ada@example.org', 'second password', who, { version: 3 })).done.version).toBe(3);
    expect(await login(a, 'ada@example.org', 'first password')).toBeNull();
    expect((await login(a, 'ada@example.org', 'second password'))!.version).toBe(3);

    await a.remove(s2.session);
    expect(await a.list()).toEqual([]);
    expect(await login(a, 'ada@example.org', 'second password')).toBeNull();
  });

  it('lets an address begin a few logins, then makes it wait, whether it has an account or not', async () => {
    const { a, mails, clock } = accounts();
    await register(a, { proof: await prove(a, mails, 'ada@example.org') }, 'ada@example.org', 'right one', identity());
    for (const email of ['ada@example.org', 'nobody@example.org']) {
      for (let i = 0; i < FREE_LOGINS; i++) expect(await login(a, email, 'wrong')).toBeNull();
      const e = await refused(login(a, email, 'right one'), 429);
      expect(e.more.retryAfter).toBe(60);
    }
    clock.now += 61_000;
    expect(await login(a, 'ada@example.org', 'right one')).not.toBeNull();
    // Signed in: counted from none again.
    expect(await login(a, 'ada@example.org', 'wrong')).toBeNull();
  });

  it('offers a recoverable account only where the server does, and keeps only a key that opens its vault', async () => {
    const off = accounts();
    const who = identity();
    const key = randomBytes(32);
    const vault = sealVault(key, Buffer.from('identity'), personOf(who));
    expect((await refused(register(off.a, { proof: await prove(off.a, off.mails, 'ada@example.org') }, 'ada@example.org', 'pw', who, { vault, recover: key.toString('base64url') }), 403)).message).toMatch(/does not offer/);

    const { a, mails, file } = accounts({ recovery: true });
    const proof = await prove(a, mails, 'ada@example.org');
    await refused(register(a, { proof }, 'ada@example.org', 'pw', who, { vault, recover: randomBytes(32).toString('base64url') }), 400);
    expect((await register(a, { proof }, 'ada@example.org', 'pw', who, { vault, recover: key.toString('base64url') })).done).toEqual({ version: 1, recoverable: true });
    expect(mails.at(-1)!.text).toMatch(/could open it too/);
    expect(await a.list()).toMatchObject([{ email: 'ada@example.org', recoverable: true }]);
    // The vault key is kept sealed with the server's own key, kept apart.
    const escrow = readFileSync(join(file, '..', 'accounts-escrow.key'), 'utf8');
    expect(escrow).toMatch(/^[0-9a-f]{64}$/);
    expect(readFileSync(file, 'utf8')).not.toContain(key.toString('base64url'));
  });

  it('opens a recoverable account at a reset’s end, to the device that began it, which sets a new password', async () => {
    const { a, mails, clock } = accounts({ recovery: true });
    const { who, key, vault } = await recoverable(a, mails);
    clock.now += 61_000;
    const begun = await beginReset(a, mails);
    expect(begun).toMatchObject({ recoverable: true, until: clock.now + RESET_WAIT_MS });
    expect(mails.at(-1)!.subject).toMatch(/A reset .* has begun/);
    expect(stopIn(mails.at(-1)!)).toBeDefined();
    // One at a time: asking again does not put it off.
    clock.now += 61_000;
    expect((await refused(beginReset(a, mails), 409)).more).toEqual({ until: begun.until });
    await refused(a.resetFinish(begun.token), 425);

    clock.now = begun.until;
    const opened = await a.resetFinish(begun.token);
    if ('deleted' in opened) throw new Error('deleted');
    expect(Buffer.from(opened.key, 'base64url').equals(key)).toBe(true);
    expect(openVault(Buffer.from(opened.key, 'base64url'), opened.vault, personOf(who))!.toString()).toBe('the identity, its log, the settings key');
    // Its session sets the new password; the vault, and its key kept, as they were.
    expect((await register(a, { session: opened.session }, 'ada@example.org', 'new password', who, { vault, version: 2 })).done).toEqual({ version: 2, recoverable: true });
    expect(await login(a, 'ada@example.org', 'first password')).toBeNull();
    expect((await login(a, 'ada@example.org', 'new password'))!.version).toBe(2);
    await refused(a.resetFinish(begun.token), 404);
    expect((await a.list())[0]!.resetUntil).toBeUndefined();
  });

  it('stops a reset when the password signs in, or from the link mailed', async () => {
    const { a, mails, clock } = accounts({ recovery: true });
    await recoverable(a, mails);
    clock.now += 61_000;
    const first = await beginReset(a, mails);
    await login(a, 'ada@example.org', 'first password');
    expect(mails.at(-1)!.subject).toMatch(/was stopped/);
    clock.now = first.until;
    await refused(a.resetFinish(first.token), 404);

    clock.now += 61_000;
    const second = await beginReset(a, mails);
    expect(await a.resetStop(stopIn(mails.at(-1)!))).toBe(true);
    expect(await a.resetStop(stopIn(mails.at(-2)!))).toBe(false);
    clock.now = second.until;
    await refused(a.resetFinish(second.token), 404);
  });

  it('deletes a sealed account at a reset’s end, so the address can make a new one', async () => {
    const { a, mails, clock } = accounts({ recovery: true });
    await register(a, { proof: await prove(a, mails, 'ada@example.org') }, 'ada@example.org', 'forgotten', identity());
    clock.now += 61_000;
    const begun = await beginReset(a, mails);
    expect(mails.at(-2)!.text).toMatch(/deleted so that you can make a new one/);
    expect(begun.recoverable).toBe(false);
    clock.now = begun.until;
    expect(await a.resetFinish(begun.token)).toEqual({ deleted: true });
    expect(await a.list()).toEqual([]);
    clock.now += 61_000;
    await register(a, { proof: await prove(a, mails, 'ada@example.org') }, 'ada@example.org', 'remembered', identity());
  });

  it('answers a reset at an address with no account as one with one', async () => {
    const { a, mails } = accounts();
    expect(Object.keys(await a.passcode('nobody@example.org', 'reset')).sort()).toEqual(['expires', 'id']);
    expect(mails.at(-1)!.subject).toBe('No account on Field server');
    expect(codeIn(mails.at(-1)!)).toBeUndefined();
  });

  it('keeps a recoverable account’s key only while it opens the vault, and lets its person make it sealed', async () => {
    const { a, mails } = accounts({ recovery: true });
    const { who, made } = await recoverable(a, mails);
    const s = (await login(a, 'ada@example.org', 'first password'))!;
    const sealed = (version: number, vault: string, recover?: string | false) => ({
      session: s.session, wrap: WRAP, vault, version, log: who.log, ...(recover !== undefined ? { recover } : {}),
      sig: crypto.sign(accountMessage(SERVER, 'ada@example.org', made.person, version, made.record, WRAP, vault), who.key.secretKey).toString('hex'),
    });
    const next = randomBytes(32);
    const vault2 = sealVault(next, Buffer.from('a new settings key'), made.person);
    await refused(a.seal(sealed(2, vault2)), 400);
    expect(await a.seal(sealed(2, vault2, next.toString('base64url')))).toEqual({ version: 2, recoverable: true });
    expect(await a.seal(sealed(3, vault2, false))).toEqual({ version: 3, recoverable: false });
    expect(mails.at(-1)!.subject).toMatch(/is sealed/);
    expect(await a.list()).toMatchObject([{ recoverable: false }]);
  });

  it('stops a reset from the page its mail links to, by a button, never by opening the link', async () => {
    const { a, mails, clock } = accounts({ recovery: true });
    await recoverable(a, mails);
    clock.now += 61_000;
    const begun = await beginReset(a, mails);
    const stop = stopIn(mails.at(-1)!)!;
    const seats = { onSessionsEnded: () => undefined, session: async () => null, sessionOf: async () => null };
    const site = new Web({ accounts: a, domain: 'localhost', origin: 'http://localhost', host: '127.0.0.1', port: 0, staticDir: '/nonexistent', seats: seats as never, server: {} as never, serverKey: SERVER, name: 'Field server' });
    const { port } = await site.start();
    try {
      const page = await fetch(`http://127.0.0.1:${port}/auth/account/stop?t=${stop}`);
      expect(page.status).toBe(200);
      expect(await page.text()).toContain(`name="t" value="${stop}"`);
      const post = () => fetch(`http://127.0.0.1:${port}/auth/account/stop`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: `t=${stop}` });
      expect((await post()).status).toBe(200);
      expect((await post()).status).toBe(404);
      clock.now = begun.until;
      await refused(a.resetFinish(begun.token), 404);
    } finally {
      await site.close();
    }
  });

  it('is reached by the app at /auth/api/account/…, and refused to a page elsewhere', async () => {
    const { a, mails } = accounts();
    const seats = { onSessionsEnded: () => undefined, session: async () => null, sessionOf: async () => null };
    const site = new Web({ accounts: a, domain: 'localhost', origin: 'http://localhost', host: '127.0.0.1', port: 0, staticDir: '/nonexistent', seats: seats as never, server: {} as never, serverKey: SERVER, name: 'Field server' });
    const { port } = await site.start();
    try {
      const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
        fetch(`http://127.0.0.1:${port}/auth/api${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
      const info = await (await fetch(`http://127.0.0.1:${port}/auth/api/info`)).json() as { accounts: unknown };
      expect(info.accounts).toEqual({ domains: null, recoverable: false, resetWaitHours: 48 });
      expect((await post('/account/passcode', { email: 'ada@example.org' }, { origin: 'https://elsewhere.example' })).status).toBe(403);
      expect(mails).toHaveLength(0);
      const asked = await post('/account/passcode', { email: 'ada@example.org' });
      expect(asked.status).toBe(202);
      const { id } = await asked.json() as { id: string };
      const confirmed = await post('/account/confirm', { id, code: codeIn(mails[0]!) }, { origin: 'http://localhost' });
      expect(confirmed.status).toBe(200);
      expect(Object.keys(await confirmed.json() as object)).toEqual(['proof', 'expires']);
      const wrong = await post('/account/confirm', { id, code: '00000000' });
      expect([wrong.status, (await wrong.json() as { error: string }).error]).toEqual([404, 'This passcode is no longer waiting: ask for a new one']);
      expect((await post('/account/nothing', {})).status).toBe(404);
    } finally {
      await site.close();
    }
  });
});
