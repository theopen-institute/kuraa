// Who holds your identity's key among your devices (docs/decisions/0454, 0611): a device asking to be vouched for by
// its holder, and keeping its answer; the identity moved to another device of yours (Move…), each half; taken from the
// server that kept it; a log your devices say goes on from the one kept here, taken in, and whatever this device had
// of the key let go of; kept here and nowhere else. person.ts keeps the identity itself (personOwn: its writing, the
// recovery key's next file), the vouch kept here (vouchedFile, vouchedHere), and personAt's acts, which call these.
// Split out of person.ts (0613).
import { copyFile, rm } from 'node:fs/promises';
import crypto from 'hypercore-crypto';
import { move, moveBody, moveText, readEvent, resolve, rotate, type KeyEvent, type Move, type UnsignedMove } from './kel.js';
import { edSigner } from './keyKinds.js';
import { isIdentityKey, logGoesOn, readVouched } from './approvals.js';
import { keyFromSecret, writePrivate, type KeyPair } from '../keys.js';
import { systemKeyStore } from '../credentials.js';
import { SIGNING, writePair } from '../storedKeys.js';
import { isHexKey } from './shapes.js';
import {
  holdsIdentity, identityHome, identityInHand, identityKey, identityKeyOf, personFile, personOwn as own, readPerson, recoveryFile, signingFile, signingKey,
  vouchedFile, vouchedHere, vouchFor, type Person,
} from './person.js';

// A device vouched for by your identity's holder (0454) ---------------------------
//
// One place holds your identity; another device of yours shows three words (a `kuraa-device:` request with its
// signing key and its name), the holder types them and answers with its vouch for that key and your settings' workspace.
// The device keeps the identity's public half (person.json: name, ID, log) and the vouch (vouched.json), which it
// says in each workspace as a seat says its own (0170); it signs nothing as the identity.

/** A device's request to be vouched for, as its words carry it: its signing key and what it is called. */
export function deviceRequest(signing: string, name: string): string {
  if (!isHexKey(signing)) throw new Error('Not a key');
  return `kuraa-device:${Buffer.from(JSON.stringify({ signing, name: name.slice(0, 200) })).toString('base64url')}`;
}

/** A device's request (deviceRequest), read; refused where it is not one. */
export function readDeviceRequest(line: string): { signing: string; name: string } {
  const m = /^kuraa-device:([A-Za-z0-9_-]+)$/.exec(line.trim());
  const v = ((): { signing?: unknown; name?: unknown } | null => {
    try {
      return m ? (JSON.parse(Buffer.from(m[1]!, 'base64url').toString('utf8')) as { signing?: unknown; name?: unknown }) : null;
    } catch {
      return null;
    }
  })();
  if (!v || !isHexKey(v.signing) || typeof v.name !== 'string') throw new Error('Not a device’s request');
  return { signing: v.signing, name: v.name.slice(0, 200) };
}

/**
 * The signing key a device asks to be vouched for with (0454): its own, where no identity is kept here; else one made
 * for the request, taken up only once vouched for (keepVouched), so no key is vouched for by two identities (whose
 * would be no one's) and a request never answered changes nothing.
 */
export async function requestKey(file = personFile()): Promise<{ key: KeyPair; pending: boolean; file: string }> {
  if (await readPerson(file)) return { key: crypto.keyPair(), pending: true, file };
  return { key: await signingKey(signingFile(file)), pending: false, file };
}

/**
 * Keep here what the holder answered a device's request with (0454): its vouch for the key asked with (requestKey),
 * checked, and the identity's public half. Another identity kept here is put aside (person.json.replaced-<time>), as
 * importing one did; this one held here is refused (it would let go of its key).
 */
