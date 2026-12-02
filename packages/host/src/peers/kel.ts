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
//   the key it reveals, so only whoever holds the recovery key can make one: a
//   stolen identity key cannot. (Pre-rotation, as KERI does it.)
//
// What an identity's key signs (vouching for a computer's signing key, revoking
// one) counts as the identity's while that key is its key; after a rotation,
// what an earlier key vouched for counts only if every later rotation lists it
// (its cutoff: the same on every device, unlike "from when a device hears of
// it"). Two different events at the same place in one identity's log (only a
// leaked recovery key could make that so) leave the identity in dispute, and
// nothing its keys sign counts.
import { createHash } from 'node:crypto';
import crypto from 'hypercore-crypto';
import { z } from 'zod';
import type { KeyPair } from '../keys.js';
import { hexKey, parsed, signature, sortedUnique } from './shapes.js';

export interface Inception {
  v: 1;
  t: 'icp';
  /** The identity's first key, hex. */
  key: string;
  /** The hash of the key that may replace it (nextDigest). */
  next: string;
  /** When it was made (ms); 0 for an identity made from a key kept before identities had logs. */
  at: number;
  /** `key`'s signature over the rest, hex. */
  sig: string;
}

export interface Rotation {
  v: 1;
  t: 'rot';
  /** The identity it changes. */
  id: string;
  /** Its place in the log: the inception is 0. */
  seq: number;
  /** The hash of the event before it (eventHash). */
  prior: string;
  /** The key it reveals: the one the event before committed to. From now on, the identity's key. */
  key: string;
  /** The hash of the key that may replace this one. */
  next: string;
  /** The signing keys that are still the person's: what earlier keys vouched for counts only if listed here. Sorted. */
  keep: string[];
  at: number;
  /** `key`'s signature over the rest, hex. */
  sig: string;
}

export type KeyEvent = Inception | Rotation;

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

type Unsigned = Omit<Inception, 'sig'> | Omit<Rotation, 'sig'>;

function body(e: Unsigned): string {
  if (e.t === 'icp') return ['kuraa-identity', e.v, e.t, e.key, e.next, e.at].join('\0');
  return ['kuraa-identity', e.v, e.t, e.id, e.seq, e.prior, e.key, e.next, e.keep.join(','), e.at].join('\0');
}

/** The hash a key is committed to by, before it is revealed. */
export const nextDigest = (key: string) => sha256(`kuraa-next\0${key}`);

/** An event's hash, signature and all: what the event after it names as `prior`. */
export const eventHash = (e: KeyEvent) => sha256(`${body(e)}\0${e.sig}`);

/** An identity's ID: the hash of its inception. */
export const identityId = (icp: Inception) => sha256(`kuraa-identity-id\0${body(icp)}`);

/** The identity an event is of. */
export const eventIdentity = (e: KeyEvent) => (e.t === 'icp' ? identityId(e) : e.id);

const signed = <T extends KeyEvent>(e: Omit<T, 'sig'>, key: KeyPair): T =>
  ({ ...e, sig: crypto.sign(Buffer.from(body(e as Unsigned)), key.secretKey).toString('hex') }) as T;

/** A new identity's first event: `key` is its key, `recovery` the one that may replace it (kept apart). */
export function incept(key: KeyPair, recovery: { publicKey: Buffer }, at = Date.now()): Inception {
  return signed<Inception>({ v: 1, t: 'icp', key: key.publicKey.toString('hex'), next: nextDigest(recovery.publicKey.toString('hex')), at }, key);
}

/**
 * Replace an identity's key with its recovery key (`recovery`, which becomes its
 * key), committing to `nextRecovery`, keeping `keep` as the person's signing
 * keys. Refused if `recovery` is not the key the log's last event committed to.
 */
