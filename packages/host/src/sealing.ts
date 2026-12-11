// What is sealed for your own computers alone (decision 0206: credentials, choice B; 0454: the settings key). A key of
// 32 random bytes, the **settings key**, made with your settings' store (0205) the first time anything is sealed, and
// kept on each computer of yours (`settings-key.json`, readable only by you) with the keys it replaced, so that what
// was sealed before still opens until it is sealed again: in the system's key store where the app offers one, the file
// naming it (0576, storedKeys.ts). It reaches another computer of yours sealed to that
// computer's own box key (X25519, `box.json`; settingsKeys.ts), or in the `kuraa-id:` line while computers take your
// identity whole. Never given to a seat or a server: a copy of your store anywhere else holds what is sealed and cannot
// read it. Made anew when a device of yours is removed as lost or stolen, and in a recovery (0454; 0453, M2).
//
// Sealed with AES-256-GCM: what it seals cannot be read, nor changed unnoticed, without the key.
import { hashing, openWith, randomBytes, sealWith } from './crypto.js';
import { readFile, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import sodium from 'sodium-universal';
import { writePrivate, type KeyPair } from './keys.js';
import { personFile } from './peers/person.js';
import { digestOf, goesInStore, keepInStore, outOfStore, secretInStore, storedPair, storeName, type StoredPair } from './storedKeys.js';
import { systemKeyStore } from './credentials.js';
import { KEY_FORMAT, NewerData, writtenByNewer } from './newerData.js';

// Each function takes the person whose keys these are, by their identity's file (`person`, person.ts's personFile): on a
// device several people use, each hub's own (0479).

/** Where the settings keys are kept, beside your identity's (`you-seal.key` before 0454, read once and taken in). */
export const sealKeyFile = (person = personFile()) => join(dirname(person), 'settings-key.json');
const oldSealKeyFile = (person: string) => join(dirname(person), 'you-seal.key');

/** A key as it is written and carried: 64 hex digits. */
const KEY_TEXT = /^[0-9a-f]{64}$/;
/** How many replaced keys are kept, to open what was sealed with them until it is sealed again. */
const KEPT_BEFORE = 8;

/** The keys kept here: the one sealed with now, and those it replaced, the latest first. */
interface Ring {
  current: string | null;
  before: string[];
}

/** A key's short name, to say which is meant without saying it: in your store's entries and the logs. */
export const keyId = (key: Buffer): string => hashing('sha256').update('kuraa-settings-key\0').update(key).digest('hex').slice(0, 16);

/** Each person's ring written in turn, by their file. */
const ringWrites = new Map<string, Promise<unknown>>();

/** A ring as written, checked: keys of the form, none twice. */
function ringOf(v: unknown): Ring {
  const r = (v && typeof v === 'object' ? v : {}) as Partial<Ring>;
  const current = typeof r.current === 'string' && KEY_TEXT.test(r.current) ? r.current : null;
  const before = Array.isArray(r.before) ? r.before.filter((k): k is string => typeof k === 'string' && KEY_TEXT.test(k) && k !== current) : [];
  return { current, before };
}

const NO_RING: Ring = { current: null, before: [] };

/**
 * The ring as kept, and where: in the key store, as `settings-key.json` names it (0576: `store`, by `name`); in that
 * file (`file`); in `you-seal.key` from before 0454 (`old`). Thrown where the file names the store and it cannot give
 * it now (storedKeys.ts): never taken as no keys, which would make a new one in their place.
 */
async function ringAt(person: string): Promise<{ ring: Ring; at: 'store' | 'file' | 'old' | 'none'; name: string | null }> {
  const file = sealKeyFile(person);
  const text = await readFile(file, 'utf8').catch(() => null);
  if (text !== null) {
    let v: { keyStore?: unknown; digest?: unknown } & Partial<Ring>;
    try {
      v = JSON.parse(text) as typeof v;
    } catch {
      return { ring: NO_RING, at: 'none', name: null };
    }
    // A form this code does not know is a newer Kuraa's (0644): said so, never taken as no keys (a new one made in their place).
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      const usable = typeof v.keyStore === 'string' || ringOf(v).current !== null;
      if (writtenByNewer(v as Record<string, unknown>, { fields: ['keyStore', 'digest', 'current', 'before'], usable })) throw new NewerData(file);
    }
    if (typeof v.keyStore !== 'string') return { ring: ringOf(v), at: 'file', name: null };
    const kept = await secretInStore(v.keyStore, file, typeof v.digest === 'string' ? { digest: v.digest } : {});
    if (kept === null) {
      // The store has it not (a file from another device): this device has no settings key until one is sealed to it.
      systemKeyStore(file)?.log(`your settings' keys: the key store has no ${v.keyStore}; taken again from your other computers`);
      return { ring: NO_RING, at: 'store', name: v.keyStore };
    }
    try {
      return { ring: ringOf(JSON.parse(kept)), at: 'store', name: v.keyStore };
    } catch {
      return { ring: NO_RING, at: 'store', name: v.keyStore };
    }
  }
  // Before 0454: one key, in a file of its own; taken in as the settings key.
  const old = (await readFile(oldSealKeyFile(person), 'utf8').catch(() => '')).trim();
  return KEY_TEXT.test(old) ? { ring: { current: old, before: [] }, at: 'old', name: null } : { ring: NO_RING, at: 'none', name: null };
}