export async function keepVouched(v: unknown, asked: { key: KeyPair; pending: boolean; file?: string }, file = asked.file ?? personFile()): Promise<Person> {
  const vouched = readVouched(v, asked.key.publicKey.toString('hex'));
  if (!vouched) throw new Error('That answer does not vouch for this device’s key');
  const now = await readPerson(file);
  if (now && holdsIdentity(now) && now.id === vouched.id) throw new Error('Your identity is held on this device already');
  if (now && now.id !== vouched.id) {
    await copyFile(file, `${file}.replaced-${Date.now()}`);
    await own.aside(recoveryFile(file));
  }
  const state = resolve(vouched.events)!;
  const p: Person = { name: vouched.name, id: vouched.id, events: state.events, publicKey: Buffer.from(state.current, 'hex'), secretKey: null };
  // The key asked with, this device's from now on; its vouch beside it; then the identity, which says it is done.
  if (asked.pending) await writePair(signingFile(file), asked.key, SIGNING);
  await writePrivate(vouchedFile(file), JSON.stringify(vouched));
  if (!now || now.id !== vouched.id || now.events.length < state.events.length) await own.write(file, p);
  return (await readPerson(file)) ?? p;
}

// Your identity moved to another device of yours (0454: Move…) ---------------------------
//
// The device to become the holder shows words: a `kuraa-move:` request, with a new identity key made there, its signing
// key and its name. The holder types them and answers with the move to that key, signed by the identity's key now, and
// the log it goes on from; the new holder signs it too, keeps its key and the log with the move, and answers with the
// event; the old holder takes it in and goes on as a device vouched for. Whatever it still had of the key, or any copy
// of it anywhere, is worth nothing from then on. A device that sees the move in a workspace does the same (adoptLog).

/** A device's request to keep your identity (moveRequest): the key made for it, its signing key, its name. */
export interface MoveRequest {
  key: string;
  signing: string;
  name: string;
}

export function moveRequest(r: MoveRequest): string {
  return `kuraa-move:${Buffer.from(JSON.stringify({ key: r.key, signing: r.signing, name: r.name.slice(0, 200) })).toString('base64url')}`;
}

/** A move request, read; refused where it is not one. */
export function readMoveRequest(line: string): MoveRequest {
  const m = /^kuraa-move:([A-Za-z0-9_-]+)$/.exec(line.trim());
  const v = ((): Partial<Record<keyof MoveRequest, unknown>> | null => {
    try {
      return m ? (JSON.parse(Buffer.from(m[1]!, 'base64url').toString('utf8')) as Partial<Record<keyof MoveRequest, unknown>>) : null;
    } catch {
      return null;
    }
  })();
  if (!v || typeof v.key !== 'string' || !isIdentityKey(v.key) || !isHexKey(v.signing) || typeof v.name !== 'string') {
    throw new Error('Not a device’s request to keep your identity');
  }
  return { key: v.key, signing: v.signing, name: v.name.slice(0, 200) };
}

/** What the holder answers a move request with: the move, signed by the identity's key now, and the log it goes on from. */
export interface MoveOffer {
  move: UnsignedMove & { sig: string };
  events: KeyEvent[];
}

/** The holder's half of a move to `to` (0454), keeping `keep` as your signing keys. */
export function moveOffer(p: Person, to: string, keep: string[]): MoveOffer {
  const unsigned = moveBody(p.events, p.publicKey.toString('hex'), to, keep);
  return { move: { ...unsigned, sig: crypto.sign(moveText(unsigned), identityKeyOf(p).secretKey).toString('hex') }, events: p.events };
}

/**
 * Where your identity may be moved to this device: one that keeps its public half only (a device vouched for), and
 * somewhere to keep its key (a key store, or the file in development). The key it would move to, made now.
 */
export async function moveHere(file = personFile()): Promise<{ key: KeyPair; person: Person; file: string }> {
  const person = await readPerson(file);
  if (!person) throw new Error('You are not signed in on this device: sign in first, then move your identity here');
  if (holdsIdentity(person)) throw new Error('Your identity is kept on this device already');
  if (identityHome(file) === 'memory') throw new Error('This device has no key store to keep your identity in: keep it where it is, and paste its line here when it is asked for');
  return { key: crypto.keyPair(), person, file };
}

