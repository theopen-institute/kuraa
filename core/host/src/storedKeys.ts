// A device's own secret keys in the system's key store (decision 0576; 0454: "Where there is a key store, they go in
// it"): this device's signing key (`signing.json`), its box key (`box.json`) and the settings keys (`settings-key.json`),
// as the identity's key is (person.ts). Each file keeps what it says but the secret, and the secret's name in the store
// (`keyStore`); a secret found in its file is moved over as it is first read. Where the store refuses it, the file keeps
// it, as before. Where there is no app (a server, the command line's host, development under KURAA_PERSON), files alone;
// but a secret the app has moved is read from the store wherever the host is given one (`pnpm dev` on a Mac, 0575).
//
// Names under the service `Kuraa`, after the person's folder on a device several people use (`people/<folder>/`), then
// what the key is: `signing/<public key>`, `box/<public key>`, `settings-key`; and each workspace's device key
// (`device/<public key>`, 0696 step 2), kept in the workspace's repository but named after the person whose device it is. A key pair's name is only ever that key's,
// so a name read once is held in memory (these keys are used often: the signing key signs every change) and a name let
// go of is never another key's.
//
// A store that fails to answer (a phone's, locked until it is first unlocked; a prompt declined) is never taken to have
// no key: that would make a new signing or box key in place of the device's own. It is said, and asked again next time.
import { hashing } from './base/crypto.js';
import { mkdir, readFile, rename, rm } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';
import crypto from 'hypercore-crypto';
import type { KeyStoreService } from '@kuraa-writer/platform-kit';
import { keyStoreHoldsXwing, systemKeyStore } from './credentials.js';
import { createOnly, damagedKey, keyFromSecret, keyJson, writePrivate, type SecretPair } from './base/keys.js';
import { KEY_FORMAT, NewerData, writtenByNewer } from './base/newerData.js';
import { IdentityNotConfirmed } from './base/errors.js';
import { personStore } from './base/personStore.js';
import { hold, signer, type HeldKey, type KeyKind, type SignerBackend } from './signer.js';
import { inState, makeStateFolders } from './base/stateFolder.js';
import { isThereAsync } from './base/files.js';

/** The name in the key store of a key kept in `file` (beside its person's): `<prefix><kind>/<id>`, or `<prefix><kind>`. */
export const storeName = (file: string, kind: string, id?: string): string => `${personStore().keyStorePlace(file)?.prefix ?? ''}${kind}${id ? `/${storeId(id)}` : ''}`;

/** A public key as a store names it: an X-Wing one (0755) by its first 64 hex digits, as the whole is longer than some stores take. */
const storeId = (pub: string): string => pub.slice(0, 64);

/** A public half as a key file says it: 64 hex digits, or an X-Wing key's 2,432 (0755). */
const PUBLIC_TEXT = /^(?:[0-9a-f]{64}|[0-9a-f]{2432})$/;

/** A short digest of what is kept, to tell one version of it from another without saying it. */
export const digestOf = (text: string): string => hashing('sha256').update(text).digest('hex').slice(0, 16);

/** Secrets read from the store or kept in it by this process, by name. */
const held = new Map<string, string>();

/** Keys the app's signer was given from the store by this process (heldPair), by name: not asked of the store again. */
const inSigner = new Set<string>();

/** Secrets held in memory whose names begin with `prefix` let go of (0709: a server device stopped, its folder's store given back). */
export function forgetHeld(prefix: string): void {
  for (const name of [...inSigner]) {
    if (!name.startsWith(prefix)) continue;
    inSigner.delete(name);
    const key = /(?:^|\/)(signing|box)\/([0-9a-f]{64})$/.exec(name);
    if (key) signer().forget(key[1] === 'signing' ? 'sign' : 'box', key[2]!);
  }
  for (const name of [...held.keys()]) {
    if (!name.startsWith(prefix)) continue;
    held.delete(name);
    // The signer lets go of it too (0743): a signing or box key is named after its public half.
    const key = /(?:^|\/)(signing|box)\/([0-9a-f]{64})$/.exec(name);
    if (key) signer().forget(key[1] === 'signing' ? 'sign' : 'box', key[2]!);
  }
}
/** Said where a file names a secret in the key store and the store cannot give it now: asked again next time. */
export class KeyStoreUnavailable extends Error {}

