// This device's own keys in the system's key store (0576): its signing key, its box key and the settings keys, as the
// identity's key is (0454). In the store under an app, the files keeping the public half and the store's name; moved
// over from files as first read; never made anew where the store fails to answer; taken out with their files; files
// alone where there is no app, but read from the store where one is given (pnpm dev on a Mac, 0575).
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import sodium from 'sodium-universal';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { KeyStoreService } from '@kuraa-writer/platform-kit';
import { useKeyStore } from '../src/credentials.js';
import { createPerson, deleteKeys, identityAct, identityUnderApp, personHere, personInfo, recoverPerson, recoveryLine, signingFile, signingKey, vouchFor } from '../src/peers/person.js';
import { keepVouched, requestKey } from '../src/peers/holder.js';
import { boxFile, boxKeys, ensureSealKey, newSealKey, readSealKey, sealKeyFile, sealKeys } from '../src/sealing.js';
import { deviceKeyFile, deviceKeyPair, forgetDeviceKey, keptDeviceKey, KeyNotHere, KeyStoreUnavailable } from '../src/storedKeys.js';
import { keyJson } from '../src/base/keys.js';

/** A stand-in for the system's key store: names to secrets; one that fails to answer (locked) while `locked`. */
function fakeStore() {
  const kept = new Map<string, string>();
  const state = { locked: false, gets: 0 };
  const store: KeyStoreService = {
    get: async (name) => {
      state.gets++;
      if (state.locked) throw new Error('locked until first unlock');
      return kept.get(name) ?? null;
    },
    // The app's: what it gives once the person says it is them (0578), here at once.
    unlock: async (name) => {
      if (state.locked) throw new Error('locked until first unlock');
      return kept.get(name) ?? null;
    },
    set: async (name, secret) => void kept.set(name, secret),
    remove: async (name) => void kept.delete(name),
  };
  return { kept, state, store };
}

const onFile = (file: string) => JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
const hex = (b: Buffer) => b.toString('hex');

/**
 * Whether `secret` (hex, as the store or a file keeps it) is the secret half of `key` (Ed25519, or a box key): the host
 * holds no secret of a key the signer holds (0743, step 1c), so what was kept is checked against the key's public half.
 */
const secretOf = (key: { publicKey: Buffer }, secret: unknown): boolean => {
  if (typeof secret !== 'string') return false;
  const s = Buffer.from(secret, 'hex');
  if (s.length === 64) return crypto.keyPair(s.subarray(0, 32)).publicKey.equals(key.publicKey);
  const pub = Buffer.alloc(32);
  sodium.crypto_scalarmult_base(pub, s);
  return pub.equals(key.publicKey);
};

