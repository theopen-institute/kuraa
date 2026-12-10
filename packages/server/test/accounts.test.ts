// Accounts (0611): identities in a server's control. An address proved by a passcode, a password kept by scrypt; the
// identity made and held here, vouching for each device that signs in; a password chosen anew at once; answers alike for
// addresses with an account and without. And the bridge between the two ways of keeping an identity, both ways: moved
// here from the device holding it (0454's move to a key made here), and taken back to a device, which moves it from
// every key kept here before the account is deleted. The device's half is the app's own (peers/person.ts).
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { accountYouMessage, resolveIdentity, verifyHex, vouchMessage, type KeyEvent } from '@kuraa-writer/host';
import { createPerson, exportPerson, holdsIdentity, readPerson, renamePerson, signingFile, signingKey, withIdentityKey, withIdentityLine } from '../../host/src/peers/person.js';
import { keepVouched, moveOffer, movedAway, requestKey, takeFromServer } from '../../host/src/peers/holder.js';
import { Accounts, AccountRefused, emailOf, FREE_TRIES, PASSWORD_LEAST, type AccountsOptions } from '../src/accounts.js';
import type { Mail } from '../src/mail.js';
import { Web } from '../src/web.js';

const SERVER = 'ee'.repeat(32);
const PASSWORD = 'correct horse battery';
const dirs: string[] = [];
const before = process.env.KURAA_PERSON;
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  process.env.KURAA_PERSON = before;
});

const tmp = () => {
  const d = mkdtempSync(join(tmpdir(), 'kuraa-accounts-'));
  dirs.push(d);
  return d;
};

function accounts(o: Partial<AccountsOptions> = {}) {
  const mails: Mail[] = [];
  const clock = { now: 1_000_000 };
  const file = join(tmp(), 'accounts.json');
  const make = () => new Accounts({ file, mail: async (m) => void mails.push(m), serverKey: SERVER, name: 'Field server', origin: 'https://field.example.org', now: () => clock.now, ...o });
  return { a: make(), make, mails, clock, file };
}

const codeIn = (m: Mail) => /\b(\d{8})\b/.exec(m.text)?.[1];

/** An address proved: its proof. A minute on first, as the server mails an address at most once a minute. */
async function prove(x: ReturnType<typeof accounts>, email: string, purpose: 'make' | 'reset' = 'make'): Promise<string> {
  x.clock.now += 61_000;
  const { id } = await x.a.passcode(email, purpose);
  return (await x.a.confirm(id, codeIn(x.mails.at(-1)!)!)).proof;
}

/** A device of the person's: its person file (development: kept in files), and the key it asks to be vouched for with. */
async function device() {
  const file = join(tmp(), 'person.json');
  // Each identity in its file (identityHome), as a device with a key store keeps it there.
  process.env.KURAA_PERSON = file;
  const asked = await requestKey(file);
  return { file, asked, said: (name: string) => ({ signing: asked.key.publicKey.toString('hex'), name }) };
}

/** An account made from a device, which keeps what the server vouched. */
async function made(x: ReturnType<typeof accounts>, email = 'Ada@Example.org') {
  const d = await device();
  const proof = await prove(x, email);
  const r = await x.a.create({ proof, password: PASSWORD, name: 'Ada', device: d.said('Laptop') });
  await keepVouched(r.vouched, d.asked, d.file);
  return { ...d, r };
}

const refusal = (status: number, message?: string) => expect.objectContaining({ status, ...(message ? { message } : {}) }) as unknown as AccountRefused;

