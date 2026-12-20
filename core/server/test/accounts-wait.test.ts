// A passkey added by an address alone waits (0805, 0792 F4): where a server keeps a copy of its accounts' vault keys by
// its recovery key (0709), whoever has an account's mailbox could add a passkey that opens its identity. Such a passkey
// opens nothing for three days, while the account's other passkeys (as they are next used, on the page and at their
// server device's sign-in), its devices (their list of passkeys) and the address are told, and any of them can stop it;
// at once only where the account has no other passkey to be told by. Passkeys that wait never push out those that open.
// Read against what someone with the mailbox alone can send, in any order, and as the page and the app see it.
import { afterEach, describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer as createNetServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { accountAskMessage, signHex } from '@kuraa-writer/host';
import { requestKey } from '../../host/src/peers/holder.js';
import { Accounts, AccountRefused, PASSKEY_WAIT_MS, type Account, type AccountsOptions } from '../src/accounts.js';
import type { Mail } from '../src/mail.js';
import { ServerDevices, type Passkey } from '../src/serverDevices.js';
import { Web } from '../src/web.js';
import { sentWithPrf, SoftAuthenticator } from './softAuthenticator.js';

const SERVER = 'ee'.repeat(32);
const dirs: string[] = [];
const closing: { close(): Promise<unknown> }[] = [];
const before = process.env.KURAA_PERSON;
afterEach(async () => {
  for (const c of closing.splice(0)) await c.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  process.env.KURAA_PERSON = before;
});
const tmp = () => {
  const d = mkdtempSync(join(tmpdir(), 'kuraa-accounts-wait-'));
  dirs.push(d);
  return d;
};

function accounts(o: Partial<AccountsOptions> = {}) {
  const mails: Mail[] = [];
  const clock = { now: 1_000_000 };
  const file = join(tmp(), 'accounts.json');
  const a = new Accounts({ file, mail: async (m) => void mails.push(m), serverKey: SERVER, name: 'Field server', origin: 'https://field.example.org', now: () => clock.now, recoveryKey: randomBytes(32), ...o });
  return { a, mails, clock, file };
}
type X = ReturnType<typeof accounts>;

const codeIn = (m: Mail) => /\b(\d{3} ?\d{3})\b/.exec(m.text)?.[1]?.replace(' ', '');
const passkey = (label = 'Safari on macOS'): Passkey => ({ id: randomBytes(16).toString('base64url'), publicKey: 'AA', counter: 0, created: 1, lastUsed: null, label });
const prfOf = (k: Passkey) => createHash('sha256').update(`prf\0${k.id}`).digest();
const refusal = (status: number) => expect.objectContaining({ status }) as unknown as AccountRefused;

/** An address proved by a passcode: seven minutes on first, as an address is mailed at most ten times an hour. */
async function prove(x: X, email: string): Promise<string> {
  x.clock.now += 7 * 60_000;
  const { id } = await x.a.passcode(email);
  return (await x.a.confirm(id, codeIn(x.mails.at(-1)!)!)).proof;
}

/** An account made on the page with its first passkey. */
async function madeAccount(x: X, email = 'ada@example.org'): Promise<{ account: Account; key: Passkey }> {
  const key = passkey('Ada’s phone');
  const account = await x.a.create({ proof: await prove(x, email), name: 'Ada', recovery: crypto.keyPair().publicKey.toString('hex') }, key, prfOf(key));
  return { account, key };
}

/** The account as kept now (what the server reads it as), by a passkey of its. */
const kept = async (x: X, id: string) => (await x.a.byCredential(id))!.account;

/** A passkey added by the account's address alone. */
async function byMail(x: X, email = 'ada@example.org', label = 'Firefox on Linux') {
  const k = passkey(label);
  const added = await x.a.addPasskey(await prove(x, email), k, prfOf(k));
  return { k, added };
}

describe('a passkey added by an address alone (0805)', { timeout: 120_000 }, () => {
  it('waits three days before it opens anything, where another passkey is there to be told; the address told when', async () => {
    const x = accounts();
    const { account, key } = await madeAccount(x);
    const { k, added } = await byMail(x);
    expect(added.waits).toBe(x.clock.now + PASSKEY_WAIT_MS);
    expect(x.mails.at(-1)!.text).toMatch(/opens your identity key from .*, and nothing before/);
    // Nothing opened by it: not the identity, not an app's ask, and nothing wrapped for it meanwhile.
    await expect(x.a.unlock(await kept(x, k.id), k.id, prfOf(k))).rejects.toEqual(expect.objectContaining({ status: 403, more: { waits: added.waits } }));
    const { id } = x.a.ask({ for: 'sign-in', device: 'Their laptop', hash: 'ab'.repeat(32) });
    await expect(x.a.approve(id, await kept(x, k.id), k.id, prfOf(k))).rejects.toEqual(refusal(403));
    expect(JSON.parse(readFileSync(x.file, 'utf8')).accounts['ada@example.org'].vault[k.id]).toBeUndefined();
    // Told to its person as their passkey is next used, and to the devices that list its passkeys.
    expect(x.a.waitingOf(await kept(x, key.id))).toEqual([{ id: k.id, label: 'Firefox on Linux', created: k.created, waits: added.waits }]);
    expect(await x.a.waitingFor(account.person)).toHaveLength(1);
    // A second before its time, still nothing; at its time, it opens, its wrap made then, and it waits no more.
    x.clock.now = added.waits! - 1;
    await expect(x.a.unlock(await kept(x, k.id), k.id, prfOf(k))).rejects.toEqual(refusal(403));
    x.clock.now = added.waits!;
    const opened = await x.a.unlock(await kept(x, k.id), k.id, prfOf(k));
    expect(opened.secret).toEqual((await x.a.unlock(await kept(x, key.id), key.id, prfOf(key))).secret);
    const stored = JSON.parse(readFileSync(x.file, 'utf8')).accounts['ada@example.org'];
    expect(stored.vault[k.id]).toEqual(expect.any(String));
    expect(stored.passkeys.find((p: { id: string }) => p.id === k.id).waits).toBeUndefined();
    expect(x.a.waitingOf(await kept(x, key.id))).toEqual([]);
  });

  it('opens at once where the account has no other passkey to be told by, and waits for none where it opens nothing', async () => {
    // No passkey left: the mail is all there is.
    const x = accounts();
    const { key } = await madeAccount(x);
    const theirs = await kept(x, key.id);
    delete theirs.passkeys;
    const { k, added } = await byMail(x);
    expect(added.waits).toBeUndefined();
    expect((await x.a.unlock(await kept(x, k.id), k.id, prfOf(k))).vault).not.toBeNull();
    // Only passkeys that wait themselves: none to be told by, so the next one opens at once too.
    const y = accounts();
    const ada = await madeAccount(y);
    const first = await byMail(y);
    expect(first.added.waits).toBeDefined();
    const k2 = await kept(y, ada.key.id);
    k2.passkeys = k2.passkeys!.filter((p) => p.id !== ada.key.id);
    const second = await byMail(y);
    expect(second.added.waits).toBeUndefined();
    // A server with no recovery key: one added by mail opens nothing at all (0709), so it has nothing to wait for.
    const z = accounts({ recoveryKey: null });
    await madeAccount(z);
    const locked = await byMail(z);
    expect(locked.added).toMatchObject({ locked: true });
    expect(locked.added.waits).toBeUndefined();
  });

  it('is stopped by a passkey that opens, or a session of its person’s server device; never by one that waits', async () => {
    const x = accounts();
    const { account, key } = await madeAccount(x);
    const a = await byMail(x, 'ada@example.org', 'Their phone');
    const b = await byMail(x, 'ada@example.org', 'Their tablet');
    // One that waits stops nothing, not even another that waits: whoever has the mailbox cannot clear the way.
    await expect(x.a.stopWaiting(await kept(x, key.id), a.k.id, 'all')).rejects.toEqual(refusal(403));
    await expect(x.a.stopWaiting(await kept(x, key.id), 'no-such', 'all')).rejects.toEqual(refusal(403));
    // Their own passkey stops one; their server device's session (the passkey store's removal) the other.
    expect(await x.a.stopWaiting(await kept(x, key.id), key.id, a.k.id)).toBe(1);
    expect(x.mails.at(-1)!.subject).toBe('A passkey for your account on Field server was stopped');
    expect(await x.a.byCredential(a.k.id)).toBeNull();
    await (await x.a.passkeyStore(account.person))!.remove(b.k.id);
    expect(await x.a.byCredential(b.k.id)).toBeNull();
    expect(x.mails.at(-1)!.text).toMatch(/Their tablet, added by a passcode mailed to this address, was stopped/);
    // Nothing waits any more; one that opens is never "stopped" (removed only as any passkey is).
    expect(await x.a.stopWaiting(await kept(x, key.id), key.id, 'all')).toBe(0);
    expect((await kept(x, key.id)).passkeys!.map((p) => p.id)).toEqual([key.id]);
  });

  it('is listed with when it opens for a device of the account’s person, which opens it not', async () => {
    const x = accounts();
    const { account, key } = await madeAccount(x);
    // A device of theirs signed in (as the app is), to list the account's passkeys.
    process.env.KURAA_PERSON = join(tmp(), 'person.json');
    const asked = await requestKey(process.env.KURAA_PERSON);
    const { id } = x.a.ask({ for: 'sign-in', device: 'Laptop', hash: createHash('sha256').update('s'.repeat(24)).digest('hex') });
    const { code } = await x.a.approve(id, await kept(x, key.id), key.id, prfOf(key));
    await x.a.signIn({ grant: { ask: id, code, secret: 's'.repeat(24) }, device: { signing: asked.key.publicKey.toString('hex'), name: 'Laptop', box: asked.box } });
    const { k, added } = await byMail(x);
    const at = x.clock.now;
    const listed = await x.a.passkeysFor({ email: account.email, key: asked.key.publicKey.toString('hex'), at, sig: signHex('device', asked.key, accountAskMessage(SERVER, account.email, 'passkeys', at)) });
    expect(listed.passkeys.find((p) => p.id === k.id)).toMatchObject({ byEmail: true, unlocks: false, waits: added.waits });
    expect(listed.passkeys.find((p) => p.id === key.id)).toMatchObject({ unlocks: true });
    expect(listed.passkeys.find((p) => p.id === key.id)!.waits).toBeUndefined();
  });

  it('never pushes out a passkey that opens: those that wait go first, and one more is refused where every other opens', async () => {
    const x = accounts();
    const { account, key } = await madeAccount(x);
    // Someone with the mailbox adds passkey after passkey, as often as the address is mailed: their passkeys push out only
    // their own, never the one that would be told, so none opens at once.
    for (let i = 0; i < 24; i++) await byMail(x, 'ada@example.org', `Theirs ${i}`);
    const now = await kept(x, key.id);
    expect(now.passkeys).toHaveLength(20);
    expect(now.passkeys!.some((p) => p.id === key.id)).toBe(true);
    expect(x.a.waitingOf(now).map((w) => w.label)).toEqual(Array.from({ length: 19 }, (_, i) => `Theirs ${i + 5}`));
    // Every other passkey one that opens: one more by mail is refused, not one of those pushed out.
    const store = (await x.a.passkeyStore(account.person))!;
    for (const w of x.a.waitingOf(now)) await store.remove(w.id);
    for (let i = 0; i < 19; i++) await store.add({ ...passkey(`Mine ${i}`), lastUsed: x.clock.now });
    await expect(byMail(x)).rejects.toEqual(refusal(409));
    expect((await kept(x, key.id)).passkeys!.filter((p) => !p.label.startsWith('Mine') && p.id !== key.id)).toEqual([]);
  });

  it('opens nothing before its time, whatever someone with the mailbox does and in whatever order (property)', async () => {
    type Op = { t: 'mail' } | { t: 'time'; ms: number } | { t: 'try'; i: number } | { t: 'stop' };
    const op: fc.Arbitrary<Op> = fc.oneof(
      fc.constant<Op>({ t: 'mail' }),
      fc.integer({ min: 0, max: 2 * 24 * 60 * 60_000 }).map<Op>((ms) => ({ t: 'time', ms })),
      fc.nat({ max: 30 }).map<Op>((i) => ({ t: 'try', i })),
      fc.constant<Op>({ t: 'stop' }),
    );
    await fc.assert(fc.asyncProperty(fc.array(op, { maxLength: 24 }), async (ops) => {
      const x = accounts();
      const { key } = await madeAccount(x);
      // Each passkey added by mail, and from when it may open; those stopped, gone.
      const added: { k: Passkey; at: number; stopped: boolean }[] = [];
      let mails = 0;
      for (const o of ops) {
        if (o.t === 'mail' && mails++ < 18) {
          const { k } = await byMail(x, 'ada@example.org', `Theirs ${added.length}`);
          added.push({ k, at: x.clock.now + PASSKEY_WAIT_MS, stopped: false });
        } else if (o.t === 'time') x.clock.now += o.ms;
        else if (o.t === 'stop') {
          await x.a.stopWaiting(await kept(x, key.id), key.id, 'all');
          for (const a of added) if (x.clock.now < a.at) a.stopped = true;
        } else if (o.t === 'try' && added.length) {
          const a = added[o.i % added.length]!;
          const account = await x.a.byCredential(a.k.id);
          if (a.stopped) {
            expect(account).toBeNull();
            continue;
          }
          const tried = x.a.unlock(account!.account, a.k.id, prfOf(a.k));
          if (x.clock.now < a.at) await expect(tried).rejects.toEqual(refusal(403));
          else expect((await tried).secret).toHaveLength(64);
        }
        // Their own passkey is never pushed out by those added by mail.
        expect((await x.a.byCredential(key.id))?.passkey.id).toBe(key.id);
      }
    }), { numRuns: 20 });
  });
});

/** A port free now, for the server's origin to be known before it starts (WebAuthn checks it). */
const freePort = () => new Promise<number>((done, fail) => {
  const probe = createNetServer();
  probe.once('error', fail);
  probe.listen(0, '127.0.0.1', () => {
    const { port } = probe.address() as AddressInfo;
    probe.close(() => done(port));
  });
});

/** A server's web side keeping accounts, with a recovery key, no one signed in; its page's calls as auth.ts makes them. */
async function site() {
  const mails: Mail[] = [];
  const clock = { now: Date.now() };
  const port = await freePort();
  const origin = `http://127.0.0.1:${port}`;
  const file = join(tmp(), 'accounts.json');
  const accounts = new Accounts({ file, mail: async (m) => void mails.push(m), serverKey: SERVER, name: 'Field server', origin, now: () => clock.now, recoveryKey: randomBytes(32) });
  const serverDevices = { onSessionsEnded: () => undefined, onDied: () => undefined, session: async () => null, sessionOf: async () => null, findPasskey: async () => null };
  const web = new Web({ accounts, domain: 'localhost', origin, host: '127.0.0.1', port, staticDir: '/nonexistent', serverDevices: serverDevices as never, server: {} as never, serverKey: SERVER, name: 'Field server' });
  await web.start();
  closing.push(web);
  const at = async <T = Record<string, unknown>>(path: string, body: unknown): Promise<{ status: number; body: T & { error?: string } }> => {
    const r = await fetch(`${origin}/auth/api${path}`, { method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify(sentWithPrf(body)) });
    return { status: r.status, body: (await r.json()) as T & { error?: string } };
  };
  return { mails, clock, origin, at, post: <T = Record<string, unknown>>(path: string, body: unknown) => at<T>(`/account${path}`, body) };
}

describe('on the server’s page (0805)', { timeout: 60_000 }, () => {
  it('answers a passkey’s sign-in only to the question asked for it, within its time', async () => {
    const { at, post } = await site();
    const answer = { id: 'AAAA', rawId: 'AAAA', type: 'public-key', response: {} };
    // A question asked for an account's passkey (or any other step) is not one to sign in by: refused before any passkey
    // is looked for, and used up.
    const other = (await post<{ challenge: string }>('/passkey/use', {})).body.challenge;
    expect((await at('/signin/finish', { ask: other, response: answer })).status).toBe(400);
    // Its own goes on to the passkey, which signs in to nothing here.
    const own = (await at<{ ask: string }>('/signin', {})).body.ask;
    expect((await at('/signin/finish', { ask: own, response: answer })).status).toBe(403);
    expect((await at('/signin/finish', { ask: own, response: answer })).status).toBe(400);
  });

  it('keeps a passkey made by mail that waits, says so, and tells the passkey used next, which stops it', async () => {
    const { mails, clock, origin, post } = await site();
    const prove = async (email: string) => {
      clock.now += 7 * 60_000;
      const { body: { id } } = await post<{ id: string }>('/passcode', { email });
      return (await post<{ proof: string }>('/confirm', { id, code: codeIn(mails.at(-1)!) })).body.proof;
    };
    const made = async (auth: SoftAuthenticator, proof: string, extra: Record<string, unknown>) => {
      const { body: { challenge, options } } = await post<{ challenge: string; options: never }>('/passkey/new', { proof });
      return post<{ code?: string; waits?: number; locked?: boolean }>('/passkey/made', { challenge, response: auth.create(options, origin), proof, ...extra });
    };
    const used = async (auth: SoftAuthenticator, extra: Record<string, unknown>) => {
      const { body: { challenge, options } } = await post<{ challenge: string; options: never }>('/passkey/use', {});
      return post<{ code?: string; waiting?: { id: string; label: string; waits: number }[]; stopped?: number; waits?: number }>('/passkey/used', { challenge, response: auth.get(options, origin), ...extra });
    };
    const ask = async () => (await post<{ id: string }>('/ask', { for: 'sign-in', device: 'Laptop', hash: 'ab'.repeat(32) })).body.id;

    // Ada's account, made on the page with her phone's passkey.
    const phone = new SoftAuthenticator();
    expect((await made(phone, await prove('ada@example.org'), { name: 'Ada', recovery: crypto.keyPair().publicKey.toString('hex') })).status).toBe(200);
    // Someone with her mailbox makes a passkey on their own computer, approving an app's ask with it: kept, said to wait,
    // and no code given (a refusal would have the page tell their browser to forget it).
    const theirs = new SoftAuthenticator();
    const byMail = await made(theirs, await prove('ada@example.org'), { app: await ask() });
    expect(byMail.status).toBe(200);
    expect(byMail.body.waits).toBe(clock.now + PASSKEY_WAIT_MS);
    expect(byMail.body.code).toBeUndefined();
    // Used, it approves nothing, saying until when; nor does it stop anything.
    const tried = await used(theirs, { app: await ask() });
    expect(tried.status).toBe(403);
    expect(tried.body.waits).toBe(byMail.body.waits);
    expect((await used(theirs, { stop: 'all' })).status).toBe(403);
    // Ada's phone, used next to approve her own app: told of it as it approves; and stops it.
    const hers = await used(phone, { app: await ask() });
    expect(hers.body.code).toMatch(/^\d{6}$/);
    expect(hers.body.waiting).toEqual([expect.objectContaining({ label: expect.any(String), waits: byMail.body.waits })]);
    expect((await used(phone, { stop: 'all' })).body.stopped).toBe(1);
    expect((await used(phone, { app: await ask() })).body.waiting).toBeUndefined();
    // Gone: it signs in to no account here.
    expect((await used(theirs, { app: await ask() })).status).toBe(403);
    expect(mails.at(-1)!.subject).toBe('A passkey for your account on Field server was stopped');
  });
});

describe('at a server device’s sign-in (0968, S-4)', { timeout: 60_000 }, () => {
  it('signs a passkey that waits in to nothing, not even a server device whose keys no passkey seals yet; nor confirms by it', async () => {
    const mails: Mail[] = [];
    const clock = { now: Date.now() };
    const port = await freePort();
    const origin = `http://127.0.0.1:${port}`;
    const data = tmp();
    const accounts = new Accounts({ file: join(data, 'accounts.json'), mail: async (m) => void mails.push(m), serverKey: SERVER, name: 'Field server', origin, now: () => clock.now, recoveryKey: randomBytes(32) });
    const serverDevices = new ServerDevices({ data, server: {} as never, name: 'Field server', peers: {}, passkeysOf: (p) => accounts.passkeyStore(p) });
    await serverDevices.start();
    closing.push(serverDevices);
    const web = new Web({ accounts, serverDevices, domain: 'localhost', origin, host: '127.0.0.1', port, staticDir: '/nonexistent', server: {} as never, serverKey: SERVER, name: 'Field server' });
    await web.start();
    closing.push(web);
    let cookie = '';
    const at = async <T = Record<string, unknown>>(path: string, body: unknown): Promise<{ status: number; body: T & { error?: string } }> => {
      const r = await fetch(`${origin}/auth/api${path}`, { method: 'POST', headers: { 'content-type': 'application/json', origin, ...(cookie ? { cookie } : {}) }, body: JSON.stringify(sentWithPrf(body)) });
      const set = r.headers.get('set-cookie');
      if (set) cookie = set.split(';')[0]!;
      return { status: r.status, body: (await r.json()) as T & { error?: string } };
    };
    const prove = async (email: string) => {
      clock.now += 7 * 60_000;
      const { body: { id } } = await at<{ id: string }>('/account/passcode', { email });
      return (await at<{ proof: string }>('/account/confirm', { id, code: codeIn(mails.at(-1)!) })).body.proof;
    };
    const made = async (auth: SoftAuthenticator, proof: string, extra: Record<string, unknown> = {}) => {
      const { body: { challenge, options } } = await at<{ challenge: string; options: never }>('/account/passkey/new', { proof });
      return at<{ waits?: number }>('/account/passkey/made', { challenge, response: auth.create(options, origin), proof, ...extra });
    };
    const signIn = async (auth: SoftAuthenticator) => {
      const { body: { ask, options } } = await at<{ ask: string; options: never }>('/signin', {});
      return at<{ waits?: number; name?: string }>('/signin/finish', { ask, response: auth.get(options, origin) });
    };

    // Ada's account, made on the page with her phone's passkey; then one added by someone with her mailbox, which waits.
    const phone = new SoftAuthenticator();
    expect((await made(phone, await prove('ada@example.org'), { name: 'Ada', recovery: crypto.keyPair().publicKey.toString('hex') })).status).toBe(200);
    const theirs = new SoftAuthenticator();
    const byMail = await made(theirs, await prove('ada@example.org'));
    expect(byMail.body.waits).toBeGreaterThan(clock.now);
    const person = (await accounts.byCredential(phone.credentials[0]!.id.toString('base64url')))!.account.person;
    // Her server device, made before 0709: its keys in their files, no vault, so the first passkey with a PRF to sign in seals it.
    const id = 'ab12'.repeat(4);
    mkdirSync(join(data, 'server-devices', id), { recursive: true });
    writeFileSync(join(data, 'server-devices', 'index.json'), JSON.stringify([{ id, person, name: 'Ada', kind: 'vouched', created: 1 }]));
    await serverDevices.start();

    // The passkey that waits signs in to nothing there, saying until when; nothing is sealed by it, no session given.
    const tried = await signIn(theirs);
    expect(tried.status).toBe(403);
    expect(tried.body.waits).toBe(byMail.body.waits);
    expect(cookie).toBe('');
    expect(await serverDevices.sealedBy(id)).toMatchObject({ sealed: false });
    // Her own signs in, and seals it; a session's confirming asks for none that waits, and takes none.
    const hers = await signIn(phone);
    expect(hers.status).toBe(200);
    expect(cookie).not.toBe('');
    const confirm = await at<{ ask: string; options: { allowCredentials: { id: string }[] } }>('/confirm', {});
    expect(confirm.body.options.allowCredentials.map((c) => c.id)).toEqual([phone.credentials[0]!.id.toString('base64url')]);
    const confirmed = await at('/confirm/finish', { ask: confirm.body.ask, response: theirs.get({ ...confirm.body.options, allowCredentials: [] } as never, origin) });
    expect(confirmed.status).toBe(403);
  });
});