/** The new holder's half (0454): the holder's move (moveOffer) signed with the key made here (moveHere), and kept. The event, for the holder. */
export async function takeMove(given: unknown, key: KeyPair, file = personFile()): Promise<Move> {
  const g = given as Partial<MoveOffer> | null;
  const events = Array.isArray(g?.events) ? g.events.map(readEvent) : [];
  if (!events.length || events.some((e) => !e)) throw new Error('That is not your identity’s log');
  const now = await readPerson(file);
  if (!now) throw new Error('You are not signed in on this device');
  const state = resolve(events as KeyEvent[]);
  if (!state || state.id !== now.id || !logGoesOn(state.events, now.events)) throw new Error('That move is not of your identity as this device knows it');
  const m = g?.move as (Partial<Move> & { sig?: unknown }) | undefined;
  const pub = key.publicKey.toString('hex');
  if (!m || m.t !== 'mov' || m.key !== pub || typeof m.sig !== 'string') throw new Error('That move is not to the key this device made for it');
  const { sig, ...unsigned } = m;
  const event = readEvent({ ...m, keySig: crypto.sign(moveText(unsigned as UnsignedMove), key.secretKey).toString('hex') });
  void sig;
  if (!event || event.t !== 'mov') throw new Error('That move is not signed by your identity’s key');
  const after = resolve([...state.events, event]);
  if (!after || after.disputed || after.current !== pub) throw new Error('That move does not follow your identity’s log');
  // Held here now: no longer a device vouched for by another (its own key vouched for by the key it keeps now, where
  // that is in the key store: write).
  await rm(vouchedFile(file), { force: true });
  await own.write(file, { name: now.name, id: now.id, events: after.events, publicKey: key.publicKey, secretKey: key.secretKey, only: true });
  return event;
}

/** The old holder's half (0454): the move as the new holder signed it (to `to`), taken in, and the key let go of here. */
export async function movedAway(given: unknown, to: string, file = personFile()): Promise<Person> {
  const p = await readPerson(file);
  if (!p) throw new Error('Your identity is not on this device');
  const event = readEvent(given);
  if (!event || event.t !== 'mov' || event.key !== to) throw new Error('That is not the move to the device asking');
  const after = resolve([...p.events, event]);
  if (!after || after.disputed || after.current !== to) throw new Error('That move does not follow your identity’s log');
  return letGo(p, after.events, file);
}

// Your identity taken back from the server that kept it (0611) ---------------------------
//
// A server keeping an identity in its control (its accounts) gives a device of its person's the key it holds, and the
// recovery key where it made the identity. The device rotates to that recovery key, committing to one made here, where
// the server had it, then moves the identity to a key made here: nothing the server kept is worth anything after, and
// the identity is kept here as one made here is (its new recovery key to save, as after a recovery).

/** What the server keeping an identity gives a device of its person's to take it (0611). */
export interface HeldGiven {
  events: unknown;
  /** The identity's key, and its recovery key where the server made the identity (secret halves, hex). */
  key: string;
  recovery: string | null;
}

/**
 * The identity taken from the server that kept it (0611), keeping `keep` as your signing keys: the events that take it
 * from the server's keys (a rotation, where it had the recovery key, and a move to a key made here), for the server.
 */
