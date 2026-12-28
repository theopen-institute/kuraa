// A person's identity as a stable ID with keys that change (docs/decisions/0066-permissions-without-a-centre.md).
//
// An identity is a short log of signed events, the same on every device that
// has them, whatever order they arrive in:
//
// - inception: the identity's first key, and the hash of the key that may
//   replace it (its recovery key, kept apart: printed, or in a password
//   manager). The identity's ID is the hash of this event, so it never changes.
// - rotation: reveals the key the event before committed to, names the hash of
//   the next, and lists the signing keys that are still the person's. Signed by
//   key it reveals, so only whoever holds the recovery key can make one: a
//   stolen identity key cannot. (Pre-rotation, as KERI does it.)
// - move (0454): hands the identity to a new key, made where its key is now
//   (the one place that holds it, moving to another). Signed by both keys; the
//   recovery key's commitment kept as it was, so whoever holds the recovery key
//   still takes the identity back, from a thief's move too. At one place a
//   rotation outweighs moves: the recovery key is the stronger.
//
// An identity's key is Ed25519 or P-256 (a secure chip's: keyKinds.ts); the
// recovery key, Ed25519, kept as a line to paste (`kuraa-recovery:`, person.ts).
//
// What an identity's key signs (vouching for a computer's signing key, revoking
// one) counts as the identity's while that key is its key; after a rotation,
// what an earlier key vouched for counts only if every later rotation lists it
// (its cutoff: the same on every device, unlike "from when a device hears of
// it"). Two different events at the same place in one identity's log (only a
// leaked recovery key could make that so) leave the identity in dispute, and
// nothing its keys sign counts.
import { hashing } from '../base/crypto.js';
import * as z from 'zod';
import type { KeyPair } from '../base/keys.js';
import { hexKey, parsed, signature, sortedUnique } from './shapes.js';

// The events, and the texts they sign and are hashed by: the kernel's, the same in the browser (0339).
import { eventBody, eventHashText, identityIdText, nextDigestText, type Inception, type KeyEvent, type Move, type Rotation, type UnsignedEvent } from '@kuraa-writer/kernel/signed';
import { identityKey, verifyHex, type Signer } from './keyKinds.js';
import { signHex } from '../signer.js';
export type { Inception, KeyEvent, Move, Rotation };

const sha256 = (s: string) => hashing('sha256').update(s).digest('hex');

type Unsigned = UnsignedEvent;
const body = eventBody;

/** The hash a key is committed to by, before it is revealed. */
export const nextDigest = (key: string) => sha256(nextDigestText(key));

/** An event's hash, signature and all: what the event after it names as `prior`. */
export const eventHash = (e: KeyEvent) => sha256(eventHashText(e));

/** An identity's ID: the hash of its inception. */
export const identityId = (icp: Inception) => sha256(identityIdText(icp));

/** The identity an event is of. */
export const eventIdentity = (e: KeyEvent) => (e.t === 'icp' ? identityId(e) : e.id);

const signed = <T extends KeyEvent>(e: Omit<T, 'sig'>, key: KeyPair): T =>
  ({ ...e, sig: signHex('identity', key, body(e as Unsigned)) }) as T;

/** A new identity's first event: `key` is its key, `recovery` the one that may replace it (kept apart). */
export function incept(key: KeyPair, recovery: { publicKey: Buffer }, at = Date.now(), backup?: string): Inception {
  return signed<Inception>({ v: 1, t: 'icp', key: key.publicKey.toString('hex'), next: nextDigest(recovery.publicKey.toString('hex')), at, ...(backup !== undefined ? { backup } : {}) }, key);
}

/**
 * Replace an identity's key with its recovery key (`recovery`, which becomes its
 * key), committing to `nextRecovery`, keeping `keep` as the person's signing
 * keys. Refused if `recovery` is not the key the log's last event committed to.
 */
export function rotate(log: KeyEvent[], recovery: KeyPair, nextRecovery: { publicKey: Buffer }, keep: string[], at = Date.now(), backup?: string): Rotation {
  const state = resolve(log);
  if (!state) throw new Error('Not an identity');
  // In dispute, the log ends at the place two changes were made from: a rotation there is followed over moves (0473,
  // H1); never a third beside two rotations, which only widens the dispute.
  const last = state.events[state.events.length - 1]!;
  if (state.disputed && log.some((e) => e.t === 'rot' && e.prior === eventHash(last))) throw new Error('This identity is in dispute: two different changes were made to it');
  const key = recovery.publicKey.toString('hex');
  if (nextDigest(key) !== last.next) throw new Error('This is not the recovery key for this identity as it is now');
  const clean = keptKeys(keep);
  return signed<Rotation>({ v: 1, t: 'rot', id: state.id, seq: last.t === 'icp' ? 1 : last.seq + 1, prior: eventHash(last), key, next: nextDigest(nextRecovery.publicKey.toString('hex')), keep: clean, at, ...(backup !== undefined ? { backup } : {}) }, recovery);
}