export function rotate(log: KeyEvent[], recovery: KeyPair, nextRecovery: { publicKey: Buffer }, keep: string[], at = Date.now()): Rotation {
  const state = resolve(log);
  if (!state) throw new Error('Not an identity');
  if (state.disputed) throw new Error('This identity is in dispute: two different changes were made to it');
  const last = state.events[state.events.length - 1]!;
  const key = recovery.publicKey.toString('hex');
  if (nextDigest(key) !== last.next) throw new Error('This is not the recovery key for this identity as it is now');
  const clean = [...new Set(keep)].filter((k) => hexKey.safeParse(k).success).sort();
  return signed<Rotation>({ v: 1, t: 'rot', id: state.id, seq: last.t === 'icp' ? 1 : last.seq + 1, prior: eventHash(last), key, next: nextDigest(nextRecovery.publicKey.toString('hex')), keep: clean, at }, recovery);
}

const inception = z.object({ v: z.literal(1), t: z.literal('icp'), key: hexKey, next: hexKey, at: z.int().nonnegative(), sig: signature });
const rotation = inception.extend({ t: z.literal('rot'), id: hexKey, seq: z.int().min(1), prior: hexKey, keep: sortedUnique(hexKey) });

/** An event as it travels (0163): of a kind known, signed by the key it names. A trustee rotation (`trot`, before 0078) is none. */
export const keyEvent = z.discriminatedUnion('t', [inception, rotation])
  .refine(({ sig, ...rest }) => crypto.verify(Buffer.from(body(rest)), Buffer.from(sig, 'hex'), Buffer.from(rest.key, 'hex')));

/** An event from elsewhere, checked for shape and signature; null if it is not one. */
export const readEvent = (v: unknown): KeyEvent | null => parsed(keyEvent, v);

export interface IdentityState {
  id: string;
  /** The log, in order, as far as it is known without a gap. */
  events: KeyEvent[];
  /** The identity's key now. */
  current: string;
  /** Two different events at one place: nothing its keys sign counts. */
  disputed: boolean;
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
  const rotations = events.filter((e): e is Rotation => e.t === 'rot' && e.id === which);
  return follow(icp, which, (prior) => rotations.filter((r) => r.prior === prior));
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
  const after = new Map<string, Rotation[]>();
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

/** An identity's log from its inception, as far as each next event is known: `after`, the rotations naming an event as the one before them. */
function follow(icp: Inception, which: string, after: (prior: string) => Rotation[]): IdentityState {
  const chain: KeyEvent[] = [icp];
  for (;;) {
    const last = chain[chain.length - 1]!;
    const seq = last.t === 'icp' ? 1 : last.seq + 1;
    const prior = eventHash(last);
    const next = new Map<string, Rotation>();
    for (const r of after(prior)) if (r.id === which && r.seq === seq && nextDigest(r.key) === last.next) next.set(eventHash(r), r);
    if (next.size > 1) return { id: which, events: chain, current: last.key, disputed: true };
    const r = [...next.values()][0];
    if (!r) return { id: which, events: chain, current: last.key, disputed: false };
    chain.push(r);
  }
}

/**
 * Whether what `signer` (one of the identity's keys) vouched for, `subject` (a
 * signing key), counts: the signer is the identity's key now, or an earlier one
 * whose every later rotation lists the subject.
 */
export function vouchCounts(state: IdentityState, signer: string, subject: string): boolean {
  if (state.disputed) return false;
  const at = state.events.findIndex((e) => e.key === signer);
  if (at < 0) return false;
  return state.events.slice(at + 1).every((e) => e.t !== 'icp' && e.keep.includes(subject));
}

/**
 * Whether a revocation of `subject` signed by `signer` counts: by the identity's
 * key now, always; by an earlier key, unless a later rotation lists the subject
 * as still the person's (that rotation is the later word).
 */
export function revocationCounts(state: IdentityState, signer: string, subject: string): boolean {
  if (state.disputed) return false;
  const at = state.events.findIndex((e) => e.key === signer);
  if (at < 0) return false;
  return !state.events.slice(at + 1).some((e) => e.t !== 'icp' && e.keep.includes(subject));
}
