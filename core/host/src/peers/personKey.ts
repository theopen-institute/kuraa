// A person's own sealing key (1039): an X-Wing key pair of the person's, apart from their identity's signing key, to
// which what is sealed for them is sealed once, in place of once for each of their devices in each workspace. Its public
// half is named by the identity (PersonKeyStatement: `kuraa-person-key`, numbered), kept beside the person's file
// (`person-key-named.json`) and said in each workspace as a record (`person-key`), which anyone passes on. Its secret
// half is kept as a device's own keys are (storedKeys.ts: `person-key.json`, in the key store where there is one), and
// reaches each device of the person's sealed to that device's X-Wing key (`person-key-for`, a record like any other, so
// the two devices need not be on together), by any device of theirs that has it; and their backup key's X-Wing half, so
// a recovery with no device left opens it.
//
// Made where the identity's key is in hand: on the device that holds it (in its file, or in an act, while the key is
// held for it: person.ts), since only that device names it. A server's device is sealed nothing of it (decision 3).
//
// Where a server keeps the identity (0611) it names the key and holds none of it: a device signing in offers one made
// for the offer (offerPersonKey), which the server names where the identity has none named, and the device keeps only
// once named (keepPersonKeyAnswered).
//
// The host reads the secret half (to seal it to the next device), as it reads your settings' key: a fault in the host
// could read it, as it can read every workspace open here.
import { readdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { personKeyText } from '@kuraa-writer/kernel/signed';
import { hashing } from '../base/crypto.js';
import { absent } from '../base/files.js';
import { writePrivate, type SecretPair } from '../base/keys.js';
import { openSealedTo, sealToKey, xwingFromSecret } from '../boxKey.js';
import { forgetKeyFile, readPair, writePair, type StoredPair } from '../storedKeys.js';
import { xwingMake } from '../signerCore.js';
import { signHex, type SigningKey } from '../signer.js';
import { identityKeyOf } from './identityActs.js';
import { resolve, type IdentityState, type KeyEvent } from './kel.js';
import { verifyHex } from './keyKinds.js';
import type { Person } from './person.js';
import { statementNumber } from './records.js';
import { isHexKey, isSignature } from './shapes.js';

/** A person's sealing key as their identity named it: what a record of kind `person-key` carries. */
export interface PersonKeyStatement {
  /** The identity (its ID), and the identity's key that signed (`proof`). */
  person: string;
  personKey: string;
  /** The X-Wing key's public half, hex. */
  xwing: string;
  n: number;
  proof: string;
}

const XWING = /^[0-9a-f]{2432}$/;

export const personKeyMessage = (person: string, xwing: string, n: number) => Buffer.from(personKeyText(person, xwing, n));

/** `xwing` named as this identity's sealing key (its key in hand, or held for the act in hand), numbered past `after`. */
export function namePersonKey(p: Person, xwing: string, after = 0): PersonKeyStatement {
  if (!XWING.test(xwing)) throw new Error('Not an X-Wing key');
  const n = statementNumber(after);
  return { person: p.id, personKey: p.publicKey.toString('hex'), xwing, n, proof: signHex('identity', identityKeyOf(p), personKeyMessage(p.id, xwing, n)) };
}

/** A statement read, its signature checked (whether the identity's key counts is personKeyCounts'); null if it is not one. */
export function readPersonKeyStatement(v: unknown): PersonKeyStatement | null {
  const x = v as Partial<PersonKeyStatement> | null;
  if (!x || !isHexKey(x.person) || typeof x.personKey !== 'string' || typeof x.xwing !== 'string' || !XWING.test(x.xwing) || !isSignature(x.proof) || !Number.isSafeInteger(x.n) || x.n! < 1) return null;
  try {
    if (!verifyHex(x.personKey, personKeyMessage(x.person, x.xwing, x.n!), x.proof)) return null;
  } catch {
    return null;
  }
  return { person: x.person, personKey: x.personKey, xwing: x.xwing, n: x.n!, proof: x.proof };
}

/**
 * Where a key of the identity's stands for naming its sealing key: its place in the log, where it is the key the last
 * recovery gave it or one it moved to since; -1 where it is none of those (a key from before a recovery, which whoever
 * took the identity may hold), or the identity is in dispute.
 */
export function personKeyPlace(state: IdentityState | null | undefined, signer: string): number {
  if (!state || state.disputed) return -1;
  const at = state.events.findIndex((e) => e.key === signer);
  return at >= 0 && at >= state.events.findLastIndex((e) => e.t === 'rot') ? at : -1;
}

/** Of two statements of one identity's that count, whether `b` is the one to go by: under its later key, then the higher number. */
export const personKeyLater = (state: IdentityState, b: PersonKeyStatement, a: PersonKeyStatement): boolean => {
  const [pa, pb] = [personKeyPlace(state, a.personKey), personKeyPlace(state, b.personKey)];
  return pb > pa || (pb === pa && b.n > a.n);
};

/** The statement that counts among `said`, for the identity as `state` has it; null where none does. */
export function personKeyOf(state: IdentityState | null | undefined, said: readonly PersonKeyStatement[]): PersonKeyStatement | null {
  if (!state) return null;
  let best: PersonKeyStatement | null = null;
  for (const s of said) if (s.person === state.id && personKeyPlace(state, s.personKey) >= 0 && (!best || personKeyLater(state, s, best))) best = s;
  return best;
}

/** What a `person-key-for` record says it seals (`of`): the person's key, and the X-Wing key it is sealed to, hashed. */
export const personKeyFor = (xwing: string, to: string): string => hashing('sha256').update(`kuraa-person-key-for\0${xwing}\0${to}`).digest('hex');

/** Where the statement naming this person's sealing key is kept, beside their file. */
export const personKeyNamedFile = (person: string) => join(dirname(person), 'person-key-named.json');

/** The statement kept for the identity `id`; null where none. */
export async function personKeyNamedHere(id: string, file: string): Promise<PersonKeyStatement | null> {
  try {
    const s = readPersonKeyStatement(JSON.parse(await readFile(personKeyNamedFile(file), 'utf8')));
    return s && s.person === id ? s : null;
    // eslint-disable-next-line kuraa/read-not-absent -- a statement found again in any workspace, or signed again
  } catch {
    return null;
  }
}

export const keepPersonKeyNamed = (s: PersonKeyStatement, file: string): Promise<void> => writePrivate(personKeyNamedFile(file), JSON.stringify(s));

/** Where the person's sealing key is kept on this device, beside their file. */
export const personKeyFile = (person: string) => join(dirname(person), 'person-key.json');

/** Kept as a device's own X-Wing key is; one damaged, or not in the store its file names, is not had here, and is sealed to this device again. */
const PERSON_KEY: StoredPair = { kind: 'person-key', pair: xwingFromSecret, damaged: 'replace' };

/** The person's sealing key as this device has it; null where it has none (yet). */
export const personKeyHere = (file: string): Promise<SecretPair | null> => readPair(personKeyFile(file), PERSON_KEY);

/** A key the person had before (made anew since, as a device of theirs was removed): kept, as it opens what was sealed to it. */
const BEFORE = /^person-key-before-[0-9a-f]{16}\.json$/;
const BEFORE_KEY: StoredPair = { ...PERSON_KEY, kind: 'person-key-before' };

/** `pair` kept here as a key the person had before, unless it is the one they have, or is kept so already: whether it was. */
export async function keepPersonKeyBefore(pair: SecretPair, file: string): Promise<boolean> {
  if ((await personKeysHere(file)).some((k) => k.publicKey.equals(pair.publicKey))) return false;
  await writePair(join(dirname(file), `person-key-before-${pair.publicKey.toString('hex').slice(0, 16)}.json`), pair, BEFORE_KEY);
  return true;
}

/** `pair` kept here as the person's sealing key; the one it had before kept beside it. */
export async function keepPersonKey(pair: SecretPair, file: string): Promise<void> {
  const had = await personKeyHere(file);
  await writePair(personKeyFile(file), pair, PERSON_KEY);
  if (had) await keepPersonKeyBefore(had, file);
}

/** The person's sealing key as this device has it, and those it had before: what opens what is sealed for the person here. */
export async function personKeysHere(file: string): Promise<SecretPair[]> {
  const dir = dirname(file);
  const before = (await readdir(dir).catch((e) => absent(e, [] as string[]))).filter((f) => BEFORE.test(f)).sort();
  const all = await Promise.all([personKeyHere(file), ...before.map((f) => readPair(join(dir, f), BEFORE_KEY))]);
  return all.filter((p): p is SecretPair => !!p);
}

/** The person's key sealed to an X-Wing key (a device's of theirs, or their backup key's half). */
export const sealPersonKey = (pair: SecretPair, to: string): string => sealToKey(to, pair.secretKey, 'kuraa-person-key');

/**
 * What was sealed to this device's X-Wing key, kept as the person's key where it opens to the key the statement names
 * (`xwing`): whether it was. Whoever sealed it, the key it opens to is the proof.
 */
export async function takePersonKey(sealed: string, device: SigningKey, xwing: string, file: string): Promise<boolean> {
  const pair = openPersonKey(sealed, device);
  if (!pair || pair.publicKey.toString('hex') !== xwing) return false;
  await keepPersonKey(pair, file);
  return true;
}

/** What `sealed` holds of a person's key, opened with the X-Wing key it was sealed to; null where it does not open to a key. */
const openPersonKey = (sealed: string, to: SigningKey): SecretPair | null => {
  const seed = openSealedTo(to, sealed, 'kuraa-person-key');
  return (seed && xwingFromSecret(seed.toString('hex'))) || null;
};

/**
 * A key the person had, opened with their backup key's X-Wing half in hand (a recovery with no device left) from what
 * a workspace has sealed to it (`sealed`, saying `of` which key to which), kept here as one of before: it opens what
 * was sealed for them until then, and the recovery names a new one. Whether it opened and was not kept already.
 */
export async function recoverPersonKey(sealed: string, of: string, backup: SigningKey, file: string): Promise<boolean> {
  const pair = openPersonKey(sealed, backup);
  if (!pair || personKeyFor(pair.publicKey.toString('hex'), backup.publicKey.toString('hex')) !== of) return false;
  return keepPersonKeyBefore(pair, file);
}

/**
 * The person's key made anew and named (decision 6: a device of theirs was removed, which had the one before), the
 * identity's key in hand or held for the act; the one before kept beside it, for what was sealed to it.
 */
export async function personKeyAnew(p: Person, file: string): Promise<PersonKeyStatement> {
  const kept = await personKeyNamedHere(p.id, file);
  const pair = xwingMake();
  await keepPersonKey(pair, file);
  const named = namePersonKey(p, pair.publicKey.toString('hex'), kept?.n);
  await keepPersonKeyNamed(named, file);
  return named;
}

/**
 * The person's sealing key named by their identity, its key in hand (in its file, or held for the act in hand): the one
 * `kept` names, named again under the identity's key now where this device has its secret (the identity moved here);
 * a new one where none is named, or the one named is of before a recovery. Kept beside the person's file. `kept` given
 * back where it stands and there is nothing to sign.
 */
export async function ownPersonKeyNamed(p: Person, state: IdentityState | null, kept: PersonKeyStatement | null, file: string): Promise<PersonKeyStatement | null> {
  const pk = p.publicKey.toString('hex');
  const counts = !!kept && personKeyPlace(state, kept.personKey) >= 0;
  if (kept && counts && kept.personKey === pk) return kept;
  const here = await personKeyHere(file);
  // Named by a key the identity moved from: named again by the key now, only by a device that has it.
  if (kept && counts && here?.publicKey.toString('hex') !== kept.xwing) return kept;
  const pair = kept && counts ? here! : !kept && here ? here : xwingMake();
  if (pair !== here) await keepPersonKey(pair, file);
  const named = namePersonKey(p, pair.publicKey.toString('hex'), kept?.n);
  await keepPersonKeyNamed(named, file);
  return named;
}

// Where a server keeps the identity (0611) ---------------------------------------------------

/** What a device signing in says of its person's key: the statement it has kept, and a key made for this offer. */
export interface PersonKeyOffered {
  named?: PersonKeyStatement;
  offer?: string;
}

/** Where a key made to be offered is kept until the answer names it, or does not: never the place of a key that is named. */
const offeredFile = (person: string) => join(dirname(person), 'person-key-offered.json');
const OFFERED: StoredPair = { kind: 'person-key-offered', pair: xwingFromSecret, damaged: 'replace' };

/**
 * What this device says of its person's key as it signs in to the server keeping their identity: the statement kept
 * here for the identity it had (`id`), and a key made now for this offer alone, kept apart until it is named: one
 * offered before and not known named is never offered again, so no key is ever named for two identities.
 */
export async function offerPersonKey(id: string | null, file: string): Promise<PersonKeyOffered> {
  const named = id ? await personKeyNamedHere(id, file) : null;
  const pair = xwingMake();
  await forgetKeyFile(offeredFile(file));
  await writePair(offeredFile(file), pair, OFFERED);
  return { ...(named ? { named } : {}), offer: pair.publicKey.toString('hex') };
}

/**
 * The statement the server answered with kept here, for the identity `events` are the log of, where it counts and is
 * not behind the one kept; the key offered kept as the person's where it is the one named, and let go of either way.
 * Whether a statement was kept.
 */
export async function keepPersonKeyAnswered(v: unknown, events: KeyEvent[], file: string): Promise<boolean> {
  const offered = await readPair(offeredFile(file), OFFERED).catch(() => null);
  const state = resolve(events);
  const s = readPersonKeyStatement(v);
  const counts = !!s && !!state && s.person === state.id && personKeyPlace(state, s.personKey) >= 0;
  if (counts && offered?.publicKey.toString('hex') === s.xwing) await keepPersonKey(offered, file);
  await forgetKeyFile(offeredFile(file));
  if (!counts) return false;
  const kept = await personKeyNamedHere(s.person, file);
  if (kept && (kept.proof === s.proof || (personKeyPlace(state, kept.personKey) >= 0 && personKeyLater(state, kept, s)))) return false;
  await keepPersonKeyNamed(s, file);
  return true;
}

/**
 * The key a server keeping an identity names (0611): `person`, the identity with its key in hand there; `account`,
 * the statement it has kept; `said`, what the device signing in says (PersonKeyOffered, not yet checked). The one the
 * account or the device has, where it counts (the later), named again under the identity's key now where it was named
 * under one it moved from; else the key the device offers. Null where there is none to name.
 */
export function personKeyForAccount(person: Person, account: PersonKeyStatement | undefined, said: unknown): PersonKeyStatement | null {
  const state = resolve(person.events);
  if (!state) return null;
  const o = said as { named?: unknown; offer?: unknown } | null;
  const now = personKeyOf(state, [account, readPersonKeyStatement(o?.named)].filter((s): s is PersonKeyStatement => !!s));
  if (now) return now.personKey === person.publicKey.toString('hex') ? now : namePersonKey(person, now.xwing, now.n);
  return typeof o?.offer === 'string' && XWING.test(o.offer) ? namePersonKey(person, o.offer, account?.n) : null;
}

/**
 * The key a server keeping an identity names anew as it signs a device's removal (decision 6): the one the device
 * asking offers (`said`: PersonKeyOffered, made for this offer alone), numbered past the account's. Null where it
 * offers none: the key stays, and the device removed has it still.
 */
export function personKeyAnewForAccount(person: Person, account: PersonKeyStatement | undefined, said: unknown): PersonKeyStatement | null {
  const offer = (said as { offer?: unknown } | null)?.offer;
  return typeof offer === 'string' && XWING.test(offer) ? namePersonKey(person, offer, account?.n) : null;
}