/** The ring kept here, moved into the key store where it goes there (0576) as it is first read. */
async function readRing(person: string): Promise<Ring> {
  const now = await ringAt(person);
  if ((now.at === 'file' || now.at === 'old') && goesInStore(sealKeyFile(person), false)) {
    return changeRing(person, (r) => r).catch((e: Error) => (systemKeyStore(sealKeyFile(person))?.log(`your settings' keys stay in their file: ${e.message}`), now.ring));
  }
  return now.ring;
}

/**
 * The ring written: in the key store where it goes there (as `settings-key`, the file naming it and which version it is,
 * so a copy held in memory is known to be the one), else in the file; what the file named before let go of.
 */
async function writeRing(person: string, ring: Ring, was: string | null): Promise<void> {
  const file = sealKeyFile(person);
  const text = JSON.stringify(ring);
  if (goesInStore(file, !!was)) {
    const name = storeName(file, 'settings-key');
    if (await keepInStore(name, text, file)) {
      await writePrivate(file, `${JSON.stringify({ keyStore: name, digest: digestOf(text), format: KEY_FORMAT })}\n`);
      if (was && was !== name) await outOfStore(was, file);
      return;
    }
  }
  await writePrivate(file, `${JSON.stringify({ ...ring, format: KEY_FORMAT })}\n`);
  if (was) await outOfStore(was, file);
}

/** The ring changed, in turn: written, and the file from before 0454 let go once it is. Null from `change`: as it is. */
function changeRing(person: string, change: (r: Ring) => Ring | null): Promise<Ring> {
  const run = (ringWrites.get(person) ?? Promise.resolve()).then(async () => {
    const now = await ringAt(person);
    const next = change(now.ring);
    if (!next) return now.ring;
    const kept: Ring = { current: next.current, before: [...new Set(next.before)].filter((k) => k !== next.current).slice(0, KEPT_BEFORE) };
    await writeRing(person, kept, now.name);
    await rm(oldSealKeyFile(person), { force: true });
    return kept;
  });
  ringWrites.set(person, run.catch(() => undefined));
  return run;
}

/** The settings key this computer seals with, or null where it has none yet (none sealed here or carried to it). */
export async function readSealKey(person = personFile()): Promise<Buffer | null> {
  const r = await readRing(person);
  return r.current ? Buffer.from(r.current, 'hex') : null;
}

/** Every settings key this computer has: the one it seals with first, then those it replaced, the latest first. */
export async function sealKeys(person = personFile()): Promise<Buffer[]> {
  const r = await readRing(person);
  return [...(r.current ? [r.current] : []), ...r.before].map((k) => Buffer.from(k, 'hex'));
}

/** The key this computer seals with, made where it has none. */
export async function ensureSealKey(person = personFile()): Promise<Buffer> {
  const r = await changeRing(person, (now) => (now.current ? null : { current: randomBytes(32).toString('hex'), before: now.before }));
  return Buffer.from(r.current!, 'hex');
}

/** A new settings key, sealed with from now on; the one before kept, to open what is not yet sealed again (0454). */
export async function newSealKey(person = personFile()): Promise<Buffer> {
  const r = await changeRing(person, (now) => ({ current: randomBytes(32).toString('hex'), before: [...(now.current ? [now.current] : []), ...now.before] }));
  return Buffer.from(r.current!, 'hex');
}

/**
 * A settings key given this computer (carried in the `kuraa-id:` line, or sealed to it in your store), sealed with from
 * now on; the one it replaces kept. False where it is not one.
 */
export async function keepSealKey(text: string, person = personFile()): Promise<boolean> {
  if (!KEY_TEXT.test(text)) return false;
  await changeRing(person, (now) => (now.current === text ? null : { current: text, before: [...(now.current ? [now.current] : []), ...now.before.filter((k) => k !== text)] }));
  return true;
}

// This computer's box key (0454): an X25519 key pair of its own, the settings key sealed to its public half ----------

/** A box key pair. */
export interface BoxKeys {
  publicKey: Buffer;
  secretKey: Buffer;
}

