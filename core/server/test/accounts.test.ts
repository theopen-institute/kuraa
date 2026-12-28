// Accounts (0611, 0643): identities in a server's control, signed in to by passkeys, never a password. An address proved
// by a passcode; the identity made and held here; a device vouched for by an app's ask, approved on the page by the
// account's passkey (its code given back to that app, its secret never leaving it); answers alike for addresses with an
// account and without. And the bridge between the two ways of keeping an identity, both ways: moved here from the
// device holding it (0454's move to a key made here), and taken back to a device, which moves it from every key kept
// here before the account is deleted. The device's half is the app's own (peers/person.ts).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { accountAskMessage, accountYouMessage, resolveIdentity, revokeKeyMessage, signHex, statementMessage, verifyHex } from '@kuraa-writer/host';
import { createPerson, readPerson, signingFile, signingKey } from '../../host/src/peers/person.js';
import { keepVouched, keepXwingAnswered, keptSaid, keyAnswered, keysToTakeBack, moveOffer, movedAway, requestKey, takeFromServer } from '../../host/src/peers/holder.js';
import { boxKeys, openSealedTo, xwingKeys } from '../../host/src/boxKey.js';
import { move, rotate } from '../../host/src/peers/kel.js';
import { edSigner } from '../../host/src/peers/keyKinds.js';
import { accountsKey, accountsKeyFile, sealSecret } from '../src/accountsKey.js';
import type { KeyPair } from '../../host/src/base/keys.js';
import { Accounts, AccountRefused, PASSKEY_WAIT_MS, accountKeysSealed, emailOf, type Account, type AccountAct, type AccountsOptions, type AskFor } from '../src/accounts.js';
import type { Mail } from '../src/mail.js';
import type { Passkey } from '../src/serverDevices.js';
import { Web } from '../src/web.js';
import { keepPersonKeyAnswered, offerPersonKey, personKeyHere, personKeyNamedHere, personKeysHere } from '../../host/src/peers/personKey.js';

const SERVER = 'ee'.repeat(32);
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
type X = ReturnType<typeof accounts>;

const codeIn = (m: Mail) => /\b(\d{3} ?\d{3})\b/.exec(m.text)?.[1]?.replace(' ', '');

/** A passkey as the web side keeps one it checked (the page made it). */
const passkey = (): Passkey => ({ id: randomBytes(16).toString('base64url'), publicKey: 'AA', counter: 0, created: 1, lastUsed: null, label: 'Safari on macOS' });

/** An address proved: its proof (and whether it has an account). A minute on first, as an address is mailed at most once a minute. */
async function prove(x: X, email: string, mode: 'any' | 'address' = 'any'): Promise<{ proof: string; account: boolean }> {
  x.clock.now += 61_000;
  const { id } = await x.a.passcode(email, mode);
  return x.a.confirm(id, codeIn(x.mails.at(-1)!)!);
}

/** A passkey with what its PRF gives (0709), as the page sends them: the same for it each time. */
const prfOfKey = (k: Passkey) => createHash('sha256').update(`prf\0${k.id}`).digest();
const withPrf = (k: Passkey): [Passkey, Buffer] => [k, prfOfKey(k)];
/** An account's first passkey, used again on the page: its id and PRF. */
const firstPasskey = (a: Account): [string, Buffer] => [a.passkeys![0]!.id, prfOfKey(a.passkeys![0]!)];

/** The public half of a recovery key, as the page makes it in its person's browser (0702: never the server's). */
const recoveryHalf = () => crypto.keyPair().publicKey.toString('hex');

/** An account made on the page, with its passkey; `recovery`, the recovery key its person's browser made, theirs alone. */
async function madeAccount(x: X, email = 'Ada@Example.org', name = 'Ada'): Promise<{ account: Account; key: Passkey; recovery: KeyPair }> {
  const key = passkey();
  const { proof } = await prove(x, email);
  const recovery = crypto.keyPair();
  const account = await x.a.create({ proof, name, recovery: recovery.publicKey.toString('hex') }, ...withPrf(key));
  return { account, key, recovery };
}

/**
 * An app's ask, approved on the page by the account (as its passkey was checked there): the grant the app then gives,
 * its secret the app's alone.
 */
async function granted(x: X, account: Account, kind: AskFor, person?: string, act?: AccountAct) {
  const secret = randomBytes(24).toString('base64url');
  const hash = createHash('sha256').update(secret).digest('hex');
  const { id } = x.a.ask({ for: kind, device: 'Laptop', hash, ...(person ? { person } : {}), ...(act ? { act } : {}) });
  const { code } = await x.a.approve(id, account, ...firstPasskey(account));
  return { ask: id, code, secret };
}

/** A device of the person's: its person file (development: kept in files), and the key it asks to be vouched for with. */
async function device() {
  const file = join(tmp(), 'person.json');
  // Each identity in its file (identityHome), as a device with a key store keeps it there.
  process.env.KURAA_PERSON = file;
  const asked = await requestKey(file);
  // Its X-Wing key too, as the app says it signing in (0870): nothing is sealed to its box key (0871).
  return { file, asked, said: (name: string) => ({ signing: asked.key.publicKey.toString('hex'), name, box: asked.box, ...(asked.xwing ? { xwing: asked.xwing } : {}) }) };
}

/** An account made, and a device signed in to it, which keeps what the server vouched. */
async function made(x: X, email = 'Ada@Example.org') {
  const { account, key, recovery } = await madeAccount(x, email, 'Ada');
  const d = await device();
  const r = await x.a.signIn({ grant: await granted(x, account, 'sign-in'), device: d.said('Laptop') });
  await keepVouched(r.vouched, d.asked, d.file);
  return { ...d, r, account, key, recovery };
}

/** A device's box key, as one says it (0702). */
const BOX = 'cd'.repeat(32);

const refusal = (status: number, message?: string) => expect.objectContaining({ status, ...(message ? { message } : {}) }) as unknown as AccountRefused;