/** The most keys a rotation or move keeps (sortedUnique's limit): one keeping more would be made, and read by no one. */
export const KEPT_MOST = 1000;

/** The keys kept, as an event names them; refused past KEPT_MOST (0702, low), before anything is signed or let go of. */
function keptKeys(keep: string[]): string[] {
  const kept = [...new Set(keep)].filter((k) => hexKey.safeParse(k).success).sort();
  if (kept.length > KEPT_MOST) throw new Error(`An identity keeps at most ${KEPT_MOST} devices’ keys: remove some first`);
  return kept;
}

/**
 * Hand the identity to `to` (which becomes its key), signed by `from`, its key now, keeping `keep` as the person's
 * signing keys and the recovery key's commitment as it is. Refused if `from` is not the identity's key now, or `to` was
 * ever one of its keys (a key's place in the log says what it signed counts for).
 */
export async function move(log: KeyEvent[], from: Signer, to: Signer, keep: string[], at = Date.now()): Promise<Move> {
  const unsigned = moveBody(log, from.publicKey, to.publicKey, keep, at);
  const text = moveText(unsigned);
  const [sig, keySig] = await Promise.all([from.sign(text), to.sign(text)]);
  return { ...unsigned, sig: Buffer.from(sig).toString('hex'), keySig: Buffer.from(keySig).toString('hex') };
}

/** A move as yet unsigned (move): what both keys sign, on two devices where it is made between them (0454: Move…). */
export type UnsignedMove = Omit<Move, 'sig' | 'keySig'>;

/** The move of `log`'s identity from `from` (its key now) to `to`, unsigned; refused as move refuses it. */
export function moveBody(log: KeyEvent[], from: string, to: string, keep: string[], at = Date.now()): UnsignedMove {
  const state = resolve(log);
  if (!state) throw new Error('Not an identity');
  if (state.disputed) throw new Error('This identity is in dispute: two different changes were made to it');
  if (from !== state.current) throw new Error("This is not the identity's key as it is now");
  if (!identityKey.safeParse(to).success) throw new Error('Not a key');
  if (state.events.some((e) => e.key === to)) throw new Error('That key was this identity’s before');
  const last = state.events[state.events.length - 1]!;
  return { v: 1, t: 'mov', id: state.id, seq: last.t === 'icp' ? 1 : last.seq + 1, prior: eventHash(last), from, key: to, next: last.next, keep: keptKeys(keep), at };
}

/** What a move's two keys sign. */
export const moveText = (m: UnsignedMove): Buffer => Buffer.from(body(m));

const inception = z.object({ v: z.literal(1), t: z.literal('icp'), key: identityKey, next: hexKey, at: z.int().nonnegative(), backup: hexKey.optional(), sig: signature });
const rotation = inception.extend({ t: z.literal('rot'), key: hexKey, id: hexKey, seq: z.int().min(1), prior: hexKey, keep: sortedUnique(hexKey) });
// A move keeps the recovery key's commitment, and so names no backup key of its own.
const moved = rotation.omit({ backup: true }).extend({ t: z.literal('mov'), key: identityKey, from: identityKey, keySig: signature });

/** An event as it travels (0163): of a kind known, signed by the key it names (a move, by the key it leaves too). A trustee rotation (`trot`, before 0078) is none. */
export const keyEvent = z.discriminatedUnion('t', [inception, rotation, moved])
  .refine((e) => {
    if (e.t === 'mov') {
      const { sig, keySig, ...rest } = e;
      const text = Buffer.from(body(rest));
      return verifyHex(rest.from, text, sig) && verifyHex(rest.key, text, keySig);
    }
    const { sig, ...rest } = e;
    return verifyHex(rest.key, Buffer.from(body(rest)), sig);
  });

/** An event from elsewhere, checked for shape and signature; null if it is not one. */
export const readEvent = (v: unknown): KeyEvent | null => parsed(keyEvent, v);

export interface IdentityState {
  id: string;
  /** The log, in order, as far as it is known without a gap. */
  events: KeyEvent[];
  /** The identity's key now. */
  current: string;
  /**
   * Two different events at one place: until a recovery settles it, nothing its keys vouch for or revoke counts, but a
   * device either side keeps (`contested`, their `keep` lists) still counts (0712, 3.3).
   */
  disputed: boolean;
  /** In dispute, the changes made at the place it forks (after `events`); none otherwise. */
  contested?: (Rotation | Move)[];
}

/**
 * An identity's log from whatever events are known of it (any order, any
 * repeats, others' mixed in): followed from the inception as far as each next
 * event is known. `id`: which identity, if the events are of several; else the
 * one inception among them.
 */