/**
 * The secret kept in the store as `name`, for `file`; null where the store answers that it has none. Thrown
 * (KeyStoreUnavailable) where this host is given no store, or it fails: never taken as none. `digest`: the version the
 * file names (digestOf), where the secret under one name changes; one held in memory of another is read again.
 */
export async function secretInStore(name: string, file: string, o: { digest?: string; confirm?: string } = {}): Promise<string | null> {
  const had = o.confirm ? undefined : held.get(name);
  if (had !== undefined && (!o.digest || digestOf(had) === o.digest)) return had;
  const ks = systemKeyStore(file);
  if (!ks) throw new KeyStoreUnavailable(`${basename(file)} keeps its key in the system's key store (${name}), which this host is not given: the Kuraa app (or pnpm dev on a Mac) reads it`);
  // A key given only once the person says it is them (0578: the recovery key, `confirm`, what the system's dialog says it
  // is for): by the app's unlock alone, each time, never held. A store with no unlock (pnpm dev's) does not give it.
  if (o.confirm && !ks.store.unlock) throw new KeyStoreUnavailable(`${name} is given only by the Kuraa app, once you confirm it is you`);
  let secret: string | null;
  try {
    secret = o.confirm ? await ks.store.unlock!(name, o.confirm) : await ks.store.get(name);
  } catch (e) {
    if ((e as { presenceDeclined?: unknown }).presenceDeclined === true) throw new IdentityNotConfirmed();
    ks.log(`the key store did not give ${name}, asked again later: ${(e as Error).message}`);
    throw new KeyStoreUnavailable(`The system's key store did not give ${name} now: ${(e as Error).message}`, { cause: e });
  }
  if (typeof secret === 'string' && !o.confirm) held.set(name, secret);
  return typeof secret === 'string' ? secret : null;
}

/** Kept in the store as `name`, for `file`: false where there is no store, or it refuses (said), for the file to keep it. */
export async function keepInStore(name: string, secret: string, file: string): Promise<boolean> {
  const ks = systemKeyStore(file);
  if (!ks) return false;
  try {
    await ks.store.set(name, secret);
  } catch (e) {
    ks.log(`the key store did not take ${name}, kept in its file: ${(e as Error).message}`);
    return false;
  }
  held.set(name, secret);
  return true;
}

/** Taken out of the store and memory; where the store fails, said. */
export async function outOfStore(name: string, file: string): Promise<void> {
  held.delete(name);
  inSigner.delete(name);
  const ks = systemKeyStore(file);
  await ks?.store.remove(name).catch((e: Error) => ks.log(`the key store did not let go of ${name}: ${e.message}`));
}

/** Whether the secret of a key file goes in the store: the device's own under its app, or where its file names one already. */
export const goesInStore = (file: string, named: boolean): boolean => personStore().deviceKeysInStore(dirname(file)) || (named && !!systemKeyStore(file));

/**
 * Said where a key file names its secret in the key store and the store answers that it has none, for a key that is
 * never made anew in its place (a workspace's device key, 0696): the file is another computer's (a copy of its folder),
 * or the item was taken out (its person signed out with their keys deleted).
 */
export class KeyNotHere extends Error {
  constructor(readonly file: string, readonly item: string) {
    super(`${file} names a key this computer's key store does not have (${item}): it is another computer's, or was deleted here`);
  }
}

