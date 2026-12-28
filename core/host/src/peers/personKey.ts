// A person's own sealing key (1041): an X-Wing key pair of the person's, apart from their identity's signing key, to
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
// once named (keepPersonKeyAnswered). The server holds none of it by its own conduct, not by a check: with the identity's
// key unlocked it could name a key of its own, as 0611 says of the devices it vouches for.
//
// The host reads the secret half (to seal it to the next device), as it reads your settings' key: a fault in the host
// could read it, as it can read every workspace open here.
import { readdir, readFile, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { personKeyText } from '@kuraa-writer/kernel/signed';
import { hashing } from '../base/crypto.js';
import { absent } from '../base/files.js';
import { writePrivate, type SecretPair } from '../base/keys.js';
import { openSealedTo, sealToKey, xwingFromSecret } from '../boxKey.js';
import { forgetKeyFile, readPair, writePair, type StoredPair } from '../storedKeys.js';
import { XWING_PUBLIC, xwingMake } from '../signerCore.js';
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
  /**
   * The signing keys of theirs this key is never sealed to (sorted; none where there are none): a key that runs on a
   * server (the server keeping the identity lists its own device), sealed to by its own key instead (who.ts,
   * sealedByOwn). A statement of before lists the keys revoked until then too, which says nothing now (1058).
   */
  without?: string[];
  proof: string;
}

const XWING = /^[0-9a-f]{2432}$/;
/** The most keys a statement leaves out (the signers sign no more: signerActs.ts). */
const WITHOUT_MOST = 256;

export const personKeyMessage = (person: string, xwing: string, n: number, without: readonly string[] = []) => Buffer.from(personKeyText(person, xwing, n, without));

/** `xwing` named as this identity's sealing key (its key in hand, or held for the act in hand), numbered past `after`, never sealed to the keys `without`. */
export function namePersonKey(p: Person, xwing: string, after = 0, without: Iterable<string> = []): PersonKeyStatement {
  if (!XWING.test(xwing)) throw new Error('Not an X-Wing key');
  const n = statementNumber(after);
  const out = [...new Set(without)].filter(isHexKey).sort();
  // Not cut short: a server's device left off the list would be sealed the key.
  if (out.length > WITHOUT_MOST) throw new Error(`More than ${WITHOUT_MOST} keys of yours are listed apart from your own key: it cannot be named again.`);
  return { person: p.id, personKey: p.publicKey.toString('hex'), xwing, n, ...(out.length ? { without: out } : {}), proof: signHex('identity', identityKeyOf(p), personKeyMessage(p.id, xwing, n, out)) };
}

/** Whether a statement lists every one of `keys` as never sealed to. */
const leavesOut = (s: Pick<PersonKeyStatement, 'without'>, keys: Iterable<string>): boolean => {
  for (const k of keys) if (!s.without?.includes(k)) return false;
  return true;
};