export function resolve(events: KeyEvent[], id?: string): IdentityState | null {
  const icp = events.find((e): e is Inception => e.t === 'icp' && (!id || identityId(e) === id));
  if (!icp) return null;
  const which = identityId(icp);
  const changes = events.filter((e): e is Rotation | Move => e.t !== 'icp' && e.id === which);
  return follow(icp, which, (prior) => changes.filter((r) => r.prior === prior));
}

/**
 * Every identity's log from whatever events are known, by ID: each as resolve
 * makes it (the first inception of each ID, followed as far as each next event
 * is known), with each event hashed once. Not each identity sought among all
 * the events again (0066): thousands of identities, which anyone can make, would
 * cost as many times thousands of hashes.
 */
export function resolveAll(events: KeyEvent[]): Map<string, IdentityState> {
  const inceptions = new Map<string, Inception>();
  const after = new Map<string, (Rotation | Move)[]>();
  for (const e of events) {
    if (e.t === 'icp') {
      const id = identityId(e);
      if (!inceptions.has(id)) inceptions.set(id, e);
    } else {
      const same = after.get(e.prior);
      if (same) same.push(e);
      else after.set(e.prior, [e]);
    }
  }
  const out = new Map<string, IdentityState>();
  for (const [id, icp] of inceptions) out.set(id, follow(icp, id, (prior) => after.get(prior) ?? []));
  return out;
}

/**
 * An identity's log from its inception, as far as each next event is known: `after`, the rotations and moves naming an
 * event as the one before them. At one place a rotation (by the recovery key) is taken over any move (by the key it
 * replaces, which a thief may hold too); two of the same kind there leave the identity in dispute.
 */
function follow(icp: Inception, which: string, after: (prior: string) => (Rotation | Move)[]): IdentityState {
  const chain: KeyEvent[] = [icp];
  // Every key the chain has had, so a move back to one is told at once, not by reading the chain again (0702, low).
  const keys = new Set([icp.key]);
  // The hashes the last event in the chain is known by: one, or a change's twins (below).
  let priors = [eventHash(icp)];
  for (;;) {
    const last = chain[chain.length - 1]!;
    const seq = last.t === 'icp' ? 1 : last.seq + 1;
    const rotations = new Map<string, Rotation>();
    const moves = new Map<string, Move>();
    for (const prior of priors) {
      for (const r of after(prior)) {
        if (r.id !== which || r.seq !== seq) continue;
        if (r.t === 'rot' && nextDigest(r.key) === last.next) rotations.set(eventHash(r), r);
        if (r.t === 'mov' && r.from === last.key && r.next === last.next && !keys.has(r.key)) moves.set(eventHash(r), r);
      }
    }
    // Twins (0473, L3): one change signed twice (a retry, a key whose signatures differ each time, as P-256's do) is
    // one change, by the first of its hashes; what follows any of them follows it.
    const twins = new Map<string, { event: Rotation | Move; hashes: string[] }>();
    for (const [hash, r] of [...(rotations.size ? rotations : moves)].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
      const same = twins.get(body(r));
      if (same) same.hashes.push(hash);
      else twins.set(body(r), { event: r, hashes: [hash] });
    }
    const next = new Map([...twins.values()].map((t) => [t.hashes[0]!, t.event]));
    const candidates = [...next.values()];
    // Two moves: the one the recovery key has been used after since (0473, H1). A move keeps the recovery key's
    // commitment, so a rotation further down one branch is that key's word for the branch, which no one holding only
    // the key moved from can give; and a recovery made after the person's own move then takes the identity back,
    // even where the device recovering never saw the other move.
    const recovered = !rotations.size && candidates.length > 1 ? candidates.filter((m) => rotatedBelow(m as Move, twins.get(body(m))!.hashes, which, after)) : [];
    // Two of a kind otherwise: a dispute, until a recovery (0702: no witnesses; the holder stops a move it never made).
    const r = candidates.length > 1 ? (recovered.length === 1 ? recovered[0] : undefined) : candidates[0];
    if (next.size > 1 && !r) return { id: which, events: chain, current: last.key, disputed: true, contested: candidates };
    if (!r) return { id: which, events: chain, current: last.key, disputed: false };
    chain.push(r);
    keys.add(r.key);
    priors = twins.get(body(r))!.hashes;
  }
}

/** At most this many events looked at below a move for a rotation (rotatedBelow): more is no log of a person's. */
const BELOW_MOST = 10_000;

/**
 * Whether the recovery key was used below `move`: a rotation by the key its commitment names, after it and any moves
 * that follow it (each keeping that commitment). Moves are signed by the identity's key, so only a holder of it makes a
 * branch longer; looking stops at BELOW_MOST events, as no person moves their identity so often.
 */