/** What a key file says, where it is one: null where there is none. Thrown where it cannot be read. */
async function keyFileAt(file: string): Promise<Record<string, unknown> | null> {
  let text: string;
  try {
    text = await readFile(file, 'utf8');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw new Error(`Could not read the key in ${file}: ${(e as Error).message}`, { cause: e });
  }
  try {
    const v = JSON.parse(text) as unknown;
    return v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** A key file whose secret the store has not (another device's file, restored from a backup): kept aside (a signing or box key made anew). */
async function lost(file: string, name: string): Promise<void> {
  systemKeyStore(file)?.log(`${basename(file)}: the key store has no ${name} (a file from another device, or the item was deleted): kept aside`);
  await rename(file, `${file}.replaced-${Date.now()}`).catch(() => undefined);
}

/**
 * A key pair kept in `file`, of `kind` (`signing`, `box`): its public half and its secret's name in the store, or both
 * halves where the store is not used. `pair`: the key pair from its secret half (hex), null where it is not one.
 */
export interface StoredPair {
  kind: string;
  pair: (secret: unknown) => SecretPair | null;
  /** What becomes of a file whose key is damaged: refused (a signing key), or a new key made (a box key). */
  damaged: 'refuse' | 'replace';
  /** Given from the store only once the person says it is them, the system's dialog saying it is to (0578): the recovery key. */
  confirm?: string;
  /**
   * The person's file whose store, and name in it, the key goes by, where it is kept outside their folder (a workspace's
   * device key, in its repository: 0696). Default: the key's own file.
   */
  place?: string;
  /** A file naming a secret the store has not: kept aside and a key made anew (default), or refused (KeyNotHere). */
  lost?: 'aside' | 'refuse';
  /** Its folder made only where there is one (createOnly's `parents: false`: a workspace's, never made again once gone, 0151). */
  parents?: false;
}

/**
 * The pair kept in `file`, moved to the store where it goes there; null where there is none (or it is to be made anew).
 * Thrown (KeyStoreUnavailable) where its file names the store and the store cannot give it now.
 */
export async function readPair(file: string, k: StoredPair, o: { stays?: boolean } = {}): Promise<SecretPair | null> {
  const v = await keyFileAt(file);
  if (!v) return null;
  const damaged = (): null => {
    if (k.damaged === 'replace') return null;
    throw damagedKey(file);
  };
  // A form this code does not know is a newer Kuraa's (0644): said so, and never written over, even a box key.
  const usable = typeof v.keyStore === 'string' || typeof v.secretKey === 'string';
  if (writtenByNewer(v, { fields: ['publicKey', 'secretKey', 'keyStore'], usable })) throw new NewerData(file);
  if (typeof v.keyStore === 'string') {
    const secret = await secretInStore(v.keyStore, file, k.confirm ? { confirm: k.confirm } : {});
    if (secret === null) {
      if (k.lost === 'refuse') throw new KeyNotHere(file, v.keyStore);
      await lost(file, v.keyStore);
      return null;
    }
    const pair = k.pair(secret);
    return pair && pair.publicKey.toString('hex') === v.publicKey ? pair : damaged();
  }
  const pair = k.pair(v.secretKey);
  if (!pair || (v.publicKey !== undefined && v.publicKey !== pair.publicKey.toString('hex'))) return damaged();
  // Kept in its file from before the store was there: moved over, the file keeping the public half and the name. Not
  // where the app's signer holds such keys (`stays`, 0971): its store takes none from the host, so the key stays in its
  // file, and is not offered, written again and refused at each read.
  if (!o.stays && goesInStore(k.place ?? file, false)) await writePair(file, pair, k).catch((e: Error) => systemKeyStore(file)?.log(`${basename(file)} stays in its file: ${e.message}`));
  return pair;
}

/** The body of a key file for `pair`: its secret kept in the store first where it goes there and the store takes it. */
async function pairBody(file: string, pair: SecretPair, k: StoredPair, named: boolean): Promise<{ body: string; stored: string | null }> {
  const pub = pair.publicKey.toString('hex');
  const name = storeName(k.place ?? file, k.kind, pub);
  if (goesInStore(k.place ?? file, named) && (await keepInStore(name, pair.secretKey.toString('hex'), file))) {
    return { body: JSON.stringify({ publicKey: pub, keyStore: name, format: KEY_FORMAT }), stored: name };
  }
  return { body: keyJson(pair), stored: null };
}

/**
 * `pair` kept in `file` in place of what it kept (written whole: writePrivate), its secret in the store where it goes
 * there; the secret of the key it replaces taken out of the store, where it was another's name.
 */
export async function writePair(file: string, pair: SecretPair, k: StoredPair): Promise<void> {
  const before = await keyFileAt(file).catch(() => null);
  const was = typeof before?.keyStore === 'string' ? before.keyStore : null;
  const { body, stored } = await pairBody(file, pair, k, !!was);
  await writePrivate(file, body);
  if (was && was !== stored) await outOfStore(was, file);
}

/**
 * `pair` kept in `file` only where there is no such file yet (createOnly), its secret in the store where it goes there:
 * false, and the store's copy taken out again, where there was one.
 */
export async function createPairOnly(file: string, pair: SecretPair, k: StoredPair): Promise<boolean> {
  const { body, stored } = await pairBody(file, pair, k, false);
  if (await createOnly(file, body, k.parents === false ? { parents: false } : {})) return true;
  if (stored) await outOfStore(stored, file);
  return false;
}

/** Pairs being read or made, by file: whoever asks meanwhile gets the same one. */
const reading = new Map<string, Promise<SecretPair>>();

/**
 * The key pair kept in `file`, made the first time it is asked for, and only where there is none (createOnly), so two
 * hosts starting at once agree on one. Read from the file each time (it may be another by then: signed in again), its
 * secret from memory once the store has given it.
 */
export function storedPair(file: string, k: StoredPair, make: () => SecretPair, o: { stays?: boolean } = {}): Promise<SecretPair> {
  const path = resolve(file);
  let p = reading.get(path);
  if (!p) {
    p = (async () => {
      const now = await readPair(path, k, o);
      if (now) return now;
      const made = make();
      // A damaged box key: written over (what was sealed to it is sealed again to the new one by another computer).
      if (k.damaged === 'replace') {
        await writePair(path, made, k);
        return made;
      }
      if (await createPairOnly(path, made, k)) return made;
      // Another host made it first: theirs.
      const theirs = await readPair(path, k);
      if (!theirs) throw new Error(`The key in ${path} could not be read as it was made`);
      return theirs;
    })();
    reading.set(path, p);
    void p.catch(() => undefined).finally(() => reading.delete(path));
  }
  return p;
}

/**
 * A key file taken out, and its secret from the key store where it names one (an identity's, 0454; a device key's,
 * 0576). Where this host is given no store, the item stays.
 */
export async function forgetKeyFile(file: string): Promise<void> {
  const v = await keyFileAt(file).catch(() => null);
  await rm(file, { force: true });
  if (typeof v?.keyStore === 'string') await outOfStore(v.keyStore, file);
}

/**
 * The app's key store where it reads keys into the app's signer (0743, step 2: `hold`, `make`), and the app's is the
 * signer this host asks; null where the host reads them itself.
 */
function heldBy(file: string, kind: KeyKind): { store: Required<Pick<KeyStoreService, 'hold' | 'make'>> & KeyStoreService; log: (m: string) => void } | null {
  if (signer().kind === 'in-host') return null;
  // An X-Wing key where the store holds none (0755: before platform.keyStore 1.3, the iPhone's): kept as before 0743.
  if (kind === 'xwing' && !keyStoreHoldsXwing()) return null;
  const ks = systemKeyStore(file);
  return ks?.store.hold && ks.store.make ? (ks as { store: Required<Pick<KeyStoreService, 'hold' | 'make'>> & KeyStoreService; log: (m: string) => void }) : null;
}

/** Keys being read into the signer or made there, by file: whoever asks meanwhile gets the same one. */
const holding = new Map<string, Promise<HeldKey>>();

/**
 * A key pair of `kind` kept in `file`, as storedPair keeps it, held by the signer, the host keeping its public half: read
 * into the app's signer from the key store, or made there, where the app's is the signer (its secret never in the
 * host); else read or made here and given to the signer.
 */
export function heldPair(file: string, k: StoredPair, kind: KeyKind, make: () => SecretPair): Promise<HeldKey> {
  const ks = heldBy(k.place ?? file, kind);
  // The signer as a program of its own (step 3): reads and makes the keys kept in files, where they go in no store.
  const s = signer();
  const files = !ks && s.holdFile && s.makeFile && !goesInStore(k.place ?? file, false) ? s : null;
  if (!ks && !files) return storedPair(file, k, make).then((pair) => hold(kind, pair));
  const path = resolve(file);
  let p = holding.get(path);
  if (!p) {
    p = ks ? heldIn(ks, path, k, kind, make) : heldInFile(files!, path, k, kind, make);
    holding.set(path, p);
    void p.catch(() => undefined).finally(() => holding.delete(path));
  }
  return p;
}

async function heldIn(ks: NonNullable<ReturnType<typeof heldBy>>, path: string, k: StoredPair, kind: KeyKind, make: () => SecretPair, again = true): Promise<HeldKey> {
  const v = await keyFileAt(path);
  const before = typeof v?.keyStore === 'string' ? v.keyStore : null;
  if (v) {
    const usable = typeof v.keyStore === 'string' || typeof v.secretKey === 'string';
    if (writtenByNewer(v, { fields: ['publicKey', 'secretKey', 'keyStore'], usable })) throw new NewerData(path);
    // A secret in its file, from before the store: read here (it was in a file the host reads) and given. It stays in
    // its file: the app's store takes its signer's keys from no host (0971).
    if (before === null) return hold(kind, await storedPair(path, k, make, { stays: true }));
    const pub = typeof v.publicKey === 'string' && PUBLIC_TEXT.test(v.publicKey) ? v.publicKey : null;
    // Given to the signer by this process already: held there still.
    if (pub && inSigner.has(before)) return { publicKey: Buffer.from(pub, 'hex') };
    let held: boolean | null = false;
    if (pub) {
      try {
        held = await ks.store.hold(before, kind, pub);
      } catch (e) {
        ks.log(`the key store did not give ${before} to the signer, asked again later: ${(e as Error).message}`);
        throw new KeyStoreUnavailable(`The system's key store did not give ${before} now: ${(e as Error).message}`, { cause: e });
      }
    }
    if (held === true) {
      inSigner.add(before);
      return { publicKey: Buffer.from(pub!, 'hex') };
    }
    if (held === null) {
      if (k.lost === 'refuse') throw new KeyNotHere(path, before);
      await lost(path, before);
    } else if (k.damaged === 'refuse') {
      throw damagedKey(path);
    }
  }
  // None (or one to be made anew): made by the app's signer, kept in the store by its name, its file naming it.
  const prefix = `${storeName(k.place ?? path, k.kind)}/`;
  const pub = await ks.store.make(prefix, kind);
  const name = `${prefix}${storeId(pub)}`;
  const body = JSON.stringify({ publicKey: pub, keyStore: name, format: KEY_FORMAT });
  if (k.damaged === 'replace' && v) {
    await writePrivate(path, body);
    if (before && before !== name) await outOfStore(before, path);
    inSigner.add(name);
    return { publicKey: Buffer.from(pub, 'hex') };
  }
  if (await createOnly(path, body, k.parents === false ? { parents: false } : {})) {
    inSigner.add(name);
    return { publicKey: Buffer.from(pub, 'hex') };
  }
  // Another host made it first: theirs, and the one made here let go of.
  await outOfStore(name, path);
  signer().forget(kind, pub);
  if (!again) throw new Error(`The key in ${path} could not be read as it was made`);
  return heldIn(ks, path, k, kind, make, false);
}

/**
 * A key pair kept in `file` read into the signer by the signer itself, or made by it and written there (0743, step 3):
 * the host reads only its public half. A file naming the key store is read as storedPair reads it.
 */
async function heldInFile(s: SignerBackend, path: string, k: StoredPair, kind: KeyKind, make: () => SecretPair, again = true): Promise<HeldKey> {
  const v = await keyFileAt(path);
  if (v) {
    const usable = typeof v.keyStore === 'string' || typeof v.secretKey === 'string';
    if (writtenByNewer(v, { fields: ['publicKey', 'secretKey', 'keyStore'], usable })) throw new NewerData(path);
    const pub = typeof v.publicKey === 'string' && PUBLIC_TEXT.test(v.publicKey) ? v.publicKey : null;
    // Named in a key store, or written before files said their public half: read as before, and given.
    if (typeof v.keyStore === 'string' || !pub) return hold(kind, await storedPair(path, k, make));
    const held = s.holdFile!(path, kind, pub);
    if (held === true) return { publicKey: Buffer.from(pub, 'hex') };
    if (held === false && k.damaged === 'refuse') throw damagedKey(path);
  }
  if (k.parents !== false) await mkdir(dirname(path), { recursive: true });
  const made = s.makeFile!(path, kind, KEY_FORMAT, !!v && k.damaged === 'replace');
  if (made) return { publicKey: Buffer.from(made, 'hex') };
  // Another host made it first: theirs.
  if (!again) throw new Error(`The key in ${path} could not be read as it was made`);
  return heldInFile(s, path, k, kind, make, false);
}

/** An Ed25519 signing key, kept so (0576): refused where damaged, as a key lost that way is a device no one recognises. */
export const SIGNING: StoredPair = { kind: 'signing', pair: keyFromSecret, damaged: 'refuse' };

/** This device's signing key in `file`, made the first time it is asked for: held by the signer, the host keeping its public half. */
export const signingPair = (file: string): Promise<HeldKey> =>
  heldPair(file, SIGNING, 'sign', () => crypto.keyPair()).then((k) => (ownSigningKeys.add(k.publicKey.toString('hex')), k));

/** This device's signing keys, as signingPair has given them: its own word, which any act of the identity's may renew (signerActs.ts). */
export const ownSigningKeys = new Set<string>();

/**
 * A workspace's device key (0696 step 2), as this device's own keys are (0576): under the app, its secret half in the key
 * store as `<person's prefix>device/<public key>`, the repository's `device.json` keeping the public half and the name, so
 * a copy of the folder, or of the disk, carries no device. Never made anew where its file names a secret the store has
 * not (KeyNotHere): the workspace's base and records are bound to it, and a copy is opened as one (copiedFolder.ts).
 */
const DEVICE: StoredPair = { kind: 'device', pair: keyFromSecret, damaged: 'refuse', lost: 'refuse', parents: false };

/** Where a workspace's device key is kept, in its repository's state. */
export const deviceKeyFile = (stateDir: string): string => inState(stateDir, 'device.json');

/** A workspace's device key, made the first time it is asked for; `personFile`: whose device it is (none: files alone). */
export const deviceKeyPair = async (stateDir: string, personFile: string | null): Promise<SecretPair> => {
  // Its folder made with the rest of the state's, only where the git folder is there (0151).
  if (!(await isThereAsync(deviceKeyFile(stateDir)))) await makeStateFolders(stateDir);
  return storedPair(deviceKeyFile(stateDir), personFile ? { ...DEVICE, place: personFile } : DEVICE, () => crypto.keyPair());
};

/**
 * The device's one key (1040), kept in `from` and made the first time it is asked for, taken as a workspace's where its
 * repository has none yet: its `device.json` names the same key (under the app, by its name in the key store; else its
 * file, copied), so every workspace made, joined or copied here from then on is this device under one key, and two
 * devices have one connection for all the workspaces they share (peers/deviceSwarm.ts). A repository that has a key
 * keeps it. Where the device's key's secret is gone (its file names one the store has not), the device's key is made anew.
 */
export async function takeDeviceKey(stateDir: string, from: string, personFile: string | null): Promise<void> {
  const file = deviceKeyFile(stateDir);
  if ((await keyFileAt(file).catch(() => null)) || resolve(from) === resolve(file)) return;
  // Its folder made where there is none (the device's, beside its settings), unlike a workspace's.
  const { parents: _made, ...kept } = DEVICE;
  const made = () => storedPair(from, { ...kept, ...(personFile ? { place: personFile } : {}) }, () => crypto.keyPair());
  try {
    await made();
  } catch (e) {
    if (!(e instanceof KeyNotHere)) throw e;
    // Its file names a secret the key store has no longer (signed out with the keys deleted, or a home folder copied
    // from another computer): that key is gone from here for good, so the device has a new one, once, for every
    // workspace after; not, quietly, a key apart for each.
    await rm(from, { force: true });
    await made();
  }
  await makeStateFolders(stateDir);
  await createOnly(file, await readFile(from, 'utf8'), { parents: false });
}

// TRANSITION(1040, until 0.40): the key of before kept, to answer under it and to show it (peers/keyBefore.ts); from then only its file is read, to forget its secret (forgetDeviceKey).
/** Where a workspace's device key of before the device's one is set aside (carries/device-one-key.ts, 1040). */
export const deviceKeyBeforeFile = (stateDir: string): string => inState(stateDir, 'device-before.json');

/** The key a workspace's folder had before it took the device's one, where it was set aside and its secret is here still; else null. */
export const deviceKeyBeforePair = (stateDir: string, personFile: string | null): Promise<SecretPair | null> =>
  readPair(deviceKeyBeforeFile(stateDir), personFile ? { ...DEVICE, place: personFile } : DEVICE).catch(() => null);

/** The public half a key's file names, without making one or reading its secret; null where there is none or it names none. */
export async function publicKeyAt(file: string): Promise<string | null> {
  const v = await keyFileAt(file).catch(() => null);
  if (!v) return null;
  if (typeof v.publicKey === 'string' && /^[0-9a-f]{64}$/.test(v.publicKey)) return v.publicKey;
  return keyFromSecret(v.secretKey)?.publicKey.toString('hex') ?? null;
}

/**
 * The device key a repository keeps, without making one or reading its secret: its public half, and whether this
 * computer has its secret (false where its file names one in a key store this computer's has not, or has none at all).
 * Null where there is none, or it cannot be read. Thrown (KeyStoreUnavailable) where the store fails to answer now.
 */
export async function keptDeviceKey(stateDir: string): Promise<{ publicKey: string; here: boolean } | null> {
  const file = deviceKeyFile(stateDir);
  const v = await keyFileAt(file).catch(() => null);
  if (!v) return null;
  if (typeof v.keyStore === 'string') {
    if (typeof v.publicKey !== 'string' || !/^[0-9a-f]{64}$/.test(v.publicKey)) return null;
    if (!systemKeyStore(file)) return { publicKey: v.publicKey, here: false };
    return { publicKey: v.publicKey, here: (await secretInStore(v.keyStore, file)) !== null };
  }
  const pair = keyFromSecret(v.secretKey);
  return pair ? { publicKey: pair.publicKey.toString('hex'), here: true } : null;
}

/**
 * A workspace's device key taken out of the key store (its person signing out with their keys deleted, 0402), its file
 * left naming it, so the folder opened again is told to be no longer this computer's device rather than made one anew.
 */
export async function forgetDeviceKey(stateDir: string): Promise<void> {
  // The key the folder had before it took the device's one too (1040), where it was set aside.
  for (const file of [deviceKeyFile(stateDir), deviceKeyBeforeFile(stateDir)]) {
    const v = await keyFileAt(file).catch(() => null);
    if (typeof v?.keyStore === 'string') await outOfStore(v.keyStore, file);
  }
}