/** Where it is kept, beside your identity's. */
export const boxFile = (person = personFile()) => join(dirname(person), 'box.json');

/** A box key pair from its secret half (hex), its public half made from it; null where it is not one. */
function boxFromSecret(secret: unknown): KeyPair | null {
  if (typeof secret !== 'string' || !KEY_TEXT.test(secret)) return null;
  const secretKey = Buffer.from(secret, 'hex');
  const publicKey = Buffer.alloc(sodium.crypto_box_PUBLICKEYBYTES);
  sodium.crypto_scalarmult_base(publicKey, secretKey);
  return { publicKey, secretKey };
}

/**
 * A box key, kept as storedKeys.ts keeps a key pair (0576: its secret half in the key store as `box/<public key>`, where
 * the app has one). Damaged, or not in the store its file names: a new one, which what is sealed to the old cannot
 * reach; another computer of yours seals to the new.
 */
const BOX: StoredPair = { kind: 'box', pair: boxFromSecret, damaged: 'replace' };

function makeBox(): KeyPair {
  const publicKey = Buffer.alloc(sodium.crypto_box_PUBLICKEYBYTES);
  const secretKey = Buffer.alloc(sodium.crypto_box_SECRETKEYBYTES);
  sodium.crypto_box_keypair(publicKey, secretKey);
  return { publicKey, secretKey };
}

/** This computer's box key, made the first time it is asked for; asked again meanwhile, the same one. */
export function boxKeys(person = personFile()): Promise<BoxKeys> {
  return storedPair(boxFile(person), BOX, makeBox);
}

/** Sealed to a box key's public half (libsodium's sealed box): only its secret half opens it. Base64url. */
export function sealTo(boxPublic: Buffer, plain: Buffer): string {
  const out = Buffer.alloc(plain.length + sodium.crypto_box_SEALBYTES);
  sodium.crypto_box_seal(out, plain, boxPublic);
  return out.toString('base64url');
}

/** What was sealed to this box key, or null where it does not open with it. */
export function openSealedTo(box: BoxKeys, text: string): Buffer | null {
  const sealed = Buffer.from(text, 'base64url');
  if (sealed.length < sodium.crypto_box_SEALBYTES) return null;
  const out = Buffer.alloc(sealed.length - sodium.crypto_box_SEALBYTES);
  return sodium.crypto_box_seal_open(out, sealed, box.publicKey, box.secretKey) ? out : null;
}

// What is sealed with it ----------------------------------------------------------------------------------------------

/**
 * What is sealed, as text: `v2.<iv>.<tag>.<sealed>`, each base64url, bound to its `name` (AES-GCM's associated data,
 * 0298): opened only as what it was sealed as, so that what is sealed for one thing (a Zotero key) cannot be put in
 * another's place (a site's token) by whoever holds the store.
 */
export function seal(key: Buffer, value: unknown, name: string): string {
  const iv = randomBytes(12);
  const sealed = sealWith('aes-256-gcm', key, iv, JSON.stringify(value), Buffer.from(name, 'utf8'));
  const tag = sealed.subarray(sealed.length - 16);
  return ['v2', iv.toString('base64url'), tag.toString('base64url'), sealed.subarray(0, sealed.length - 16).toString('base64url')].join('.');
}

/**
 * What was sealed as `name`, or null where it cannot be opened with this key (another's, changed, sealed as something
 * else, or sealed before 0298 bound it to its name: `v1`, sealed again by the computer it was given to).
 */
export function unseal(key: Buffer, text: string, name: string): unknown {
  const [v, iv, tag, sealed] = text.split('.');
  if (v !== 'v2' || !iv || !tag || sealed === undefined) return null;
  const opened = openWith('aes-256-gcm', key, Buffer.from(iv, 'base64url'), Buffer.concat([Buffer.from(sealed, 'base64url'), Buffer.from(tag, 'base64url')]), Buffer.from(name, 'utf8'));
  if (!opened) return null;
  try {
    return JSON.parse(opened.toString('utf8')) as unknown;
  } catch {
    return null;
  }
}

/**
 * What was sealed as `name`, opened by the first of `keys` that opens it, and which (0: the first, the one sealed with
 * now): one opened by another is to be sealed again with the first.
 */
export function unsealAny(keys: readonly Buffer[], text: string, name: string): { value: unknown; by: number } | null {
  for (let i = 0; i < keys.length; i++) {
    const value = unseal(keys[i]!, text, name);
    if (value !== null) return { value, by: i };
  }
  return null;
}

/** Whether what is sealed was sealed before 0298, unbound to its name: to be sealed again. */
export const sealedBefore = (text: string): boolean => text.startsWith('v1.');