function rotatedBelow(move: Move, hashes: string[], which: string, after: (prior: string) => (Rotation | Move)[]): boolean {
  // From each of the move's twins (0702, low): a recovery made after one signing of it is made after it.
  const waiting: [KeyEvent, string][] = hashes.map((h) => [move, h]);
  const seen = new Set<string>();
  while (waiting.length && seen.size < BELOW_MOST) {
    const [e, hash] = waiting.pop()!;
    if (seen.has(hash)) continue;
    seen.add(hash);
    const seq = e.t === 'icp' ? 1 : e.seq + 1;
    for (const r of after(hash)) {
      if (r.id !== which || r.seq !== seq) continue;
      if (r.t === 'rot' && nextDigest(r.key) === e.next) return true;
      if (r.t === 'mov' && r.from === e.key && r.next === e.next) waiting.push([r, eventHash(r)]);
    }
  }
  return false;
}

/**
 * Whether what `signer` (one of the identity's keys) vouched for, `subject` (a
 * signing key), counts: the signer is the identity's key now, or an earlier one
 * whose every later rotation or move lists the subject, a rotation's word
 * standing over the moves before it (0801); in dispute, and one of the changes
 * either side made lists it too (0712).
 */
export function vouchCounts(state: IdentityState, signer: string, subject: string): boolean {
  const at = state.events.findIndex((e) => e.key === signer);
  if (at < 0) return false;
  // From the last rotation after it, if any: the recovery key's word on which keys are still the person's (0801). A move
  // before it, made by whoever held the identity's key (a thief), cannot take from the person a key the recovery kept.
  let from = at + 1;
  for (let i = state.events.length - 1; i > at; i--) {
    if (state.events[i]!.t === 'rot') {
      from = i;
      break;
    }
  }
  if (!state.events.slice(from).every((e) => e.t !== 'icp' && e.keep.includes(subject))) return false;
  // In dispute (0712, 3.3): only a device either side's change keeps, as its person's before the fork; no vouch since,
  // by a key either side holds, adds one.
  return !state.disputed || !!state.contested?.some((e) => e.keep.includes(subject));
}

/**
 * Whether `key` is the identity's key now, with no dispute: what signs a handover of a workspace by its owner's own act
 * (0979). An earlier key does not: whoever holds a key the identity moved or recovered from is not the person now.
 */
export const keyNow = (state: IdentityState, key: string): boolean => !state.disputed && state.current === key;

/**
 * Whether a revocation of `subject` signed by `signer` counts: by the identity's
 * key now, always; by an earlier key, only for a key that it or a key before it
 * vouched for (`vouchedBy`: the identity's keys that vouched for the subject), and
 * unless a later rotation lists the subject as still the person's (that rotation
 * is the later word). So a key no longer the identity's, in whoever's hands,
 * cannot revoke a key vouched for after it was replaced (0453, H1).
 */
export function revocationCounts(state: IdentityState, signer: string, subject: string, vouchedBy: readonly string[]): boolean {
  if (state.disputed) return false;
  const at = state.events.findIndex((e) => e.key === signer);
  if (at < 0) return false;
  if (at === state.events.length - 1) return true;
  if (!vouchedBy.some((k) => { const i = state.events.findIndex((e) => e.key === k); return i >= 0 && i <= at; })) return false;
  return !state.events.slice(at + 1).some((e) => e.t !== 'icp' && e.keep.includes(subject));
}

/**
 * Every key an identity ever had, on any branch of its log that its keys signed (the audit of 27 December): one a
 * recovery outweighed too (a move it had not heard of). It only grows as events come, so what the log relies on of
 * whose a device was (log.ts, statedEver) is never taken back: an operation placed by a device stated under a key a
 * later recovery passed over stopped every device's reading of the log there, for good.
 */
export function keysEver(events: readonly KeyEvent[], id: string): Set<string> {
  const icp = events.find((e): e is Inception => e.t === 'icp' && identityId(e) === id);
  const keys = new Set<string>();
  if (!icp) return keys;
  keys.add(icp.key);
  const after = new Map<string, (Rotation | Move)[]>();
  for (const e of events) if (e.t !== 'icp' && e.id === id) after.set(e.prior, [...(after.get(e.prior) ?? []), e]);
  for (const todo: KeyEvent[] = [icp]; todo.length;) {
    const last = todo.pop()!;
    const seq = last.t === 'icp' ? 1 : last.seq + 1;
    for (const r of after.get(eventHash(last)) ?? []) {
      if (r.seq !== seq || !(r.t === 'rot' ? nextDigest(r.key) === last.next : r.from === last.key && r.next === last.next)) continue;
      keys.add(r.key);
      todo.push(r);
    }
  }
  return keys;
}