describe('this device’s own keys in the key store (0576)', () => {
  const before = process.env.KURAA_PERSON;
  let dir = '';
  let file = '';
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'kuraa-device-keys-'));
    file = join(dir, 'person.json');
    process.env.KURAA_PERSON = file;
  });
  afterEach(() => {
    identityUnderApp(false);
    useKeyStore(null);
    process.env.KURAA_PERSON = before;
    rmSync(dir, { recursive: true, force: true });
  });

  /** Under the device's app, with its key store. */
  const underApp = (prefix = '') => {
    const s = fakeStore();
    useKeyStore(s.store, () => undefined);
    personHere(file, prefix);
    identityUnderApp(true, false);
    return s;
  };

  it('keeps the secret halves in the store under the app, the files keeping the public halves and the names', async () => {
    const { kept } = underApp('people/ada/');
    const signing = await signingKey();
    expect(onFile(signingFile())).toEqual({ publicKey: hex(signing.publicKey), keyStore: `people/ada/signing/${hex(signing.publicKey)}`, format: 1 });
    expect(secretOf(signing, kept.get(`people/ada/signing/${hex(signing.publicKey)}`))).toBe(true);
    const box = await boxKeys();
    expect(onFile(boxFile())).toEqual({ publicKey: hex(box.publicKey), keyStore: `people/ada/box/${hex(box.publicKey)}`, format: 1 });
    expect(secretOf(box, kept.get(`people/ada/box/${hex(box.publicKey)}`))).toBe(true);
    const key = await ensureSealKey();
    const ring = onFile(sealKeyFile());
    expect(ring.keyStore).toBe('people/ada/settings-key');
    expect(JSON.parse(kept.get('people/ada/settings-key')!)).toEqual({ current: hex(key), before: [] });
    // A new settings key: the store's ring changed, the file saying which it is now; the key before kept, to open with.
    const next = await newSealKey();
    expect(onFile(sealKeyFile()).digest).not.toBe(ring.digest);
    expect((await sealKeys()).map(hex)).toEqual([hex(next), hex(key)]);
    for (const f of [signingFile(), boxFile(), sealKeyFile()]) {
      const text = readFileSync(f, 'utf8');
      for (const secret of [kept.get(`people/ada/signing/${hex(signing.publicKey)}`)!, kept.get(`people/ada/box/${hex(box.publicKey)}`)!, hex(key), hex(next)]) expect(text).not.toContain(secret);
    }
    // Read again, the same keys.
    expect(hex((await signingKey()).publicKey)).toBe(hex(signing.publicKey));
    expect(hex((await boxKeys()).publicKey)).toBe(hex(box.publicKey));
    expect(hex((await readSealKey())!)).toBe(hex(next));
  });

  it('moves keys kept in files from before into the store as they are first read', async () => {
    const signing = await signingKey();
    const box = await boxKeys();
    const old = 'cd'.repeat(32);
    writeFileSync(sealKeyFile(), `${JSON.stringify({ current: old, before: [], format: 1 })}\n`);
    expect(secretOf(signing, onFile(signingFile()).secretKey)).toBe(true);
    const { kept } = underApp();
    expect(hex((await signingKey()).publicKey)).toBe(hex(signing.publicKey));
    expect(hex((await boxKeys()).publicKey)).toBe(hex(box.publicKey));
    expect(hex((await readSealKey())!)).toBe(old);
    expect(onFile(signingFile())).toEqual({ publicKey: hex(signing.publicKey), keyStore: `signing/${hex(signing.publicKey)}`, format: 1 });
    expect(onFile(boxFile())).not.toHaveProperty('secretKey');
    expect(onFile(sealKeyFile())).not.toHaveProperty('current');
    expect(secretOf(signing, kept.get(`signing/${hex(signing.publicKey)}`))).toBe(true);
    expect(secretOf(box, kept.get(`box/${hex(box.publicKey)}`))).toBe(true);
    expect(JSON.parse(kept.get('settings-key')!)).toEqual({ current: old, before: [] });
  });

  it('keeps them in files where the store refuses them', async () => {
    const s = underApp();
    s.store.set = async () => {
      throw new Error('refused');
    };
    const signing = await signingKey();
    expect(secretOf(signing, onFile(signingFile()).secretKey)).toBe(true);
    const key = await ensureSealKey();
    expect(onFile(sealKeyFile()).current).toBe(hex(key));
  });

  it('never makes a new key where the store fails to answer: asked again, the same keys', async () => {
    // As the app left them in another run: the files naming what the store keeps (none of it read by this process yet).
    const signing = crypto.keyPair();
    const boxNow = { publicKey: Buffer.alloc(32), secretKey: Buffer.alloc(32) };
    sodium.crypto_box_keypair(boxNow.publicKey, boxNow.secretKey);
    const s = underApp();
    writeFileSync(signingFile(), JSON.stringify({ publicKey: hex(signing.publicKey), keyStore: `signing/${hex(signing.publicKey)}` }));
    s.kept.set(`signing/${hex(signing.publicKey)}`, hex(signing.secretKey));
    writeFileSync(boxFile(), JSON.stringify({ publicKey: hex(boxNow.publicKey), keyStore: `box/${hex(boxNow.publicKey)}` }));
    s.kept.set(`box/${hex(boxNow.publicKey)}`, hex(boxNow.secretKey));
    const ring = JSON.stringify({ current: 'ef'.repeat(32), before: ['01'.repeat(32)] });
    writeFileSync(sealKeyFile(), JSON.stringify({ keyStore: 'settings-key', digest: 'whatever' }));
    s.kept.set('settings-key', ring);
    const files = () => [signingFile(), boxFile(), sealKeyFile()].map((f) => readFileSync(f, 'utf8'));
    const was = files();

    s.state.locked = true;
    await expect(signingKey()).rejects.toThrow(KeyStoreUnavailable);
    await expect(boxKeys()).rejects.toThrow(KeyStoreUnavailable);
    await expect(readSealKey()).rejects.toThrow(KeyStoreUnavailable);
    await expect(ensureSealKey()).rejects.toThrow(KeyStoreUnavailable);
    await expect(newSealKey()).rejects.toThrow(KeyStoreUnavailable);
    expect(files()).toEqual(was);
    expect(s.kept.get('settings-key')).toBe(ring);

    s.state.locked = false;
    expect(hex((await signingKey()).publicKey)).toBe(hex(signing.publicKey));
    expect(hex((await boxKeys()).publicKey)).toBe(hex(boxNow.publicKey));
    expect((await sealKeys()).map(hex)).toEqual(['ef'.repeat(32), '01'.repeat(32)]);
    // Read once, held: the store is not asked again for a key it gave.
    const gets = s.state.gets;
    await signingKey();
    await boxKeys();
    expect(s.state.gets).toBe(gets);
  });

  it('puts a key file aside for a new key where the store answers that it has not its key (a file from another device)', async () => {
    const s = underApp();
    const gone = crypto.keyPair();
    writeFileSync(signingFile(), JSON.stringify({ publicKey: hex(gone.publicKey), keyStore: `signing/${hex(gone.publicKey)}` }));
    const made = await signingKey();
    expect(hex(made.publicKey)).not.toBe(hex(gone.publicKey));
    expect(secretOf(made, s.kept.get(`signing/${hex(made.publicKey)}`))).toBe(true);
    expect(readdirSync(dir).filter((n) => n.startsWith('signing.json.replaced-'))).toHaveLength(1);
  });

  it('is refused where a host with no store finds them in one, never made anew', async () => {
    // As the app left it; then the command line's host on the same folder: no app, no store.
    const signing = crypto.keyPair();
    const text = JSON.stringify({ publicKey: hex(signing.publicKey), keyStore: `signing/${hex(signing.publicKey)}` });
    writeFileSync(signingFile(), text);
    await expect(signingKey()).rejects.toThrow(KeyStoreUnavailable);
    expect(readFileSync(signingFile(), 'utf8')).toBe(text);
    expect(readdirSync(dir)).toEqual(['signing.json']);
  });

  it('under pnpm dev (a store given, no app): new keys in files, keys the app moved read from the store and kept there', async () => {
    const app = underApp();
    const signing = await signingKey();
    const key = await ensureSealKey();
    // pnpm dev's host: the same Keychain (0575), but no app.
    identityUnderApp(false);
    expect(hex((await signingKey()).publicKey)).toBe(hex(signing.publicKey));
    const next = await newSealKey();
    expect(onFile(sealKeyFile())).not.toHaveProperty('current');
    expect(JSON.parse(app.kept.get('settings-key')!)).toEqual({ current: hex(next), before: [hex(key)] });
    // A box key made here stays in its file.
    const box = await boxKeys();
    expect(secretOf(box, onFile(boxFile()).secretKey)).toBe(true);
  });

  it('takes the store’s items out with their files: signing out, signing in again, a recovery, a device vouched for', async () => {
    const s = underApp();
    await createPerson('Ada');
    const first = await signingKey();
    await boxKeys();
    await ensureSealKey();
    expect([...s.kept.keys()].filter((n) => !n.startsWith('identity/') && !n.startsWith('recovery/')).sort()).toEqual(['box/' + hex((await boxKeys()).publicKey), 'settings-key', `signing/${hex(first.publicKey)}`].sort());

    // Signed in again (its key revoked elsewhere): a new signing key, the old one's item gone.
    // An act you start (0578), as recovering is (0753: signing in again is a recovery, by the recovery key).
    await identityAct('recover your identity', async () => recoverPerson((await recoveryLine())!, []));
    const second = await signingKey();
    expect(hex(second.publicKey)).not.toBe(hex(first.publicKey));
    expect(s.kept.has(`signing/${hex(first.publicKey)}`)).toBe(false);
    expect(secretOf(second, s.kept.get(`signing/${hex(second.publicKey)}`))).toBe(true);

    // Recovered here: this device's signing key made anew, the old one's item gone.
    await recoverPerson((await recoveryLine())!, []);
    const third = await signingKey();
    expect(hex(third.publicKey)).not.toBe(hex(second.publicKey));
    expect(s.kept.has(`signing/${hex(second.publicKey)}`)).toBe(false);
    expect(s.kept.has(`signing/${hex(third.publicKey)}`)).toBe(true);

    // Signed out with the keys: every item of theirs gone with the files.
    await deleteKeys();
    expect(s.kept.size).toBe(0);
    for (const f of ['signing.json', 'box.json', 'settings-key.json']) expect(existsSync(join(dir, f))).toBe(false);
  });

  it('a device vouched for in another identity’s place: the key it asked with kept in the store, the one before let go of', async () => {
    const s = underApp();
    await createPerson('Bo');
    const had = await signingKey();
    const asked = await requestKey();
    expect(asked.pending).toBe(true);
    // The holder elsewhere: another identity, kept in a folder of its own.
    const holder = await createPerson('Ada', join(mkdtempSync(join(tmpdir(), 'kuraa-holder-')), 'person.json'));
    await keepVouched(vouchFor(holder, hex(asked.key.publicKey)), asked);
    expect(onFile(signingFile())).toEqual({ publicKey: hex(asked.key.publicKey), keyStore: `signing/${hex(asked.key.publicKey)}`, format: 1 });
    expect(secretOf(asked.key, s.kept.get(`signing/${hex(asked.key.publicKey)}`))).toBe(true);
    expect(s.kept.has(`signing/${hex(had.publicKey)}`)).toBe(false);
  });

  it('never lets go of another person’s items on a device several people use', async () => {
    const s = underApp();
    const graceFile = join(dir, 'people', 'grace', 'person.json');
    personHere(graceFile, 'people/grace/');
    const ada = await signingKey();
    const grace = await signingKey(signingFile(graceFile));
    await ensureSealKey();
    await ensureSealKey(graceFile);
    expect(s.kept.has(`signing/${hex(ada.publicKey)}`)).toBe(true);
    expect(s.kept.has(`people/grace/signing/${hex(grace.publicKey)}`)).toBe(true);
    expect(s.kept.has('people/grace/settings-key')).toBe(true);
    await deleteKeys(graceFile);
    expect([...s.kept.keys()].sort()).toEqual(['settings-key', `signing/${hex(ada.publicKey)}`].sort());
    expect(readFileSync(signingFile(), 'utf8')).not.toContain(s.kept.get(`signing/${hex(ada.publicKey)}`)!);
  });

  // A workspace's device key (0696 step 2): in its repository, named after the person whose device it is.
  const stateDirOf = (name: string) => {
    const git = join(dir, name, '.git');
    mkdirSync(git, { recursive: true });
    return join(git, 'kuraa');
  };

  it('keeps a workspace’s device key in its person’s store, the repository keeping the public half and the name', async () => {
    const { kept } = underApp('people/ada/');
    const state = stateDirOf('novel');
    const key = await deviceKeyPair(state, file);
    const name = `people/ada/device/${hex(key.publicKey)}`;
    expect(onFile(deviceKeyFile(state))).toEqual({ publicKey: hex(key.publicKey), keyStore: name, format: 1 });
    expect(kept.get(name)).toBe(hex(key.secretKey));
    expect(readFileSync(deviceKeyFile(state), 'utf8')).not.toContain(hex(key.secretKey));
    expect(hex((await deviceKeyPair(state, file)).secretKey)).toBe(hex(key.secretKey));
    expect(await keptDeviceKey(state)).toEqual({ publicKey: hex(key.publicKey), here: true });
  });

  it('moves a device key kept in its file from before into the store as it is first read, the same key', async () => {
    const { kept } = underApp();
    const state = stateDirOf('older');
    mkdirSync(join(state, 'device'), { recursive: true });
    const before = crypto.keyPair();
    writeFileSync(deviceKeyFile(state), keyJson(before));
    const key = await deviceKeyPair(state, file);
    expect(hex(key.publicKey)).toBe(hex(before.publicKey));
    expect(onFile(deviceKeyFile(state)).keyStore).toBe(`device/${hex(before.publicKey)}`);
    expect(kept.get(`device/${hex(before.publicKey)}`)).toBe(hex(before.secretKey));
  });

  it('never makes a device key anew where its file names one another computer’s store has: a copy, refused and told apart', async () => {
    underApp();
    const state = stateDirOf('copied');
    mkdirSync(join(state, 'device'), { recursive: true });
    const theirs = crypto.keyPair();
    const body = JSON.stringify({ publicKey: hex(theirs.publicKey), keyStore: `device/${hex(theirs.publicKey)}`, format: 1 });
    writeFileSync(deviceKeyFile(state), body);
    await expect(deviceKeyPair(state, file)).rejects.toBeInstanceOf(KeyNotHere);
    expect(readFileSync(deviceKeyFile(state), 'utf8')).toBe(body);
    expect(await keptDeviceKey(state)).toEqual({ publicKey: hex(theirs.publicKey), here: false });
  });

  it('waits where the store fails to answer, never taking the key as another computer’s or making one', async () => {
    const s = underApp();
    const state = stateDirOf('locked');
    const key = await deviceKeyPair(state, file);
    const body = readFileSync(deviceKeyFile(state), 'utf8');
    useKeyStore(s.store, () => undefined);
    s.state.locked = true;
    // Another process: nothing held in memory (a fresh name read goes to the store).
    await forgetDeviceKey(state).catch(() => undefined);
    s.kept.set(`device/${hex(key.publicKey)}`, hex(key.secretKey));
    await expect(keptDeviceKey(state)).rejects.toBeInstanceOf(KeyStoreUnavailable);
    await expect(deviceKeyPair(state, file)).rejects.toBeInstanceOf(KeyStoreUnavailable);
    expect(readFileSync(deviceKeyFile(state), 'utf8')).toBe(body);
    s.state.locked = false;
    expect(hex((await deviceKeyPair(state, file)).publicKey)).toBe(hex(key.publicKey));
  });

  it('takes a device key out of the store as its person signs out with their keys deleted, its file left naming it', async () => {
    const { kept } = underApp();
    const state = stateDirOf('signed-out');
    const key = await deviceKeyPair(state, file);
    await forgetDeviceKey(state);
    expect(kept.has(`device/${hex(key.publicKey)}`)).toBe(false);
    expect(onFile(deviceKeyFile(state)).publicKey).toBe(hex(key.publicKey));
    await expect(deviceKeyPair(state, file)).rejects.toBeInstanceOf(KeyNotHere);
  });

  it('keeps a device key in its file where there is no app, or no person to name it after', async () => {
    const state = stateDirOf('server');
    const key = await deviceKeyPair(state, file);
    expect(onFile(deviceKeyFile(state)).secretKey).toBe(hex(key.secretKey));
    const { kept } = underApp();
    const other = stateDirOf('nobody');
    const theirs = await deviceKeyPair(other, null);
    expect(onFile(deviceKeyFile(other)).secretKey).toBe(hex(theirs.secretKey));
    expect(kept.size).toBe(0);
  });

  it('says a device under the app with no key store keeps its keys in files, and one with a store does not', async () => {
    underApp();
    expect((await personInfo([], { keys: [], cut: [] }, file)).keysInFiles).toBeUndefined();
    useKeyStore(null);
    personHere(file, '');
    expect((await personInfo([], { keys: [], cut: [] }, file)).keysInFiles).toBe(true);
    identityUnderApp(false);
    expect((await personInfo([], { keys: [], cut: [] }, file)).keysInFiles).toBeUndefined();
  });
});