describe('accounts in a server’s control', { timeout: 60_000 }, () => {
  it('reads an address as accounts are named by it', () => {
    expect(emailOf('  Ada@Example.ORG ')).toBe('ada@example.org');
    expect(emailOf('ada@localhost')).toBeNull();
    expect(emailOf('a b@example.org')).toBeNull();
    expect(emailOf(3)).toBeNull();
  });

  it('makes an account and its identity, kept here with its passkey, and vouches for a device the account approves', async () => {
    const x = accounts();
    const { r, file: personFile, asked, key, account } = await made(x);
    const signing = asked.key.publicKey.toString('hex');
    const v = r.vouched;
    expect(verifyHex(v.personKey, statementMessage(signing, v.id, 'Ada', asked.box, undefined, undefined, v.n!), v.proof)).toBe(true);
    // A device that names no box key is from before statements (0702), a device of no one's since 0712: refused.
    await expect(x.a.signIn({ grant: await granted(x, account, 'sign-in'), device: { signing: 'ef'.repeat(32), name: 'Old' } })).rejects.toEqual(refusal(400));
    // The device keeps the identity's public half only: the server holds it.
    const p = await readPerson(personFile);
    expect(p).toMatchObject({ id: v.id, name: 'Ada', secretKey: null });
    // Kept readable only by whoever runs the server; no password anywhere.
    expect(statSync(x.file).mode & 0o777).toBe(0o600);
    const kept = JSON.parse(readFileSync(x.file, 'utf8')).accounts['ada@example.org'];
    expect(kept.password).toBeUndefined();
    expect(kept).toMatchObject({ person: v.id, name: 'Ada', devices: [{ key: signing, name: 'Laptop' }], passkeys: [{ id: key.id }] });
    expect(kept.recovery).toBeUndefined();
    expect(x.mails.map((m) => m.subject)).toContain('Your account on Field server');
    // Across a restart.
    expect(await x.make().list()).toEqual([{ email: 'ada@example.org', person: v.id, name: 'Ada', devices: 1, passkeys: 1, made: expect.any(Number) }]);
    expect(await x.make().byCredential(key.id)).toMatchObject({ account: { email: 'ada@example.org' }, passkey: { id: key.id } });
  });

  it('keeps its accounts’ identity keys sealed: in their vault (0709), or one from before by a key kept apart from the data folder (0702, M2)', async () => {
    const sealKey = randomBytes(32);
    const x = accounts({ sealKey, sealKeyFile: '/elsewhere/accounts.key' });
    const { account, key } = await made(x);
    const written = readFileSync(x.file, 'utf8');
    expect(JSON.parse(written).accounts['ada@example.org'].key).toMatch(/^vault1:/);
    // In its vault, not by the accounts' key: a missing accounts' key may be made (1000 S7: asked of the file's one reader).
    expect(await accountKeysSealed(x.file)).toBe(false);
    expect(written).not.toContain((await x.a.unlock(account, ...firstPasskey(account))).secret.toString('hex'));
    // The same across a restart.
    const again = new Accounts({ file: x.file, mail: async () => undefined, serverKey: SERVER, name: 'Field server', origin: 'https://field.example.org', sealKey });
    expect((await again.byCredential(key.id))!.account.key).toBe(account.key);
    // One kept from before 0709, its key in no vault: sealed at rest by the accounts' key.
    const kept = JSON.parse(written) as { accounts: Record<string, Record<string, unknown>> };
    kept.accounts['ada@example.org']!.key = sealSecret(sealKey, crypto.keyPair().secretKey.toString('hex'), `${account.person}\0key`);
    delete kept.accounts['ada@example.org']!.vault;
    writeFileSync(x.file, JSON.stringify(kept));
    // Sealed by it: never made anew where it is missing; nor where the file cannot be read; none kept, it may be.
    expect(await accountKeysSealed(x.file)).toBe(true);
    expect(await accountKeysSealed(join(tmp(), 'none.json'))).toBe(false);
    const broken = join(tmp(), 'broken.json');
    writeFileSync(broken, '{ not');
    expect(await accountKeysSealed(broken)).toBe(true);
    // Without it, or with another, they open nowhere, and it says where the key was.
    const without = new Accounts({ file: x.file, mail: async () => undefined, serverKey: SERVER, name: 'Field server', origin: 'https://field.example.org', sealKeyFile: '/elsewhere/accounts.key' });
    await expect(without.list()).rejects.toThrow(/missing \(\/elsewhere\/accounts.key\)/);
    const other = new Accounts({ file: x.file, mail: async () => undefined, serverKey: SERVER, name: 'Field server', origin: 'https://field.example.org', sealKey: randomBytes(32) });
    await expect(other.list()).rejects.toThrow(/another key/);
  });

  it('makes the accounts’ key once, apart from the data folder, and reads it after', async () => {
    const dir = tmp();
    const file = accountsKeyFile(join(dir, 'data'), join(dir, 'config', 'accounts.key'));
    expect(await accountsKey(file, false)).toBeNull();
    const key = await accountsKey(file, true);
    expect(key).toHaveLength(32);
    expect(statSync(file).mode & 0o777).toBe(0o600);
    expect(await accountsKey(file, true)).toEqual(key);
    expect(accountsKeyFile(join(dir, 'data'))).not.toContain(join(dir, 'data'));
  });

  it('makes an identity whose recovery key its person’s browser made, never seen here; recovered by it, the account gone (0702, principle 1)', async () => {
    const x = accounts();
    const { proof } = await prove(x, 'ada@example.org');
    const mine = crypto.keyPair();
    await expect(x.a.create({ proof, name: 'Ada', recovery: 'not a key' }, ...withPrf(passkey()))).rejects.toEqual(refusal(400));
    // Never made here (0702: always its person's): none given, none made.
    await expect(x.a.create({ proof, name: 'Ada' }, ...withPrf(passkey()))).rejects.toEqual(refusal(400));
    const account = await x.a.create({ proof, name: 'Ada', recovery: mine.publicKey.toString('hex') }, ...withPrf(passkey()));
    expect('recovery' in account).toBe(false);
    expect(JSON.parse(readFileSync(x.file, 'utf8')).accounts['ada@example.org'].recovery).toBeUndefined();
    // Its person rotates with it, wherever they are: the account, whose key acts as no one now, deleted on that log.
    const rotation = rotate(account.events, mine, crypto.keyPair(), []);
    expect(await x.a.remove({ email: account.email, events: [...account.events, rotation] })).toEqual({ removed: true });
  });

  it('takes a proof once, for what it was asked for, and a name', async () => {
    // A passcode adds a passkey here, as the server's admins chose (0702).
    const x = accounts();
    const { proof } = await prove(x, 'ada@example.org');
    await expect(x.a.create({ proof, name: ' ', recovery: recoveryHalf() }, ...withPrf(passkey()))).rejects.toEqual(refusal(400));
    await x.a.create({ proof, name: 'Ada', recovery: recoveryHalf() }, ...withPrf(passkey()));
    await expect(x.a.create({ proof, name: 'Ada', recovery: recoveryHalf() }, ...withPrf(passkey()))).rejects.toEqual(refusal(401));
    // An address with an account proves a sign-in: a passkey added, never a second account.
    const again = await prove(x, 'ada@example.org');
    expect(again.account).toBe(true);
    await expect(x.a.create({ proof: again.proof, name: 'Ada', recovery: recoveryHalf() }, ...withPrf(passkey()))).rejects.toEqual(refusal(401));
    const added = await x.a.addPasskey(again.proof, ...withPrf(passkey()));
    expect(added.passkeys).toHaveLength(2);
    expect(x.mails.at(-1)!.subject).toBe('A passkey was made for your account on Field server');
    // A new address's proof (for Change address) makes nothing: it would pass by an owner's invitation.
    const address = await prove(x, 'bob@example.org', 'address');
    await expect(x.a.create({ proof: address.proof, name: 'Bob', recovery: recoveryHalf() }, ...withPrf(passkey()))).rejects.toEqual(refusal(401));
  });

  it('names a device’s X-Wing key as it signs in, and seals the account’s vault to it, bound to what it is (0870)', async () => {
    const x = accounts();
    const { account } = await madeAccount(x);
    const d = await device();
    const signing = d.asked.key.publicKey.toString('hex');
    expect(d.asked.xwing).toBeDefined();
    const r = await x.a.signIn({ grant: await granted(x, account, 'sign-in'), device: d.said('Laptop') });
    // Named by the identity in the same act, as a holder names it for a device paired by words; kept by the device.
    expect(r.xwing).toMatchObject({ key: signing, person: account.person, xwing: d.asked.xwing!.xwing });
    await keepVouched(r.vouched, d.asked, d.file);
    expect(await keepXwingAnswered(r.xwing, d.asked, d.file)).toBe(true);
    // The vault sealed to its X-Wing key, for the account's vault alone: its box key opens nothing of it.
    const at = x.clock.now;
    const listed = await x.a.passkeysFor({ email: account.email, key: signing, at, sig: signHex('device', d.asked.key, accountAskMessage(SERVER, account.email, 'passkeys', at)) });
    expect(openSealedTo(await xwingKeys(d.file), listed.vault!, 'kuraa-account-vault')).not.toBeNull();
    expect(openSealedTo(await xwingKeys(d.file), listed.vault!, 'kuraa-settings-key')).toBeNull();
    const box = await boxKeys(d.file);
    expect(() => openSealedTo(box, listed.vault!, 'kuraa-account-vault')).toThrow(/box key/);
    // A word for the key that is not the device's own is left out: the device signs in, with nothing named.
    const other = await device();
    const wrong = { xwing: other.asked.xwing!.xwing, proof: d.asked.xwing!.proof };
    const r2 = await x.a.signIn({ grant: await granted(x, account, 'sign-in'), device: { ...other.said('Phone'), xwing: wrong } });
    expect(r2.xwing).toBeUndefined();
  });

  it('names the person’s own sealing key as a device offers it signing in, and keeps none of it (1041)', async () => {
    const x = accounts();
    const { account } = await madeAccount(x);
    const laptop = await device();
    const offered = await offerPersonKey(null, laptop.file);
    expect(offered.named).toBeUndefined();
    const r = await x.a.signIn({ grant: await granted(x, account, 'sign-in'), device: { ...laptop.said('Laptop'), personKey: offered } });
    // Named by the identity, the key the device offered; the device keeps it as the person's once it is named.
    expect(r.personKey).toMatchObject({ person: account.person, xwing: offered.offer });
    const person = await keepVouched(r.vouched, laptop.asked, laptop.file);
    expect(await personKeyHere(laptop.file)).toBeNull();
    expect(await keepPersonKeyAnswered(r.personKey, person.events, laptop.file)).toBe(true);
    expect((await personKeyHere(laptop.file))!.publicKey.toString('hex')).toBe(offered.offer);
    expect(await personKeyNamedHere(account.person, laptop.file)).toEqual(r.personKey);
    // The server has the statement and no key: nothing it keeps holds the secret half.
    const kept = readFileSync(x.file, 'utf8');
    expect(kept).toContain(offered.offer!);
    expect(kept).not.toContain((await personKeyHere(laptop.file))!.secretKey.toString('hex'));
    // A second device signing in offers one too: the one named stands, and this device waits for the laptop to seal it.
    const phone = await device();
    const second = await offerPersonKey(null, phone.file);
    const r2 = await x.a.signIn({ grant: await granted(x, account, 'sign-in'), device: { ...phone.said('Phone'), personKey: second } });
    expect(r2.personKey).toEqual(r.personKey);
    const there = await keepVouched(r2.vouched, phone.asked, phone.file);
    expect(await keepPersonKeyAnswered(r2.personKey, there.events, phone.file)).toBe(true);
    expect(await personKeyHere(phone.file)).toBeNull();
    // A statement of another identity's, sent as its own, names nothing here.
    const other = await madeAccount(x, 'bo@example.org', 'Bo');
    const tablet = await device();
    const r3 = await x.a.signIn({ grant: await granted(x, other.account, 'sign-in'), device: { ...tablet.said('Tablet'), personKey: { named: r.personKey } } });
    expect(r3.personKey).toBeUndefined();
    // The phone removed (decision 6): the server names anew the key the laptop offers with the act, numbered past the
    // first, and the laptop keeps it as the person's, the one before beside it.
    const removal = { kind: 'revoke' as const, key: phone.said('Phone').signing, name: 'Phone', lost: true };
    const anew = await offerPersonKey(null, laptop.file);
    const gone = await x.a.act({ grant: await granted(x, account, 'act', account.person, removal), act: removal, personKey: { offer: anew.offer } });
    // The server's own device for the person, stated as what it is (decision 3), and one kept from before that said
    // none stated anew: sealed to by its own keys, never the person's own.
    const own = { key: 'cd'.repeat(32), box: 'ce'.repeat(32) };
    const unlockedNow = (await (x.a as unknown as { granted(g: unknown, want: string): Promise<{ unlocked: Parameters<Accounts['vouchServerDevice']>[1] }> }).granted(await granted(x, account, 'sign-in'), 'sign-in')).unlocked;
    const stated = await x.a.vouchServerDevice(account, unlockedNow, async () => own);
    expect(stated.vouched.keyName).toBe('Field server');
    expect(verifyHex(stated.vouched.personKey, statementMessage(own.key, account.person, 'Ada', own.box, 'Field server', undefined, stated.vouched.n!), stated.vouched.proof)).toBe(true);
    const { keyName: _none, ...before } = stated.vouched;
    expect((await x.a.vouchServerDevice(account, unlockedNow, async () => own, before)).vouched.n).toBeGreaterThan(stated.vouched.n!);
    expect((await x.a.vouchServerDevice(account, unlockedNow, async () => own, stated.vouched)).vouched.n).toBe(stated.vouched.n);
    // Made without the key removed: sealed to it by no one, whatever a workspace's records say of it yet.
    expect(gone.personKey).toMatchObject({ person: account.person, xwing: anew.offer, without: [removal.key] });
    expect(gone.personKey!.n).toBeGreaterThan(r.personKey!.n);
    expect(await keepPersonKeyAnswered(gone.personKey, person.events, laptop.file)).toBe(true);
    expect((await personKeysHere(laptop.file)).map((k) => k.publicKey.toString('hex'))).toEqual([anew.offer, offered.offer]);
    // An answer lost on the way (the fifth review): the device offers another key as it asks again, the server answers
    // with the one it named, and the device still has that one, kept until an answer settled it.
    const tablet2 = await device();
    const lost = await offerPersonKey(null, tablet2.file);
    const y = accounts();
    const made = await madeAccount(y, 'cy@example.org', 'Cy');
    const first = await y.a.signIn({ grant: await granted(y, made.account, 'sign-in'), device: { ...tablet2.said('Tablet'), personKey: lost } });
    const again = await offerPersonKey(null, tablet2.file);
    expect(again.offer).not.toBe(lost.offer);
    const answered = await y.a.signIn({ grant: await granted(y, made.account, 'sign-in'), device: { ...tablet2.said('Tablet'), personKey: again } });
    expect(answered.personKey).toEqual(first.personKey);
    const cy = await keepVouched(answered.vouched, tablet2.asked, tablet2.file);
    expect(await keepPersonKeyAnswered(answered.personKey, cy.events, tablet2.file)).toBe(true);
    expect((await personKeyHere(tablet2.file))!.publicKey.toString('hex')).toBe(lost.offer);
    // With nothing offered the key stays as it is.
    const removal2 = { ...removal, key: 'cd'.repeat(32) };
    expect((await x.a.act({ grant: await granted(x, account, 'act', account.person, removal2), act: removal2 })).personKey).toBeUndefined();
  });

  it('adds a passkey from a device of its person’s, or by mail always (0952); lists them for a device, and removes one by an act (0702, M2)', async () => {
    const x = accounts();
    const laptop = await made(x);
    const { account } = laptop;
    const signing = laptop.asked.key;
    const asking = (what: 'passkeys' | 'passkey-link', key = signing) => {
      const at = x.clock.now;
      return { email: account.email, key: key.publicKey.toString('hex'), at, sig: signHex('device', key, accountAskMessage(SERVER, account.email, what, at)) };
    };
    // A passcode to the address is mailed, always (0952): one that is wrong proves nothing.
    x.clock.now += 61_000;
    const { id } = await x.a.passcode(account.email);
    expect(codeIn(x.mails.at(-1)!)).toEqual(expect.any(String));
    await expect(x.a.confirm(id, codeIn(x.mails.at(-1)!) === '123456' ? '654321' : '123456')).rejects.toEqual(refusal(400));
    // A device of theirs asks for a link: good for that alone, and once.
    await expect(x.a.passkeyLink({ ...asking('passkeys') })).rejects.toEqual(refusal(403));
    const stranger = crypto.keyPair();
    await expect(x.a.passkeyLink(asking('passkey-link', stranger))).rejects.toEqual(refusal(403));
    const { url } = await x.a.passkeyLink(asking('passkey-link'));
    const proof = new URL(url).hash.replace('#passkey=', '');
    expect(url.startsWith('https://field.example.org/auth/app#passkey=')).toBe(true);
    const second = passkey();
    expect((await x.a.addPasskey(proof, ...withPrf(second))).passkeys).toHaveLength(2);
    await expect(x.a.addPasskey(proof, ...withPrf(passkey()))).rejects.toEqual(refusal(401));
    expect(x.mails.at(-1)!.text).toMatch(/from a device of yours/);
    // Listed for a device, signed for that; with the account's vault key sealed to its box key (0709), for a passkey it adds.
    const listed = await x.a.passkeysFor(asking('passkeys'));
    expect(listed).toEqual({ passkeys: expect.arrayContaining([expect.objectContaining({ id: second.id, byEmail: false }), expect.objectContaining({ id: laptop.key.id, byEmail: false })]), emailPasskeys: { mine: true, server: true }, vault: expect.any(String) });
    expect(listed.passkeys).toHaveLength(2);
    // By mail, always (0952): marked so. The act an app before 0952 signed to choose that is taken, changing nothing.
    const on = { kind: 'email-passkeys' as const, on: false };
    await x.a.act({ grant: await granted(x, account, 'act', account.person, on), act: on });
    const byMail = await prove(x, account.email);
    const third = passkey();
    expect((await x.a.addPasskey(byMail.proof, ...withPrf(third))).passkeys!.find((p) => p.id === third.id)).toMatchObject({ byEmail: true });
    // One removed by an act, never the last.
    const remove = { kind: 'passkey-remove' as const, id: third.id, label: third.label };
    await x.a.act({ grant: await granted(x, account, 'act', account.person, remove), act: remove });
    expect((await x.a.passkeysFor(asking('passkeys'))).passkeys.map((p) => p.id)).not.toContain(third.id);
    for (const p of [second]) {
      const r = { kind: 'passkey-remove' as const, id: p.id, label: p.label };
      await x.a.act({ grant: await granted(x, account, 'act', account.person, r), act: r });
    }
    const last = { kind: 'passkey-remove' as const, id: laptop.key.id, label: laptop.key.label };
    await expect(x.a.act({ grant: await granted(x, account, 'act', account.person, last), act: last })).rejects.toEqual(refusal(409));
  });

  it('answers each address alike, saying only to whoever reads its mail whether it has an account', async () => {
    // A passcode adds a passkey here, as the server's admins chose (0702): else an account's address gets none.
    const x = accounts();
    await madeAccount(x);
    // A new address that has an account already is mailed so, with no passcode.
    x.clock.now += 61_000;
    const { id } = await x.a.passcode('ada@example.org', 'address');
    expect(codeIn(x.mails.at(-1)!)).toBeUndefined();
    expect(x.mails.at(-1)!.subject).toBe('You have an account on Field server');
    await expect(x.a.confirm(id, '000000')).rejects.toEqual(refusal(400, 'That passcode is not right'));
    // On the page, either: its passcode says which once typed.
    expect((await prove(x, 'ada@example.org')).account).toBe(true);
    expect((await prove(x, 'bob@example.org')).account).toBe(false);
  });

  it('restores an account by mail where the server keeps a recovery key, and signs in only where it does not (0709)', async () => {
    // Without one: a passkey added by mail signs in, and opens nothing; one with no PRF seals nothing, so is refused.
    const x = accounts();
    const { account } = await made(x);
    const byMail = passkey();
    const added = await x.a.addPasskey((await prove(x, account.email)).proof, ...withPrf(byMail));
    expect(added.locked).toBe(true);
    await expect(x.a.unlock(added, byMail.id, prfOfKey(byMail))).rejects.toEqual(refusal(403));
    expect(x.a.offered.recovers).toBe(false);
    await expect(x.a.create({ proof: (await prove(x, 'bea@example.org')).proof, name: 'Bea', recovery: recoveryHalf() }, passkey(), null)).rejects.toEqual(refusal(400));

    // With one: the server's copy opens it, for a passkey added by mail (given its own wrap) and for one with no PRF. Mail
    // adds a passkey there without the admins choosing it for everyone: each account's own choice, on at first.
    const recoveryKey = randomBytes(32);
    const y = accounts({ recoveryKey });
    const ada = await made(y);
    const lost = passkey();
    const restored = await y.a.addPasskey((await prove(y, ada.account.email)).proof, ...withPrf(lost));
    expect(restored.locked).toBeUndefined();
    // Its other passkey there to be told of it, it waits three days first (0805).
    expect(restored.waits).toBe(y.clock.now + PASSKEY_WAIT_MS);
    y.clock.now += PASSKEY_WAIT_MS;
    const opened = await y.a.unlock((await y.a.byCredential(lost.id))!.account, lost.id, prfOfKey(lost));
    expect(opened.vault).not.toBeNull();
    const plain = passkey();
    const withNone = await y.a.addPasskey((await prove(y, ada.account.email)).proof, plain, null);
    expect(withNone.waits).toBeDefined();
    y.clock.now += PASSKEY_WAIT_MS;
    expect((await y.a.unlock((await y.a.byCredential(plain.id))!.account, plain.id, null)).secret).toEqual(opened.secret);
    // The data folder without the recovery key (a disk copy, a backup) opens it for no passkey but those that wrap it.
    const copy = new Accounts({ file: y.file, mail: async () => undefined, serverKey: SERVER, name: 'Field server', origin: 'https://field.example.org' });
    const there = (await copy.byCredential(plain.id))!.account;
    await expect(copy.unlock(there, plain.id, null)).rejects.toEqual(refusal(403));
    expect((await copy.unlock(there, lost.id, prfOfKey(lost))).secret).toEqual(opened.secret);
    expect(readFileSync(y.file, 'utf8')).not.toContain(recoveryKey.toString('hex'));

    // Its person turned that off before 0952 (kept so): mail adds one all the same now (0952).
    const kept = JSON.parse(readFileSync(y.file, 'utf8')) as { accounts: Record<string, { emailPasskeys?: boolean }> };
    kept.accounts[ada.account.email]!.emailPasskeys = false;
    writeFileSync(y.file, JSON.stringify(kept));
    const off = { ...y, a: y.make() };
    expect((await prove(off, ada.account.email)).proof).toEqual(expect.any(String));
  });

  it('mails an address at most once a minute, and only at the domains offered', async () => {
    const x = accounts({ domains: ['example.org'] });
    await x.a.passcode('ada@example.org');
    await expect(x.a.passcode('ada@example.org')).rejects.toEqual(refusal(429));
    await expect(x.a.passcode('ada@elsewhere.org')).rejects.toEqual(refusal(403));
    expect(x.a.offered).toEqual({ domains: ['example.org'], byInvitation: false, passkeys: true, recovers: false });
  });

  it('takes ten wrong passcodes a day for an address, whichever passcodes they were for, the same with an account or none (0694)', async () => {
    // A passcode adds a passkey here, as the server's admins chose (0702): else an account's address gets none.
    const x = accounts();
    await madeAccount(x);
    const wrong = async (email: string) => {
      x.clock.now += 61_000;
      const { id } = await x.a.passcode(email);
      const code = codeIn(x.mails.at(-1)!)!;
      return { id, wrong: code === '000000' ? '111111' : '000000' };
    };
    for (const email of ['ada@example.org', 'bob@example.org']) {
      // Five on one passcode end it; five on the next end the day.
      const first = await wrong(email);
      for (let i = 0; i < 4; i++) await expect(x.a.confirm(first.id, first.wrong)).rejects.toEqual(refusal(400, 'That passcode is not right'));
      await expect(x.a.confirm(first.id, first.wrong)).rejects.toEqual(refusal(400, 'Too many wrong passcodes: ask for a new one'));
      const second = await wrong(email);
      // One waiting meanwhile stops working with the tenth wrong try, right or not.
      x.clock.now += 61_000;
      const waiting = await x.a.passcode(email);
      const right = codeIn(x.mails.at(-1)!)!;
      for (let i = 0; i < 4; i++) await expect(x.a.confirm(second.id, second.wrong)).rejects.toEqual(refusal(400));
      await expect(x.a.confirm(second.id, second.wrong)).rejects.toEqual(refusal(429, 'Too many wrong passcodes today. Try again tomorrow, or use your passkey'));
      await expect(x.a.confirm(waiting.id, right)).rejects.toEqual(refusal(429));
      x.clock.now += 61_000;
      await expect(x.a.passcode(email)).rejects.toEqual(refusal(429));
    }
    // Another address is not held back by them.
    expect((await prove(x, 'cy@example.org')).account).toBe(false);
    // A day after the first wrong try, passcodes work again.
    x.clock.now += 24 * 60 * 60_000;
    expect((await prove(x, 'ada@example.org')).account).toBe(true);
  });

  it('forgets an address’s wrong passcodes once one is right', async () => {
    const x = accounts();
    for (let round = 0; round < 3; round++) {
      x.clock.now += 61_000;
      const { id } = await x.a.passcode('ada@example.org');
      const code = codeIn(x.mails.at(-1)!)!;
      for (let i = 0; i < 4; i++) await expect(x.a.confirm(id, code === '000000' ? '111111' : '000000')).rejects.toEqual(refusal(400));
      await expect(x.a.confirm(id, code)).resolves.toMatchObject({ account: false });
    }
  });

  it('checks no guess at a passcode that the wrong passcodes’ count could not keep, nor past its tries (0969, S-1)', async () => {
    const x = accounts({ wrongMost: 3 });
    const wrongOnce = async (email: string) => {
      x.clock.now += 61_000;
      const { id } = await x.a.passcode(email);
      const code = codeIn(x.mails.at(-1)!)!;
      await expect(x.a.confirm(id, code === '000000' ? '111111' : '000000')).rejects.toEqual(refusal(400, 'That passcode is not right'));
    };
    // The count full of others' addresses, each wrong a moment ago.
    for (const email of ['a@example.org', 'b@example.org', 'c@example.org']) await wrongOnce(email);
    x.clock.now += 61_000;
    const { id } = await x.a.passcode('ada@example.org');
    const right = codeIn(x.mails.at(-1)!)!;
    // A guess for an address not counted is refused before it is compared, and the passcode is dropped: the right one after fails too.
    await expect(x.a.confirm(id, right === '000000' ? '111111' : '000000')).rejects.toEqual(refusal(429));
    await expect(x.a.confirm(id, right)).rejects.toEqual(refusal(404));
    await expect(x.a.confirm(id, right)).rejects.toEqual(refusal(404));
    // A day on, the others stale: counted again, and a passcode's five tries end it, the right code after them refused.
    x.clock.now += 24 * 60 * 60_000;
    x.clock.now += 61_000;
    const again = await x.a.passcode('ada@example.org');
    const code = codeIn(x.mails.at(-1)!)!;
    for (let i = 0; i < 4; i++) await expect(x.a.confirm(again.id, code === '000000' ? '111111' : '000000')).rejects.toEqual(refusal(400, 'That passcode is not right'));
    await expect(x.a.confirm(again.id, code === '000000' ? '111111' : '000000')).rejects.toEqual(refusal(400, 'Too many wrong passcodes: ask for a new one'));
    await expect(x.a.confirm(again.id, code)).rejects.toEqual(refusal(404));
  });

  it('keeps an approval to the app that asked: its secret, its code, once, and five wrong codes end it', async () => {
    const x = accounts();
    const { account } = await madeAccount(x);
    const d = await device();
    // Unapproved: nothing.
    const secret = 'the app’s secret, never sent';
    const hash = createHash('sha256').update(secret).digest('hex');
    const { id, url } = x.a.ask({ for: 'sign-in', device: 'Phone', hash });
    expect(url).toBe(`https://field.example.org/auth/app#ask=${id}`);
    expect(x.a.askShown(id)).toMatchObject({ for: 'sign-in', device: 'Phone' });
    await expect(x.a.signIn({ grant: { ask: id, code: '123456', secret }, device: d.said('Phone') })).rejects.toEqual(refusal(401));
    const { code } = await x.a.approve(id, account, ...firstPasskey(account));
    expect(code).toMatch(/^\d{6}$/);
    // Approved once; the page says so after.
    expect(() => x.a.askShown(id)).toThrow(/Approved already/);
    // The code without the secret (someone who saw the page): refused, and the ask still waits.
    await expect(x.a.signIn({ grant: { ask: id, code, secret: 'a guess at the secret' }, device: d.said('Phone') })).rejects.toEqual(refusal(403));
    // For something else: refused.
    await expect(x.a.act({ grant: { ask: id, code, secret }, act: { kind: 'name', name: 'Ada', key: d.said('Phone').signing } })).rejects.toEqual(refusal(401));
    // Wrong codes: four refused, the fifth ends it.
    const wrong = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 4; i++) await expect(x.a.signIn({ grant: { ask: id, code: wrong, secret }, device: d.said('Phone') })).rejects.toEqual(refusal(400));
    expect(await x.a.signIn({ grant: { ask: id, code, secret }, device: d.said('Phone') })).toMatchObject({ email: 'ada@example.org' });
    // Used up.
    await expect(x.a.signIn({ grant: { ask: id, code, secret }, device: d.said('Phone') })).rejects.toEqual(refusal(401));
    const other = x.a.ask({ for: 'sign-in', device: 'Phone', hash });
    await x.a.approve(other.id, account, ...firstPasskey(account));
    for (let i = 0; i < 5; i++) await expect(x.a.signIn({ grant: { ask: other.id, code: wrong, secret }, device: d.said('Phone') })).rejects.toBeInstanceOf(AccountRefused);
    await expect(x.a.signIn({ grant: { ask: other.id, code, secret }, device: d.said('Phone') })).rejects.toEqual(refusal(401));
    // And ten minutes on, an ask is gone.
    const late = x.a.ask({ for: 'sign-in', device: 'Phone', hash });
    x.clock.now += 10 * 60_000 + 1;
    await expect(x.a.approve(late.id, account, ...firstPasskey(account))).rejects.toEqual(refusal(404));
  });

  it('approves an ask for an identity only by that identity’s account', async () => {
    const x = accounts();
    const ada = await madeAccount(x);
    const bob = await madeAccount(x, 'bob@example.org', 'Bob');
    const hash = 'ab'.repeat(32);
    const act = { kind: 'name' as const, name: 'Ada', key: 'ab'.repeat(32) };
    expect(() => x.a.ask({ for: 'act', device: 'Laptop', hash, act })).toThrow(AccountRefused);
    const { id } = x.a.ask({ for: 'act', device: 'Laptop', hash, person: ada.account.person, act });
    // Shown without a word of the account (0702, low): the same for an identity kept here or not.
    expect(x.a.askShown(id)).toMatchObject({ for: 'act', device: 'Laptop', act });
    expect(x.a.askShown(id)).not.toHaveProperty('name');
    const nobody = x.a.ask({ for: 'act', device: 'Laptop', hash, person: 'f'.repeat(64), act });
    expect(Object.keys(x.a.askShown(nobody.id))).toEqual(Object.keys(x.a.askShown(id)));
    await expect(x.a.approve(id, bob.account, ...firstPasskey(bob.account))).rejects.toEqual(refusal(403));
    // The link back names the identity, so it opens that person's window.
    expect(await x.a.approve(id, ada.account, ...firstPasskey(ada.account))).toEqual({ code: expect.stringMatching(/^\d{6}$/), person: ada.account.person });
  });

  it('signs in another device, vouched for, and gives it the settings’ workspace a device of the person’s handed here', async () => {
    const x = accounts();
    const first = await made(x);
    const firstKey = first.asked.key;
    const you = { workspace: { id: 'w1', secret: 's' }, from: { key: 'k', name: 'Laptop' }, seal: 'ab'.repeat(32) };
    const sig = (body: unknown, key = firstKey, at = x.clock.now) => signHex('device', key, accountYouMessage(SERVER, 'ada@example.org', JSON.stringify(body), at));
    const stranger = crypto.keyPair();
    await expect(x.a.keepYou({ email: 'ada@example.org', you, key: stranger.publicKey.toString('hex'), at: x.clock.now, sig: sig(you, stranger) })).rejects.toEqual(refusal(403));
    await expect(x.a.keepYou({ email: 'ada@example.org', you, key: firstKey.publicKey.toString('hex'), at: x.clock.now, sig: sig({ ...you, workspace: { id: 'w2' } }) })).rejects.toEqual(refusal(403));
    const handed = { email: 'ada@example.org', you, key: firstKey.publicKey.toString('hex'), at: x.clock.now, sig: sig(you) };
    expect(await x.a.keepYou(handed)).toEqual({ kept: true });
    // A copy of that ask, sent again, is not taken (0709); nor one signed long ago.
    await expect(x.a.keepYou(handed)).rejects.toEqual(refusal(403, 'This ask was made already: ask again'));
    const old = x.clock.now - 10 * 60_000;
    await expect(x.a.keepYou({ ...handed, at: old, sig: sig(you, firstKey, old) })).rejects.toEqual(refusal(403));

    const phone = await device();
    const r = await x.a.signIn({ grant: await granted(x, first.account, 'sign-in'), device: phone.said('Phone') });
    expect(verifyHex(r.vouched.personKey, statementMessage(phone.said('Phone').signing, r.vouched.id, 'Ada', phone.asked.box, undefined, undefined, r.vouched.n!), r.vouched.proof)).toBe(true);
    // Never the key the person's computers seal with.
    expect(r.you).toEqual({ workspace: { id: 'w1', secret: 's' }, from: { key: 'k', name: 'Laptop' } });
    expect(x.mails.at(-1)!.subject).toBe('Phone signed in to your account on Field server');
    await keepVouched(r.vouched, phone.asked, phone.file);
    // The same again, asked anew, changes nothing; its secret made anew (a device removed as lost, 0702, M11) replaces it.
    x.clock.now += 1000;
    expect(await x.a.keepYou({ email: 'ada@example.org', you, key: firstKey.publicKey.toString('hex'), at: x.clock.now, sig: sig(you) })).toEqual({ kept: false });
    const anew = { ...you, workspace: { id: 'w1', secret: 't' } };
    expect(await x.a.keepYou({ email: 'ada@example.org', you: anew, key: firstKey.publicKey.toString('hex'), at: x.clock.now, sig: sig(anew) })).toEqual({ kept: true });
    expect((await x.a.signIn({ grant: await granted(x, first.account, 'sign-in'), device: phone.said('Phone') })).you).toEqual({ workspace: { id: 'w1', secret: 't' }, from: { key: 'k', name: 'Laptop' } });
    // Signing in again on the same device mails nothing more.
    const mailed = x.mails.length;
    await x.a.signIn({ grant: await granted(x, first.account, 'sign-in'), device: phone.said('Phone') });
    expect(x.mails).toHaveLength(mailed);
  });

  it('changes an account’s address to one proved and free, and finds it by its identity’s id meanwhile', async () => {
    const x = accounts();
    const ada = await made(x);
    await madeAccount(x, 'bob@example.org', 'Bob');
    // An address with an account already is given no passcode that works for a new address, so never a proof.
    x.clock.now += 61_000;
    await x.a.passcode('bob@example.org', 'address');
    expect(codeIn(x.mails.at(-1)!)).toBeUndefined();
    const { proof } = await prove(x, 'ada@new.example.org', 'address');
    // A proof made on the page (to make an account) is not one for a new address.
    const pageProof = await prove(x, 'ada@other.example.org');
    await expect(x.a.changeEmail({ grant: await granted(x, ada.account, 'email', ada.account.person), proof: pageProof.proof })).rejects.toEqual(refusal(401));
    expect(await x.a.changeEmail({ grant: await granted(x, ada.account, 'email', ada.account.person), proof })).toEqual({ email: 'ada@new.example.org' });
    // An act after: the grant finds the account by the identity's id, and says the new address.
    const named = { kind: 'name' as const, name: 'Ada', key: 'ab'.repeat(32), box: BOX };
    expect(await x.a.act({ grant: await granted(x, ada.account, 'act', ada.account.person, named), act: named })).toMatchObject({ vouched: { id: ada.account.person } });
    expect(x.mails.slice(-2).map((m) => [m.to, m.subject])).toEqual([
      ['ada@example.org', 'Your account on Field server has a new address'],
      ['ada@new.example.org', 'Your account on Field server'],
    ]);
  });

  it('signs only the act its page named, never lending the identity’s key (0702: the server as holder)', async () => {
    const x = accounts();
    const laptop = await made(x);
    const { account } = laptop;
    const phone = (await device()).said('Phone').signing;
    // An act is named as it is asked for, and shown on the page; an ask for an act names one.
    const secret = randomBytes(24).toString('base64url');
    const hash = createHash('sha256').update(secret).digest('hex');
    expect(() => x.a.ask({ for: 'act', device: 'Laptop', hash, person: account.person })).toThrow(AccountRefused);
    const removal = { kind: 'revoke' as const, key: phone, name: 'Phone', lost: true };
    const { id } = x.a.ask({ for: 'act', device: 'Laptop', hash, person: account.person, act: removal });
    expect(x.a.askShown(id)).toMatchObject({ for: 'act', act: removal });
    const { code } = await x.a.approve(id, account, ...firstPasskey(account));
    // Another act than the one approved: refused, and the grant spent on nothing.
    await expect(x.a.act({ grant: { ask: id, code, secret }, act: { ...removal, key: 'cd'.repeat(32) } })).rejects.toEqual(refusal(403));
    // The one approved: the removal, signed by the identity's key, which never leaves the server.
    const again = await granted(x, account, 'act', account.person, removal);
    const r = await x.a.act({ grant: again, act: removal });
    const personKey = resolveIdentity(account.events)!.current;
    expect(r.revoked).toMatchObject({ key: phone, by: personKey, lost: true });
    expect(verifyHex(personKey, revokeKeyMessage(phone), r.revoked!.proof)).toBe(true);
    expect(JSON.stringify(r)).not.toContain(account.key.slice(0, 64));
    // Used up.
    await expect(x.a.act({ grant: again, act: removal })).rejects.toEqual(refusal(401));
    // Adding a device: its vouch, and it kept among the account's.
    const adding = { kind: 'vouch' as const, key: phone, name: 'Phone', box: BOX };
    const v = await x.a.act({ grant: await granted(x, account, 'act', account.person, adding), act: adding });
    const { proof, n } = v.vouched as { proof: string; n: number };
    expect(verifyHex(personKey, statementMessage(phone, account.person, 'Ada', BOX, undefined, undefined, n), proof)).toBe(true);
    // Without a box key, from before statements (0702): no device of theirs since 0712, so not vouched for.
    const old = { kind: 'vouch' as const, key: 'ef'.repeat(32), name: 'Old phone' };
    await expect(x.a.act({ grant: await granted(x, account, 'act', account.person, old), act: old })).rejects.toEqual(refusal(400));
  });

  it('vouches for the key a device of the account’s has when it signs in again; one removed gets the key it asks with (1040)', async () => {
    const x = accounts();
    const laptop = await made(x);
    const { account } = laptop;
    const had = laptop.asked.key.publicKey.toString('hex');
    process.env.KURAA_PERSON = laptop.file;
    const again = await requestKey(laptop.file);
    const said = { signing: again.key.publicKey.toString('hex'), name: 'Laptop', box: again.box, ...(again.xwing ? { xwing: again.xwing } : {}), kept: keptSaid(again) };
    expect(said.kept).toMatchObject({ signing: had, id: account.person });
    const r = await x.a.signIn({ grant: await granted(x, account, 'sign-in'), device: said });
    expect(keyAnswered(r.vouched, again).key.publicKey.toString('hex')).toBe(had);
    expect(account.devices.map((d) => d.key)).toEqual([had]);
    // The key named without its word for this request (whoever asks does not show it holds it): the key asked with.
    const stranger = crypto.keyPair().publicKey.toString('hex');
    const unproved = await x.a.signIn({ grant: await granted(x, account, 'sign-in'), device: { ...said, signing: stranger } });
    expect(unproved.vouched).toBeTruthy();
    expect(account.devices.map((d) => d.key)).toEqual([had, stranger]);
    // Removed, it is vouched for by the key made for the request.
    const removal = { kind: 'revoke' as const, key: had, name: 'Laptop', lost: false };
    await x.a.act({ grant: await granted(x, account, 'act', account.person, removal), act: removal });
    const after = await x.a.signIn({ grant: await granted(x, account, 'sign-in'), device: said });
    expect(keyAnswered(after.vouched, again).pending).toBe(true);
    expect(account.devices.map((d) => d.key)).toEqual([stranger, said.signing]);
  });

  it('takes an identity from the device holding it (Move…), approved by its new address and passkey; the recovery key stays the person’s', async () => {
    const x = accounts();
    const holder = join(tmp(), 'person.json');
    process.env.KURAA_PERSON = holder;
    const mine = await createPerson('Ada', holder);
    const own = { publicKey: (await signingKey(signingFile(holder))).publicKey.toString('hex') };
    // The app asks; the page proves the new address and makes the passkey, which approves it.
    const secret = randomBytes(24).toString('base64url');
    const ask = x.a.ask({ for: 'move-in', device: 'Laptop', hash: createHash('sha256').update(secret).digest('hex') });
    const key = passkey();
    const { proof } = await prove(x, 'ada@example.org');
    const { code } = await x.a.approveMoveIn(ask.id, proof, ...withPrf(key));
    const start = await x.a.moveInStart({ grant: { ask: ask.id, code, secret } });
    expect(start.email).toBe('ada@example.org');
    const offer = await moveOffer(mine, start.key, [own.publicKey], holder);
    const { event } = await x.a.moveInFinish({ id: start.id, offer, name: 'Ada', device: { signing: own.publicKey, name: 'Laptop', box: BOX } });
    const after = await movedAway(event, start.key, holder);
    expect(after.secretKey).toBeNull();
    expect(after.publicKey.toString('hex')).toBe(start.key);
    const kept = JSON.parse(readFileSync(x.file, 'utf8')).accounts['ada@example.org'];
    expect(kept).toMatchObject({ person: mine.id, devices: [{ key: own.publicKey, name: 'Laptop' }], passkeys: [{ id: key.id }] });
    expect(x.mails.at(-1)!.subject).toBe('Your identity key is kept on Field server');
    // Another device signs in: vouched for by the key the identity moved to.
    const account = (await x.a.byCredential(key.id))!.account;
    const phone = await device();
    const r = await x.a.signIn({ grant: await granted(x, account, 'sign-in'), device: phone.said('Phone') });
    expect(r.vouched).toMatchObject({ id: mine.id, personKey: start.key });
    await keepVouched(r.vouched, phone.asked, phone.file);
    // Asked again, its answer lost (0702, M9): the same move given back, by the account kept, the move's id or none.
    expect(await x.a.moveInFinish({ id: start.id, offer, name: 'Ada', device: { signing: own.publicKey, name: 'Laptop', box: BOX } })).toEqual({ event });
    expect(await x.a.moveInFinish({ id: 'gone', offer, name: 'Ada', device: { signing: own.publicKey, name: 'Laptop', box: BOX } })).toEqual({ event });
    // Any other move of an identity kept here already makes no second account.
    await expect(x.a.moveInFinish({ id: start.id, offer: { ...offer, move: { ...offer.move, sig: '00'.repeat(64) } }, name: 'Ada', device: { signing: own.publicKey, name: 'Laptop', box: BOX } })).rejects.toEqual(refusal(409));
    // A move here is approved by its address alone, never an account's passkey.
    const another = x.a.ask({ for: 'move-in', device: 'Laptop', hash: 'ab'.repeat(32) });
    await expect(x.a.approve(another.id, account, ...firstPasskey(account))).rejects.toEqual(refusal(400));
  });

  it('gives an identity it made back to a device, no key leaving the server: moved to the device’s key, the recovery key its person’s; then the account is gone', async () => {
    const x = accounts();
    const laptop = await made(x);
    const back = keysToTakeBack();
    const signing = laptop.asked.key.publicKey.toString('hex');
    // The keys the device made, and those to keep, are the device's to say.
    await expect(x.a.moveOutStart({ grant: await granted(x, laptop.account, 'move-out', laptop.account.person) })).rejects.toEqual(refusal(400));
    const out = await x.a.moveOutStart({ grant: await granted(x, laptop.account, 'move-out', laptop.account.person), to: back.to.publicKey.toString('hex'), next: back.next.publicKey.toString('hex'), keep: [signing] });
    expect(JSON.stringify(out)).not.toContain(laptop.account.key);
    // A move to a key another device made is not this device's to take.
    await expect(takeFromServer({ events: out.events, move: out.move }, keysToTakeBack(), laptop.file)).rejects.toThrow(/key this device made/);
    const taken = await takeFromServer({ events: out.events, move: out.move }, back, laptop.file);
    expect(taken.events.map((e) => e.t)).toEqual(['mov']);
    expect(taken.recoveryMade).toBe(false);
    expect(taken.person.secretKey).not.toBeNull();
    const all = resolveIdentity([...laptop.account.events, ...taken.events])!;
    expect(all.current).toBe(back.to.publicKey.toString('hex'));
    expect(all.current).not.toBe(resolveIdentity(laptop.account.events)!.current);
    // Nothing moved from the key kept here: refused.
    await expect(x.a.moveOutFinish({ id: out.id, events: [] })).rejects.toEqual(refusal(400));
    await x.a.moveOutFinish({ id: out.id, events: taken.events });
    expect(await x.a.list()).toEqual([]);
    expect(x.mails.at(-1)!.subject).toBe('Your identity key left Field server');
    expect(await x.a.byCredential(laptop.key.id)).toBeNull();
  });

  it('deletes all it kept of an account as its identity moves off, and lets go of what it held open (0709)', async () => {
    const gone: string[] = [];
    const x = accounts({ recoveryKey: randomBytes(32), accountGone: async (person) => void gone.push(person) });
    const laptop = await made(x);
    const signing = laptop.asked.key.publicKey.toString('hex');
    const kept = (JSON.parse(readFileSync(x.file, 'utf8')) as { accounts: Record<string, Account> }).accounts['ada@example.org']!;
    // What it keeps: the identity's key in its vault, a passkey's wrap, the server's copy, and its devices' copies.
    expect(kept.key).toMatch(/^vault1:/);
    expect(Object.keys(kept.vault ?? {})).toHaveLength(1);
    expect(kept.serverCopy).toMatch(/^wrap1:/);
    // An act approved on the page, the identity's key opened and held for its grant, not yet used.
    const name = { kind: 'name' as const, name: 'Ada L', key: signing };
    const waiting = await granted(x, laptop.account, 'act', laptop.account.person, name);
    const back = keysToTakeBack();
    const out = await x.a.moveOutStart({ grant: await granted(x, laptop.account, 'move-out', laptop.account.person), to: back.to.publicKey.toString('hex'), next: back.next.publicKey.toString('hex'), keep: [signing] });
    const taken = await takeFromServer({ events: out.events, move: out.move }, back, laptop.file);
    await x.a.moveOutFinish({ id: out.id, events: taken.events });
    // Read from the disk: nothing of it left, whole.
    const after = readFileSync(x.file, 'utf8');
    expect(JSON.parse(after)).toEqual({ accounts: {} });
    for (const piece of [kept.key, kept.serverCopy!, ...Object.values(kept.vault ?? {}), ...kept.devices.flatMap((d) => (d.vault ? [d.vault] : [])), kept.person, kept.email]) {
      expect(after).not.toContain(piece);
    }
    // What it held open let go of: the approval's grant opens nothing now. And the server device it vouched for told.
    await expect(x.a.act({ grant: waiting, act: name })).rejects.toBeInstanceOf(AccountRefused);
    expect(gone).toEqual([laptop.account.person]);
  });

  it('answers a move asked again only once the account is written: a save that failed loses no identity key (the audit of 27 December)', async () => {
    const x = accounts();
    const holder = join(tmp(), 'person.json');
    process.env.KURAA_PERSON = holder;
    const mine = await createPerson('Ada', holder);
    const own = { publicKey: (await signingKey(signingFile(holder))).publicKey.toString('hex') };
    const secret = 'the app’s secret';
    const ask = x.a.ask({ for: 'move-in', device: 'Laptop', hash: createHash('sha256').update(secret).digest('hex') });
    const key = passkey();
    const { code } = await x.a.approveMoveIn(ask.id, (await prove(x, 'ada@example.org')).proof, ...withPrf(key));
    const start = await x.a.moveInStart({ grant: { ask: ask.id, code, secret } });
    const body = { id: start.id, offer: await moveOffer(mine, start.key, [own.publicKey], holder), name: 'Ada', device: { signing: own.publicKey, name: 'Laptop', box: BOX } };
    // The disk full, say, as the account is written: the device is not answered, and keeps its key.
    const save = vi.spyOn(x.a as unknown as { save(): Promise<void> }, 'save').mockRejectedValueOnce(new Error('ENOSPC: no space left on device'));
    await expect(x.a.moveInFinish(body)).rejects.toThrow('ENOSPC');
    // Asked again: answered, and the account on disk by then, so a restart has the key the device now lets go.
    const { event } = await x.a.moveInFinish(body);
    save.mockRestore();
    expect(JSON.parse(readFileSync(x.file, 'utf8')).accounts['ada@example.org']).toMatchObject({ person: mine.id });
    expect(await x.make().moveInFinish(body)).toEqual({ event });
  });

  it('gives an identity moved here back by a move alone, the person’s recovery key being theirs', async () => {
    const x = accounts();
    const holder = join(tmp(), 'person.json');
    process.env.KURAA_PERSON = holder;
    const mine = await createPerson('Ada', holder);
    const own = { publicKey: (await signingKey(signingFile(holder))).publicKey.toString('hex') };
    const secret = 'the app’s secret';
    const ask = x.a.ask({ for: 'move-in', device: 'Laptop', hash: createHash('sha256').update(secret).digest('hex') });
    const key = passkey();
    const { code } = await x.a.approveMoveIn(ask.id, (await prove(x, 'ada@example.org')).proof, ...withPrf(key));
    const start = await x.a.moveInStart({ grant: { ask: ask.id, code, secret } });
    const { event } = await x.a.moveInFinish({ id: start.id, offer: await moveOffer(mine, start.key, [own.publicKey], holder), name: 'Ada', device: { signing: own.publicKey, name: 'Laptop', box: BOX } });
    await movedAway(event, start.key, holder);
    const account = (await x.a.byCredential(key.id))!.account;
    const back = keysToTakeBack();
    const out = await x.a.moveOutStart({ grant: await granted(x, account, 'move-out', mine.id), to: back.to.publicKey.toString('hex'), next: back.next.publicKey.toString('hex'), keep: [own.publicKey] });
    const taken = await takeFromServer({ events: out.events, move: out.move }, back, holder);
    expect(taken.events.map((e) => e.t)).toEqual(['mov']);
    expect(taken.recoveryMade).toBe(false);
    await x.a.moveOutFinish({ id: out.id, events: taken.events });
    expect(await x.a.list()).toEqual([]);
    expect((await readPerson(holder))?.secretKey).not.toBeNull();
  });

  it('deletes an account only on a rotation that continues its log, never on a move by the key it lent (0702, H4)', async () => {
    const x = accounts();
    const laptop = await made(x);
    const { account } = laptop;
    // Whoever has the identity's key (lent once, before 0702; or taken) moves the identity to a key of their own.
    const thief = crypto.keyPair();
    const pair = (hex: string) => ({ secretKey: Buffer.from(hex, 'hex'), publicKey: Buffer.from(hex, 'hex').subarray(32) });
    const lent = (await x.a.unlock(account, ...firstPasskey(account))).secret.toString('hex');
    const taken = await move(account.events, edSigner(pair(lent)), edSigner(thief), []);
    // Not removed, answered as where none is kept (0702, low: which identities are kept here is not said).
    const none = { removed: false };
    expect(await x.a.remove({ email: account.email, events: [...account.events, taken] })).toEqual(none);
    expect(await x.a.remove({ person: account.person, events: [taken] })).toEqual(none);
    // Another identity's rotation, or none, is no reason either.
    expect(await x.a.remove({ email: account.email, events: [] })).toEqual(none);
    expect((await x.a.list()).map((a) => a.email)).toEqual([account.email]);
    // A rotation by the recovery key, its person's alone, given without the log it continues: the account goes.
    const rotation = rotate(account.events, laptop.recovery, crypto.keyPair(), []);
    expect(await x.a.remove({ email: account.email, events: [rotation] })).toEqual({ removed: true });
    expect(await x.a.list()).toEqual([]);
  });

  it('is reached by the app and its page at /auth/api/account/…, and refused to a page elsewhere', async () => {
    // The DHT key its people's apps ask it at (0698), as a server gives it (index.ts): told the app in `offered.at`.
    const x = accounts({ at: 'cd'.repeat(32) });
    const serverDevices = { onSessionsEnded: () => undefined, onDied: () => undefined, session: async () => null, sessionOf: async () => null };
    const site = new Web({ accounts: x.a, domain: 'localhost', origin: 'http://localhost', host: '127.0.0.1', port: 0, staticDir: '/nonexistent', serverDevices: serverDevices as never, server: {} as never, serverKey: SERVER, name: 'Field server' });
    const { port } = await site.start();
    try {
      const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
        fetch(`http://127.0.0.1:${port}/auth/api${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
      const info = await (await fetch(`http://127.0.0.1:${port}/auth/api/info`)).json() as { accounts: unknown };
      expect(info.accounts).toEqual({ domains: null, byInvitation: false, passkeys: true, recovers: false, at: expect.stringMatching(/^[0-9a-f]{64}$/) });
      expect((await post('/account/passcode', { email: 'ada@example.org' }, { origin: 'https://elsewhere.example' })).status).toBe(403);
      expect(x.mails).toHaveLength(0);
      const asked = await post('/account/passcode', { email: 'ada@example.org' });
      expect(asked.status).toBe(202);
      const { id } = await asked.json() as { id: string };
      const confirmed = await post('/account/confirm', { id, code: codeIn(x.mails[0]!) }, { origin: 'http://localhost' });
      expect(confirmed.status).toBe(200);
      expect(await confirmed.json()).toMatchObject({ proof: expect.any(String), account: false });
      // No account is made without a passkey; nor any by a password.
      expect((await post('/account/create', { email: 'ada@example.org', password: 'correct horse battery' })).status).toBe(404);
      const ask = await post('/account/ask', { for: 'sign-in', device: 'Laptop', hash: 'ab'.repeat(32) });
      expect(ask.status).toBe(201);
      const { id: askId } = await ask.json() as { id: string };
      expect(await (await post('/account/ask/show', { ask: askId })).json()).toMatchObject({ for: 'sign-in', device: 'Laptop' });
      expect((await post('/account/nothing', {})).status).toBe(404);
    } finally {
      await site.close();
    }
  });
});