export async function takeFromServer(given: HeldGiven, keep: string[], file = personFile()): Promise<{ person: Person; events: KeyEvent[] }> {
  const now = await readPerson(file);
  if (!now) throw new Error('Sign in with your account first, then keep your identity on this device');
  if (holdsIdentity(now)) throw new Error('Your identity is kept on this device already');
  if (identityHome(file) === 'memory') throw new Error('This device has no key store to keep your identity in: keep it where it is');
  const events = Array.isArray(given.events) ? given.events.map(readEvent) : [];
  const state = events.length && !events.some((e) => !e) ? resolve(events as KeyEvent[]) : null;
  if (!state || state.disputed || state.id !== now.id || !logGoesOn(state.events, now.events)) throw new Error('That is not your identity as this device knows it');
  const held = keyFromSecret(given.key);
  if (!held || held.publicKey.toString('hex') !== state.current) throw new Error('That is not your identity’s key as the server keeps it');
  const to = crypto.keyPair();
  let log = state.events;
  let from = edSigner(held);
  let next: KeyPair | null = null;
  if (given.recovery !== null) {
    const recovery = keyFromSecret(given.recovery);
    if (!recovery) throw new Error('That is not your identity’s recovery key');
    next = crypto.keyPair();
    log = [...log, rotate(log, recovery, next, keep)];
    from = edSigner(recovery);
  }
  log = [...log, await move(log, from, edSigner(to), keep)];
  const p: Person = { name: now.name, id: now.id, events: log, publicKey: to.publicKey, secretKey: to.secretKey, only: true };
  // The next recovery key kept before the identity that commits to it (0453, M4), as a recovery keeps it.
  if (next) {
    await writePair(own.nextRecoveryFile(file), next, own.RECOVERY);
    await writePrivate(own.madeMarkFile(file), JSON.stringify({ next: own.lastNext(p) }));
  }
  // Held here now: no longer a device vouched for by another.
  await rm(vouchedFile(file), { force: true });
  await own.write(file, p);
  if (next) await own.takeNextRecovery(file);
  return { person: p, events: log.slice(state.events.length) };
}

/**
 * A log that goes on from the one kept here, as your devices say it (0454): a move to another device, or a recovery
 * made on one. Taken in; where the identity's key is another now, whatever this device had of it let go of, as the
 * old holder does. Null where it does not go on from this one (another identity's, a dispute, nothing new).
 */
export async function adoptLog(events: KeyEvent[], file = personFile()): Promise<Person | null> {
  const p = await readPerson(file);
  const state = resolve(events);
  if (!p || !state || state.disputed || state.id !== p.id || state.events.length <= p.events.length || !logGoesOn(state.events, p.events)) return null;
  return letGo(p, state.events, file);
}

/**
 * The identity's log `events` kept here, its key no longer this device's: first this device's own signing key vouched
 * for by the key it had (a vouch that counts while the identity keeps the signing key, kel.ts: vouchCounts), then its
 * public half written, and its secret half taken out of the key store and memory.
 */
async function letGo(p: Person, events: KeyEvent[], file: string): Promise<Person> {
  const state = resolve(events)!;
  const was = p.publicKey.toString('hex');
  // Its own vouch is kept already where the key is in the key store (0578: vouchOwn), so none is asked for here; where
  // the key is in hand, one is made with it.
  const inHand = identityInHand(p);
  if (inHand && state.current !== was && !(await vouchedHere(file))) {
    const signing = (await signingKey(signingFile(file))).publicKey.toString('hex');
    await writePrivate(vouchedFile(file), JSON.stringify(vouchFor({ ...p, secretKey: inHand.secretKey }, signing)));
  }
  const same = state.current === was;
  const q: Person = { name: p.name, id: p.id, events: state.events, publicKey: Buffer.from(state.current, 'hex'), secretKey: same ? p.secretKey : null, ...(same && p.inStore ? { inStore: p.inStore } : {}) };
  const before = await own.keptAt(file);
  await own.write(file, q);
  if (!same) {
    if (typeof before?.keyStore === 'string') await systemKeyStore()?.store.remove(before.keyStore).catch(() => undefined);
    own.heldHere.delete(was);
  }
  return q;
}

/**
 * Your identity kept on this device and nowhere else (0454: existing identities, copied to several devices before):
 * moved to a key made here, keeping `keep` as your signing keys, so any copy anywhere is worth nothing, and the
 * devices that had one let it go as they see the move (adoptLog).
 */
export async function keepOnlyHere(keep: string[], file = personFile()): Promise<Person> {
  const p = await readPerson(file);
  if (!p) throw new Error('Your identity is not on this device');
  if (identityHome(file) === 'memory') throw new Error('This device has no key store to keep your identity in');
  const from = await identityKey(p);
  const to = crypto.keyPair();
  const event = await move(p.events, edSigner(from), edSigner(to), keep);
  const q: Person = { name: p.name, id: p.id, events: [...p.events, event], publicKey: to.publicKey, secretKey: to.secretKey, only: true };
  await own.write(file, q);
  own.heldHere.delete(p.publicKey.toString('hex'));
  return q;
}