describe('accounts in a server’s control', { timeout: 60_000 }, () => {
  it('reads an address as accounts are named by it', () => {
    expect(emailOf('  Ada@Example.ORG ')).toBe('ada@example.org');
    expect(emailOf('ada@localhost')).toBeNull();
    expect(emailOf('a b@example.org')).toBeNull();
    expect(emailOf(3)).toBeNull();
  });

  it('makes an account and its identity, kept here, and vouches for the device making it', async () => {
    const x = accounts();
    const { r, file: personFile, asked } = await made(x);
    const signing = asked.key.publicKey.toString('hex');
    const v = r.vouched;
    expect(verifyHex(v.personKey, vouchMessage(signing, v.id, 'Ada'), v.proof)).toBe(true);
    // The device keeps the identity's public half only: the server holds it.
    const p = await readPerson(personFile);
    expect(p).toMatchObject({ id: v.id, name: 'Ada', secretKey: null });
    // Kept readable only by whoever runs the server; the password by scrypt, never as typed.
    expect(statSync(x.file).mode & 0o777).toBe(0o600);
    const kept = JSON.parse(readFileSync(x.file, 'utf8')).accounts['ada@example.org'];
    expect(kept.password).toMatch(/^scrypt\$32768\$8\$1\$/);
    expect(readFileSync(x.file, 'utf8')).not.toContain(PASSWORD);
    expect(kept).toMatchObject({ person: v.id, name: 'Ada', recovery: expect.any(String), devices: [{ key: signing, name: 'Laptop' }] });
    expect(x.mails.at(-1)!.subject).toBe('Your account on Field server');
    // Across a restart.
    expect(await x.make().list()).toEqual([{ email: 'ada@example.org', person: v.id, name: 'Ada', devices: 1, made: x.clock.now }]);
  });

  it('takes a proof once, a password long enough, and a name', async () => {
    const x = accounts();
    const d = await device();
    const proof = await prove(x, 'ada@example.org');
    await expect(x.a.create({ proof, password: 'short', name: 'Ada', device: d.said('Laptop') })).rejects.toEqual(refusal(400, `A password of at least ${PASSWORD_LEAST} characters: a few words is easiest`));
    await expect(x.a.create({ proof, password: PASSWORD, name: ' ', device: d.said('Laptop') })).rejects.toEqual(refusal(400));
    await x.a.create({ proof, password: PASSWORD, name: 'Ada', device: d.said('Laptop') });
    await expect(x.a.create({ proof, password: PASSWORD, name: 'Ada', device: d.said('Laptop') })).rejects.toEqual(refusal(401));
  });

  it('answers an address with an account as one without, and mails it instead of a passcode', async () => {
    const x = accounts();
    await made(x);
    x.clock.now += 61_000;
    const { id } = await x.a.passcode('ada@example.org');
    expect(codeIn(x.mails.at(-1)!)).toBeUndefined();
    expect(x.mails.at(-1)!.subject).toBe('You have an account on Field server');
    await expect(x.a.confirm(id, '00000000')).rejects.toEqual(refusal(400, 'That passcode is not right'));
    // A reset where there is none: the same.
    await x.a.passcode('bob@example.org', 'reset');
    expect(codeIn(x.mails.at(-1)!)).toBeUndefined();
    // A wrong password, and an address with no account: alike.
    const d = await device();
    await expect(x.a.signIn({ email: 'ada@example.org', password: 'not the password', device: d.said('Phone') })).rejects.toEqual(refusal(400, 'That address and password do not match'));
    await expect(x.a.signIn({ email: 'bob@example.org', password: PASSWORD, device: d.said('Phone') })).rejects.toEqual(refusal(400, 'That address and password do not match'));
  });

  it('mails an address at most once a minute, and only at the domains offered', async () => {
    const x = accounts({ domains: ['example.org'] });
    await x.a.passcode('ada@example.org');
    await expect(x.a.passcode('ada@example.org')).rejects.toEqual(refusal(429));
    await expect(x.a.passcode('ada@elsewhere.org')).rejects.toEqual(refusal(403));
    expect(x.a.offered).toEqual({ domains: ['example.org'], passwordLeast: PASSWORD_LEAST, vaults: true });
  });

  it('signs in another device, vouched for, and gives it the settings’ workspace a device of the person’s handed here', async () => {
    const x = accounts();
    const first = await made(x);
    const firstKey = first.asked.key;
    const you = { workspace: { id: 'w1', secret: 's' }, from: { key: 'k', name: 'Laptop' }, seal: 'ab'.repeat(32) };
    const sig = (body: unknown, key = firstKey) => crypto.sign(accountYouMessage(SERVER, 'ada@example.org', JSON.stringify(body)), key.secretKey).toString('hex');
    const stranger = crypto.keyPair();
    await expect(x.a.keepYou({ email: 'ada@example.org', you, key: stranger.publicKey.toString('hex'), sig: sig(you, stranger) })).rejects.toEqual(refusal(403));
    await expect(x.a.keepYou({ email: 'ada@example.org', you, key: firstKey.publicKey.toString('hex'), sig: sig({ ...you, workspace: { id: 'w2' } }) })).rejects.toEqual(refusal(403));
    expect(await x.a.keepYou({ email: 'ada@example.org', you, key: firstKey.publicKey.toString('hex'), sig: sig(you) })).toEqual({ kept: true });

    const phone = await device();
    const r = await x.a.signIn({ email: ' ADA@example.org', password: PASSWORD, device: phone.said('Phone') });
    expect(verifyHex(r.vouched.personKey, vouchMessage(phone.said('Phone').signing, r.vouched.id, 'Ada'), r.vouched.proof)).toBe(true);
    // Never the key the person's computers seal with.
    expect(r.you).toEqual({ workspace: { id: 'w1', secret: 's' }, from: { key: 'k', name: 'Laptop' } });
    expect(x.mails.at(-1)!.subject).toBe('Phone signed in to your account on Field server');
    await keepVouched(r.vouched, phone.asked, phone.file);
    // The first kept: a second does not replace it.
    expect(await x.a.keepYou({ email: 'ada@example.org', you, key: firstKey.publicKey.toString('hex'), sig: sig(you) })).toEqual({ kept: false });
    // Signing in again on the same device mails nothing more.
    const mailed = x.mails.length;
    await x.a.signIn({ email: 'ada@example.org', password: PASSWORD, device: phone.said('Phone') });
    expect(x.mails).toHaveLength(mailed);
  });

  it('makes an address wait after a few wrong passwords, whether it has an account or not', async () => {
    const x = accounts();
    await made(x);
    const d = await device();
    for (const email of ['ada@example.org', 'bob@example.org']) {
      for (let i = 0; i < FREE_TRIES; i++) await expect(x.a.signIn({ email, password: 'wrong password', device: d.said('Phone') })).rejects.toEqual(refusal(400));
      await expect(x.a.signIn({ email, password: PASSWORD, device: d.said('Phone') })).rejects.toEqual(refusal(429));
    }
    x.clock.now += 61_000;
    await expect(x.a.signIn({ email: 'ada@example.org', password: PASSWORD, device: d.said('Phone') })).resolves.toMatchObject({ vouched: expect.any(Object) });
  });

  it('chooses a password anew by a passcode, at once', async () => {
    const x = accounts();
    await made(x);
    const proof = await prove(x, 'ada@example.org', 'reset');
    // A proof to make an account is no proof to reset, nor the other way.
    await expect(x.a.create({ proof, password: PASSWORD, name: 'Ada', device: (await device()).said('Phone') })).rejects.toEqual(refusal(401));
    const again = await prove(x, 'ada@example.org', 'reset');
    await x.a.reset({ proof: again, password: 'a new password here' });
    expect(x.mails.at(-1)!.subject).toBe('Your password on Field server was changed');
    const d = await device();
    await expect(x.a.signIn({ email: 'ada@example.org', password: PASSWORD, device: d.said('Phone') })).rejects.toEqual(refusal(400));
    await expect(x.a.signIn({ email: 'ada@example.org', password: 'a new password here', device: d.said('Phone') })).resolves.toMatchObject({ vouched: expect.any(Object) });
  });

  it('changes an account’s address to one proved and free, and finds it by its identity’s id meanwhile', async () => {
    const x = accounts();
    const ada = await made(x);
    await made(x, 'bob@example.org');
    // An address with an account already is given no passcode that works (as to make one), so never a proof.
    x.clock.now += 61_000;
    await x.a.passcode('bob@example.org');
    expect(codeIn(x.mails.at(-1)!)).toBeUndefined();
    const proof = await prove(x, 'ada@new.example.org');
    await expect(x.a.changeEmail({ email: 'ada@example.org', password: 'not the password', proof })).rejects.toEqual(refusal(400));
    expect(await x.a.changeEmail({ email: 'ada@example.org', password: PASSWORD, proof })).toEqual({ email: 'ada@new.example.org' });
    // The old address no longer signs in; the identity's id finds it, with the password, and says the new address.
    await expect(x.a.signIn({ email: 'ada@example.org', password: PASSWORD, device: ada.said('Laptop') })).rejects.toEqual(refusal(400));
    expect(await x.a.lend({ email: 'ada@example.org', password: PASSWORD, person: ada.r.vouched.id })).toMatchObject({ email: 'ada@new.example.org' });
    // Another's id with this password finds nothing of theirs.
    const bobId = (await x.a.list()).find((a) => a.email === 'bob@example.org')!.person;
    await expect(x.a.lend({ email: 'nobody@example.org', password: 'not bob’s password', person: bobId })).rejects.toEqual(refusal(400));
    expect(x.mails.slice(-2).map((m) => [m.to, m.subject])).toEqual([
      ['ada@example.org', 'Your account on Field server has a new address'],
      ['ada@new.example.org', 'Your account on Field server'],
    ]);
  });

  it('lends the identity’s key to a device for one act, by the password, held there for that act alone', async () => {
    const x = accounts();
    const laptop = await made(x);
    await expect(x.a.lend({ email: 'ada@example.org', password: 'not the password' })).rejects.toEqual(refusal(400));
    const { key } = await x.a.lend({ email: 'ada@example.org', password: PASSWORD });
    expect(holdsIdentity((await readPerson(laptop.file))!)).toBe(false);
    const during = await withIdentityKey(key, async () => readPerson(laptop.file));
    expect(during && holdsIdentity(during)).toBe(true);
    expect(holdsIdentity((await readPerson(laptop.file))!)).toBe(false);
    expect(readFileSync(laptop.file, 'utf8')).not.toContain(key);
    // Not even where the act writes the person (a new name said): the key lent is never kept.
    await withIdentityKey(key, async () => renamePerson('Ada Lovelace', laptop.file));
    const after = (await readPerson(laptop.file))!;
    expect(after.name).toBe('Ada Lovelace');
    expect(holdsIdentity(after)).toBe(false);
    expect(readFileSync(laptop.file, 'utf8')).not.toContain(key.slice(0, 64));
  });

  it('keeps a key the device holds when the same key is pasted for an act that writes the person', async () => {
    const holder = join(tmp(), 'person.json');
    process.env.KURAA_PERSON = holder;
    const mine = await createPerson('Ada', holder);
    await withIdentityLine(exportPerson(mine), async () => renamePerson('Ada Lovelace', holder));
    const after = (await readPerson(holder))!;
    expect(after.name).toBe('Ada Lovelace');
    expect(after.secretKey?.equals(mine.secretKey!)).toBe(true);
  });

  it('takes an identity from the device holding it (Move…), which lets its key go; the recovery key stays the person’s', async () => {
    const x = accounts();
    const holder = join(tmp(), 'person.json');
    process.env.KURAA_PERSON = holder;
    const mine = await createPerson('Ada', holder);
    const own = { publicKey: (await signingKey(signingFile(holder))).publicKey.toString('hex') };
    const proof = await prove(x, 'ada@example.org');
    const start = await x.a.moveInStart({ proof, password: PASSWORD });
    const offer = moveOffer(mine, start.key, [own.publicKey]);
    const { event } = await x.a.moveInFinish({ id: start.id, offer, name: 'Ada', device: { signing: own.publicKey, name: 'Laptop' } });
    const after = await movedAway(event, start.key, holder);
    expect(after.secretKey).toBeNull();
    expect(after.publicKey.toString('hex')).toBe(start.key);
    const kept = JSON.parse(readFileSync(x.file, 'utf8')).accounts['ada@example.org'];
    expect(kept).toMatchObject({ person: mine.id, recovery: null, devices: [{ key: own.publicKey, name: 'Laptop' }] });
    expect(x.mails.at(-1)!.subject).toBe('Your identity is kept on Field server');
    // Another device signs in: vouched for by the key the identity moved to.
    const phone = await device();
    const r = await x.a.signIn({ email: 'ada@example.org', password: PASSWORD, device: phone.said('Phone') });
    expect(r.vouched).toMatchObject({ id: mine.id, personKey: start.key });
    await keepVouched(r.vouched, phone.asked, phone.file);
    // A move finished once only.
    await expect(x.a.moveInFinish({ id: start.id, offer, name: 'Ada', device: { signing: own.publicKey, name: 'Laptop' } })).rejects.toEqual(refusal(404));
  });

  it('gives an identity it made back to a device, which rotates and moves it from every key kept here; then the account is gone', async () => {
    const x = accounts();
    const laptop = await made(x);
    const out = await x.a.moveOutStart({ email: 'ada@example.org', password: PASSWORD });
    expect(out.recovery).toEqual(expect.any(String));
    const taken = await takeFromServer({ events: out.events, key: out.key, recovery: out.recovery }, out.keep, laptop.file);
    expect(taken.events.map((e) => e.t)).toEqual(['rot', 'mov']);
    expect(taken.person.secretKey).not.toBeNull();
    const all = resolveIdentity([...out.events, ...taken.events] as KeyEvent[])!;
    const heldHere = [out.key, out.recovery!].map((k) => Buffer.from(k, 'hex').subarray(32).toString('hex'));
    expect(heldHere).not.toContain(all.current);
    // Moving it only from the identity's key would leave the recovery key kept here able to take it: refused.
    await expect(x.a.moveOutFinish({ id: out.id, events: [] })).rejects.toEqual(refusal(400));
    await x.a.moveOutFinish({ id: out.id, events: taken.events });
    expect(await x.a.list()).toEqual([]);
    expect(x.mails.at(-1)!.subject).toBe('Your identity left Field server');
    await expect(x.a.signIn({ email: 'ada@example.org', password: PASSWORD, device: laptop.said('Laptop') })).rejects.toEqual(refusal(400));
  });

  it('gives an identity moved here back by a move alone, the person’s recovery key being theirs', async () => {
    const x = accounts();
    const holder = join(tmp(), 'person.json');
    process.env.KURAA_PERSON = holder;
    const mine = await createPerson('Ada', holder);
    const own = { publicKey: (await signingKey(signingFile(holder))).publicKey.toString('hex') };
    const proof = await prove(x, 'ada@example.org');
    const start = await x.a.moveInStart({ proof, password: PASSWORD });
    const { event } = await x.a.moveInFinish({ id: start.id, offer: moveOffer(mine, start.key, [own.publicKey]), name: 'Ada', device: { signing: own.publicKey, name: 'Laptop' } });
    await movedAway(event, start.key, holder);
    const out = await x.a.moveOutStart({ email: 'ada@example.org', password: PASSWORD });
    expect(out.recovery).toBeNull();
    const taken = await takeFromServer({ events: out.events, key: out.key, recovery: null }, out.keep, holder);
    expect(taken.events.map((e) => e.t)).toEqual(['mov']);
    await x.a.moveOutFinish({ id: out.id, events: taken.events });
    expect(await x.a.list()).toEqual([]);
    expect((await readPerson(holder))?.secretKey).not.toBeNull();
  });

  it('is reached by the app at /auth/api/account/…, and refused to a page elsewhere', async () => {
    const x = accounts();
    const seats = { onSessionsEnded: () => undefined, session: async () => null, sessionOf: async () => null };
    const site = new Web({ accounts: x.a, domain: 'localhost', origin: 'http://localhost', host: '127.0.0.1', port: 0, staticDir: '/nonexistent', seats: seats as never, server: {} as never, serverKey: SERVER, name: 'Field server' });
    const { port } = await site.start();
    try {
      const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
        fetch(`http://127.0.0.1:${port}/auth/api${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
      const info = await (await fetch(`http://127.0.0.1:${port}/auth/api/info`)).json() as { accounts: unknown };
      expect(info.accounts).toEqual({ domains: null, passwordLeast: PASSWORD_LEAST, vaults: true });
      expect((await post('/account/passcode', { email: 'ada@example.org' }, { origin: 'https://elsewhere.example' })).status).toBe(403);
      expect(x.mails).toHaveLength(0);
      const asked = await post('/account/passcode', { email: 'ada@example.org' });
      expect(asked.status).toBe(202);
      const { id } = await asked.json() as { id: string };
      const confirmed = await post('/account/confirm', { id, code: codeIn(x.mails[0]!) }, { origin: 'http://localhost' });
      expect(confirmed.status).toBe(200);
      const { proof } = await confirmed.json() as { proof: string };
      const d = await device();
      const createdR = await post('/account/create', { proof, password: PASSWORD, name: 'Ada', device: d.said('Laptop') });
      expect(createdR.status).toBe(201);
      const signedIn = await post('/account/signin', { email: 'ada@example.org', password: 'wrong password', device: d.said('Laptop') });
      expect([signedIn.status, (await signedIn.json() as { error: string }).error]).toEqual([400, 'That address and password do not match']);
      expect((await post('/account/nothing', {})).status).toBe(404);
    } finally {
      await site.close();
    }
  });
});