/** A statement read, its signature checked (whether the identity's key counts is personKeyCounts'); null if it is not one. */
export function readPersonKeyStatement(v: unknown): PersonKeyStatement | null {
  const x = v as Partial<PersonKeyStatement> | null;
  if (!x || !isHexKey(x.person) || typeof x.personKey !== 'string' || typeof x.xwing !== 'string' || !XWING.test(x.xwing) || !isSignature(x.proof) || !Number.isSafeInteger(x.n) || x.n! < 1) return null;
  const without = x.without;
  if (without !== undefined && (!Array.isArray(without) || !without.length || without.length > WITHOUT_MOST || !without.every((k, i) => isHexKey(k) && (i === 0 || without[i - 1]! < k)))) return null;
  try {
    if (!verifyHex(x.personKey, personKeyMessage(x.person, x.xwing, x.n!, without), x.proof)) return null;
  } catch {
    return null;
  }
  return { person: x.person, personKey: x.personKey, xwing: x.xwing, n: x.n!, ...(without ? { without } : {}), proof: x.proof };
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

/** A key the person had before (a recovery on a device without it named another; until 1058 a removal did too): kept, as it opens what was sealed to it. */
const BEFORE = /^person-key-before-[0-9a-f]{16}\.json$/;
const BEFORE_KEY: StoredPair = { ...PERSON_KEY, kind: 'person-key-before' };

/** `pair` kept here as a key the person had before, unless it is the one they have, or is kept so already: whether it was. */
export async function keepPersonKeyBefore(pair: SecretPair, file: string): Promise<boolean> {
  if ((await personKeysHere(file)).some((k) => k.publicKey.equals(pair.publicKey))) return false;
  await writeBefore(pair, file);
  return true;
}

const writeBefore = (pair: SecretPair, file: string): Promise<void> =>
  writePair(join(dirname(file), `person-key-before-${pair.publicKey.toString('hex').slice(0, 16)}.json`), pair, BEFORE_KEY);

/** `pair` kept here as the person's sealing key; the one it had before kept beside it. */
export async function keepPersonKey(pair: SecretPair, file: string): Promise<void> {
  // The one before kept first: stopped between the two, it is in both places, never in neither.
  const had = await personKeyHere(file);
  if (had && !had.publicKey.equals(pair.publicKey)) await writeBefore(had, file);
  await writePair(personKeyFile(file), pair, PERSON_KEY);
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
 * was sealed for them until then, and the recovery named a new one, having none. Whether it opened and was not kept already.
 */
export async function recoverPersonKey(sealed: string, of: string, backup: SigningKey, file: string): Promise<boolean> {
  const pair = openPersonKey(sealed, backup);
  if (!pair || personKeyFor(pair.publicKey.toString('hex'), backup.publicKey.toString('hex')) !== of) return false;
  return keepPersonKeyBefore(pair, file);
}

const BACKUP_HALF = /^person-backup-[0-9a-f]{16}\.json$/;
const BACKUP_HALF_KEY: StoredPair = { ...PERSON_KEY, kind: 'person-backup' };

/**
 * The X-Wing half of the backup key a recovery here was made with, kept beside the person's keys as one that opens
 * what they had before (the owner, 2026-12-26): a key of before sealed to it opens whenever its workspace's records
 * come, where it opened only in the half hour the recovery held the half in memory, and never after a restart.
 */
export async function keepBackupHalf(pair: SecretPair, file: string): Promise<void> {
  if (pair.publicKey.length !== XWING_PUBLIC) return;
  await writePair(join(dirname(file), `person-backup-${pair.publicKey.toString('hex').slice(0, 16)}.json`), pair, BACKUP_HALF_KEY);
}

/** Those kept here (keepBackupHalf). */
export async function backupHalvesHere(file: string): Promise<SecretPair[]> {
  const dir = dirname(file);
  const names = (await readdir(dir).catch((e) => absent(e, [] as string[]))).filter((f) => BACKUP_HALF.test(f)).sort();
  return (await Promise.all(names.map((f) => readPair(join(dir, f), BACKUP_HALF_KEY)))).filter((p): p is SecretPair => !!p);
}

/**
 * Whether this person's own key is still to be named by their identity here: none named that counts. What the device
 * keeping the identity in the key store asks its person to confirm for, once (1041: person.ts, keyToConfirm).
 */
export async function personKeyToName(id: string, state: IdentityState | null, file: string): Promise<boolean> {
  const kept = await personKeyNamedHere(id, file);
  return !kept || personKeyPlace(state, kept.personKey) < 0;
}

/**
 * `pair` named as the person's key and kept as it, the identity's key in hand or held for the act: kept first as a key
 * offered (not yet the person's), then named, then kept in the place of the one before (which stays beside it). Stopped
 * between, either nothing names it, and one is made at the next naming; or it is named and found among those offered
 * (takeOffered). Kept the other way about, a device stopped after keeping it had a key no statement named.
 */
/** Each person's file named for in turn (the sixth review): two workspaces starting together each made a key, each named its own, and the first to keep its own let go of the other's, which the later statement named. */
const naming = new Map<string, Promise<unknown>>();
function inTurn<T>(file: string, run: () => Promise<T>): Promise<T> {
  const turn = (naming.get(file) ?? Promise.resolve()).catch(() => undefined).then(run);
  naming.set(file, turn);
  return turn;
}

async function nameAndKeep(p: Person, pair: SecretPair, after: number | undefined, without: Iterable<string>, file: string): Promise<PersonKeyStatement> {
  const xwing = pair.publicKey.toString('hex');
  const here = (await personKeyHere(file))?.publicKey.toString('hex') === xwing;
  if (!here) await keepOffer(pair, file);
  const named = namePersonKey(p, xwing, after, without);
  await keepPersonKeyNamed(named, file);
  if (!here) await takeOffered(xwing, file);
  return named;
}

/**
 * The person's sealing key named by their identity, its key in hand (in its file, or held for the act in hand): the one
 * `given` names, named again under the identity's key now where this device has its secret (the identity moved here);
 * where none is named, or the one named is of before a recovery, the key this device has, and a new one only where it
 * has none (a recovery on a device that never had the key: nothing gives it the one of before until a workspace's
 * records come, and it stays beside the new one then). Never made anew for a device removed (1058): the key stays, as
 * a workspace's secret does (1056). Kept beside the person's file. The one kept given back where it stands and there
 * is nothing to sign.
 */
export function ownPersonKeyNamed(p: Person, state: IdentityState | null, given: PersonKeyStatement | null, file: string): Promise<PersonKeyStatement | null> {
  return inTurn(file, async () => {
    // The one kept, read in the turn: another naming may have kept a later one since `given` was read.
    const here = await personKeyNamedHere(p.id, file);
    const kept = here && state && given && personKeyPlace(state, here.personKey) >= 0 && personKeyPlace(state, given.personKey) >= 0 && personKeyLater(state, here, given) ? here : given ?? here;
    return namedInTurn(p, state, kept, file);
  });
}

async function namedInTurn(p: Person, state: IdentityState | null, kept: PersonKeyStatement | null, file: string): Promise<PersonKeyStatement | null> {
  const pk = p.publicKey.toString('hex');
  const counts = !!kept && personKeyPlace(state, kept.personKey) >= 0;
  // One named and not yet kept as the person's (nameAndKeep, stopped between).
  if (kept && counts) await takeOffered(kept.xwing, file);
  if (kept && counts && kept.personKey === pk) return kept;
  const here = await personKeyHere(file);
  // Named by a key the identity moved from: named again by the key now, only by a device that has it.
  if (kept && counts && here?.publicKey.toString('hex') !== kept.xwing) return kept;
  return nameAndKeep(p, here ?? xwingMake(), kept?.n, kept && counts ? kept.without ?? [] : [], file);
}

// Where a server keeps the identity (0611) ---------------------------------------------------

/** What a device signing in says of its person's key: the statement it has kept, and a key made for this offer. */
export interface PersonKeyOffered {
  named?: PersonKeyStatement;
  offer?: string;
}

/**
 * A key made to be named (offered to the server keeping the identity, or about to be named here) is kept apart until a
 * statement names it: never in the place of a key that is named. Each in a file of its own, and kept until one of them
 * is named and taken (takeOffered): an answer lost on the way left the identity naming a key the device had let go
 * of, which no device then held (the fifth review, and the audit of 1041). The last few only.
 */
const OFFER = /^person-key-offered-[0-9a-f]{16}\.json$/;
const OFFERS_KEPT = 8;
const offerFile = (person: string, xwing: string) => join(dirname(person), `person-key-offered-${xwing.slice(0, 16)}.json`);
const OFFERED: StoredPair = { kind: 'person-key-offered', pair: xwingFromSecret, damaged: 'replace' };

const offersHere = async (person: string): Promise<string[]> => {
  const dir = dirname(person);
  const names = (await readdir(dir).catch((e) => absent(e, [] as string[]))).filter((f) => OFFER.test(f));
  // eslint-disable-next-line kuraa/read-not-absent -- only the order they are let go of in
  const at = await Promise.all(names.map(async (f) => ({ f: join(dir, f), t: (await stat(join(dir, f)).catch(() => null))?.mtimeMs ?? 0 })));
  return at.sort((a, b) => a.t - b.t).map((x) => x.f);
};

async function keepOffer(pair: SecretPair, person: string): Promise<void> {
  await writePair(offerFile(person, pair.publicKey.toString('hex')), pair, OFFERED);
  for (const f of (await offersHere(person)).slice(0, -OFFERS_KEPT)) await forgetKeyFile(f);
}

/** The key offered that is `xwing`, now named, kept as the person's, and the others offered let go of: whether one was. */
export async function takeOffered(xwing: string, person: string): Promise<boolean> {
  const f = offerFile(person, xwing);
  const pair = (await offersHere(person)).includes(f) ? await readPair(f, OFFERED).catch(() => null) : null;
  if (pair?.publicKey.toString('hex') !== xwing) return false;
  await keepPersonKey(pair, person);
  // It and those offered before it let go of: one offered since may yet be named.
  const all = await offersHere(person);
  for (const o of all.slice(0, all.indexOf(f) + 1)) await forgetKeyFile(o);
  return true;
}

/**
 * What this device says of its person's key as it signs in to the server keeping their identity: the statement kept
 * here for the identity it had (`id`), and a key made now for this offer alone (one offered before is never offered
 * again, so no key is ever named for two identities).
 */
export async function offerPersonKey(id: string | null, file: string): Promise<PersonKeyOffered> {
  const named = id ? await personKeyNamedHere(id, file) : null;
  const pair = xwingMake();
  await keepOffer(pair, file);
  return { ...(named ? { named } : {}), offer: pair.publicKey.toString('hex') };
}

/**
 * The statement the server answered with kept here, for the identity `events` are the log of, where it counts and is
 * not behind the one kept; the key offered that it names kept as the person's (this offer or an earlier one, whose
 * answer was lost). Whether a statement was kept.
 */
export async function keepPersonKeyAnswered(v: unknown, events: KeyEvent[], file: string): Promise<boolean> {
  const state = resolve(events);
  const s = readPersonKeyStatement(v);
  const counts = !!s && !!state && s.person === state.id && personKeyPlace(state, s.personKey) >= 0;
  if (!counts) return false;
  await takeOffered(s.xwing, file);
  const kept = await personKeyNamedHere(s.person, file);
  if (kept && (kept.proof === s.proof || (personKeyPlace(state, kept.personKey) >= 0 && personKeyLater(state, kept, s)))) return false;
  await keepPersonKeyNamed(s, file);
  return true;
}

/**
 * The key a server keeping an identity names (0611): `person`, the identity with its key in hand there; `account`,
 * the statement it has kept; `said`, what the device signing in says (PersonKeyOffered, not yet checked). The one the
 * account or the device has, where it counts (the later), named again under the identity's key now where it was named
 * under one it moved from; else the key the device offers. Null where there is none to name. `apart`: the server's
 * own device for this person (its signing key), which the key is never sealed to (decision 3: who.ts, sealedByOwn),
 * so that no device of theirs seals it to a key the server holds. One named before that left the server's device in
 * is taken for seen by it, and the key offered named in its place. Never a new one for a device removed (1058).
 */
export function personKeyForAccount(person: Person, account: PersonKeyStatement | undefined, said: unknown, apart: readonly string[] = []): PersonKeyStatement | null {
  const state = resolve(person.events);
  if (!state) return null;
  const o = said as { named?: unknown; offer?: unknown } | null;
  const offer = typeof o?.offer === 'string' && XWING.test(o.offer) ? o.offer : null;
  const now = personKeyOf(state, [account, readPersonKeyStatement(o?.named)].filter((s): s is PersonKeyStatement => !!s));
  // The one named leaves the server's device in: the key the device offers named in its place.
  if (now && offer && !leavesOut(now, apart)) return namePersonKey(person, offer, now.n, [...apart, ...(now.without ?? [])]);
  // None offered: the one named said again, without the server's device from now on at least.
  if (now) return now.personKey === person.publicKey.toString('hex') && leavesOut(now, apart) ? now : namePersonKey(person, now.xwing, now.n, [...apart, ...(now.without ?? [])]);
  return offer ? namePersonKey(person, offer, account?.n, apart) : null;
}
