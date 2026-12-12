// The settings keys kept on this computer (decision 0454; 0576; 0657): the one it seals with now and those it replaced,
// latest first (the ring), in `settings-key.json` beside your identity's, or in the system's key store where that file
// names it. Out of sealing.ts (0657), which keeps what is sealed with them.
//
// A ring that cannot be read is never taken as none (0657, as keys.ts and storedKeys.ts take their keys): only a file
// that is not there is none. One that cannot be read (its permissions, the disk), or that is not a ring, is said so and
// left as it is, and nothing is written over it: a new key in its place would lose what only the old ones open, for
// good where this computer is your only one.
//
// Beside it, a small file of this computer's: a new key asked for after a lost device, until your store has the request
// (`settings-key-anew.json`, 0657).
import { hashing, randomBytes } from './crypto.js';
import { readFile, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { writePrivate } from './keys.js';
import { personFile } from './peers/person.js';
import { digestOf, goesInStore, keepInStore, outOfStore, secretInStore, storeName } from './storedKeys.js';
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

/** Said where the ring kept here cannot be read, or is not one (0657): left as it is, nothing written over it. */
export class RingDamaged extends Error {}

const damaged = (where: string, why: string) =>
  new RingDamaged(`Your settings' keys in ${where} ${why}. They are left as they are, and nothing is sealed here meanwhile; move the file aside to take the key again from your other computers.`);

/** Each person's ring written in turn, by their file. */
const ringWrites = new Map<string, Promise<unknown>>();

/** A ring as written, checked: null where it is not one (a key not of the form, anything but keys). */
function ringOf(v: unknown): Ring | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const r = v as { current?: unknown; before?: unknown };
  const current = r.current ?? null;
  if (current !== null && (typeof current !== 'string' || !KEY_TEXT.test(current))) return null;
  const before = r.before ?? [];
  if (!Array.isArray(before) || !before.every((k) => typeof k === 'string' && KEY_TEXT.test(k))) return null;
  return { current, before: (before as string[]).filter((k) => k !== current) };
}

const NO_RING: Ring = { current: null, before: [] };

/** A file's text; null only where there is no such file. Thrown where it cannot be read (0657). */
async function textAt(file: string): Promise<string | null> {
  try {
    return await readFile(file, 'utf8');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw damaged(file, `could not be read (${(e as Error).message})`);
  }
}

/**
 * The ring as kept, and where: in the key store, as `settings-key.json` names it (0576: `store`, by `name`); in that
 * file (`file`); in `you-seal.key` from before 0454 (`old`). Thrown where the file names the store and it cannot give
 * it now (storedKeys.ts), and where the file or the store's text cannot be read as a ring (0657): never taken as no
 * keys, which would make a new one in their place.
 */
async function ringAt(person: string): Promise<{ ring: Ring; at: 'store' | 'file' | 'old' | 'none'; name: string | null }> {
  const file = sealKeyFile(person);
  const text = await textAt(file);
  if (text !== null) {
    let v: unknown;
    try {
      v = JSON.parse(text) as unknown;
    } catch {
      throw damaged(file, 'are damaged');
    }
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw damaged(file, 'are damaged');
    const kept = v as { keyStore?: unknown; digest?: unknown } & Record<string, unknown>;
    // A form this code does not know is a newer Kuraa's (0644): said so, never taken as no keys (a new one made in their place).
    const usable = typeof kept.keyStore === 'string' || !!ringOf(kept)?.current;
    if (writtenByNewer(kept, { fields: ['keyStore', 'digest', 'current', 'before'], usable })) throw new NewerData(file);
    if (typeof kept.keyStore !== 'string') {
      const ring = ringOf(kept);
      if (!ring) throw damaged(file, 'are damaged');
      return { ring, at: 'file', name: null };
    }
    const secret = await secretInStore(kept.keyStore, file, typeof kept.digest === 'string' ? { digest: kept.digest } : {});
    if (secret === null) {
      // The store has it not (a file from another device): this device has no settings key until one is sealed to it.
      systemKeyStore(file)?.log(`your settings' keys: the key store has no ${kept.keyStore}; taken again from your other computers`);
      return { ring: NO_RING, at: 'store', name: kept.keyStore };
    }
    let ring: Ring | null = null;
    try {
      ring = ringOf(JSON.parse(secret));
    } catch { /* below */ }
    if (!ring) throw damaged(`the key store (${kept.keyStore})`, 'are damaged');
    return { ring, at: 'store', name: kept.keyStore };
  }
  // Before 0454: one key, in a file of its own; taken in as the settings key.
  const old = (await textAt(oldSealKeyFile(person)))?.trim() ?? '';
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

/**
 * The key this computer seals with, made where it has none. Only SettingsKeys asks (0657: `sealKeyNow`), where your
 * store says no key yet: a computer waiting for the key another of yours made makes none of its own.
 */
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

// A new key asked for, until it is made (0657) ------------------------------------------------------------------------

/** Where this computer keeps a new key it was asked for, until your store has the request. */
export const anewFile = (person = personFile()) => join(dirname(person), 'settings-key-anew.json');

/** The request kept here: the keys of the devices removed (none for a recovery), and when it was asked. */
export interface AnewAsked {
  except: string[];
  at: number;
}

const HEX_KEY = /^[0-9a-f]{64}$/;

/** The request kept here, or null where there is none (or what is there is not one: it is asked again, never guessed). */
export async function readAnew(person = personFile()): Promise<AnewAsked | null> {
  const text = await readFile(anewFile(person), 'utf8').catch(() => null);
  if (!text) return null;
  try {
    const v = JSON.parse(text) as { except?: unknown; at?: unknown };
    const except = Array.isArray(v.except) ? v.except.filter((k): k is string => typeof k === 'string' && HEX_KEY.test(k)) : [];
    return typeof v.at === 'number' && Number.isSafeInteger(v.at) ? { except, at: v.at } : null;
  } catch {
    return null;
  }
}

/** A new key asked for here, together with one asked before and not yet in your store. */
export async function keepAnew(except: readonly string[], person = personFile(), at = Date.now()): Promise<AnewAsked> {
  const before = await readAnew(person);
  const asked: AnewAsked = { except: [...new Set([...(before?.except ?? []), ...except])].sort(), at: Math.max(at, before?.at ?? 0) };
  await writePrivate(anewFile(person), `${JSON.stringify(asked)}\n`);
  return asked;
}

/** The request let go of, once your store has it (`at`: only that one, not one asked meanwhile). */
export async function forgetAnew(person = personFile(), at?: number): Promise<void> {
  const now = await readAnew(person);
  if (now && at !== undefined && now.at !== at) return;
  await rm(anewFile(person), { force: true });
}
