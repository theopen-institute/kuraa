// Who holds your identity's key among your devices (docs/decisions/0454, 0611): a device asking to be vouched for by
// its holder, and keeping its answer; the identity moved to another device of yours (Move…), each half; taken from the
// server that kept it; a log your devices say goes on from the one kept here, taken in, and whatever this device had
// of the key let go of; a move this device never made, stopped. The holder keeps it alone (0702). person.ts keeps the
// identity itself (personOwn: its writing, the recovery key's next file), the vouch kept here (vouchedFile,
// vouchedHere) and the mark of a move this device never made (movedWithout); PersonKeys (personKeys.ts) binds these to a
// person's file. Split out of person.ts (0613).
import { copyFile, rm } from 'node:fs/promises';
import { readIfThere } from '../base/files.js';
import { dirname, join } from 'node:path';
import crypto from 'hypercore-crypto';
import { eventHash, move, moveBody, moveText, nextDigest, readEvent, resolve, type IdentityState, type KeyEvent, type Move, type UnsignedMove } from './kel.js';
import { edSigner } from './keyKinds.js';
import { isIdentityKey, logGoesOn, readVouched } from './approvals.js';
import { writePrivate, type SecretPair } from '../base/keys.js';
import { personStore } from '../base/personStore.js';
import { SIGNING, writePair } from '../storedKeys.js';
import { boxKeys, xwingKeys } from '../boxKey.js';
import { keepXwingNamed, readXwingStatement, xwingWord, xwingWordHolds } from './xwingNamed.js';
import { keptWord, keyToVouch, type KeptSaid } from './keptKey.js';
/** Named by the holder as it adds a device (0755): for http.ts, which reaches this module's own as the keys'. */
export { nameXwing } from './xwingNamed.js';
import { isHexKey } from './shapes.js';
import { lineOf, readLine } from './lines.js';
import { signHex, type SigningKey } from '../signer.js';
import { keepBackupXwing, nameBackupXwing } from './backupXwing.js';
import {
  declareAct, holdsIdentity, identityHome, sameLog, identityInHand, identityKey, identityKeyOf, movedWithout, movedWithoutFile, personFile, personOwn as own, readPerson, recoveryFile,
  signingFile, signingKey, vouchedFile, vouchedHere, vouchFor, type Person,
} from './person.js';
/** A move this device never made, kept beside the identity (person.ts, as personInfo says it): for self.ts, which reaches it here. */
export { movedWithout, movedWithoutFile };

// A device vouched for by your identity's holder (0454) ---------------------------
//
// One place holds your identity; another device of yours shows four words (a `kuraa-device:` request with its
// signing key and its name), the holder types them and answers with its vouch for that key and your settings' workspace.
// The device keeps the identity's public half (person.json: name, ID, log) and the vouch (vouched.json), which it
// says in each workspace as a server device says its own (0170); it signs nothing as the identity.

/** A device's request to be vouched for, as its words carry it: its signing key, its box key (0702), what it is called. */
export function deviceRequest(signing: string, name: string, box: string, xwing?: XwingAsked, kept?: KeptSaid): string {
  if (!isHexKey(signing) || !isHexKey(box)) throw new Error('Not a key');
  return lineOf('kuraa-device', {
    signing, box, name: name.slice(0, 200), ...(xwing ? { xwing: xwing.xwing, xwingProof: xwing.proof } : {}),
    ...(kept ? { kept: kept.signing, keptOf: kept.id, keptProof: kept.proof, ...(kept.xwing ? { keptXwingProof: kept.xwing.proof } : {}) } : {}),
  });
}

/** A device's request, read: its key, its name, and the key it has already where it said one. */
export interface DeviceAsking {
  signing: string;
  name: string;
  box: string;
  xwing?: XwingAsked;
  kept?: KeptSaid;
}

/** Which key to vouch for (1040, keptKey.ts): the one the device has already, unless it is among those `removed`. */
export const deviceToVouch = (r: DeviceAsking, person: string, removed: ReadonlySet<string>): DeviceAsking => keyToVouch(r, person, (key) => !removed.has(key));

/** A device's X-Wing key as it asks with it (0755): the key, and its word for it by the signing key it asks with. */
export interface XwingAsked {
  xwing: string;
  proof: string;
}

/**
 * A device's request (deviceRequest), read; refused where it is not one. Its X-Wing key (0755) only with its word for
 * it, which holds: one asking with none (its X-Wing key could not be read as it asked: requestKey) has it named later,
 * in an act on the holder.
 */
export function readDeviceRequest(line: string): DeviceAsking {
  const v = readLine(line, 'kuraa-device');
  if (!v || !isHexKey(v.signing) || !isHexKey(v.box) || typeof v.name !== 'string') throw new Error('Not a device’s request');
  const xwing = typeof v.xwing === 'string' && typeof v.xwingProof === 'string' && xwingWordHolds(v.signing, v.xwing, v.xwingProof) ? { xwing: v.xwing, proof: v.xwingProof } : undefined;
  // The key it has already (1040), where it says one: its word for the X-Wing key only where it holds.
  const keptXwing = typeof v.kept === 'string' && typeof v.xwing === 'string' && typeof v.keptXwingProof === 'string' && isHexKey(v.kept) && xwingWordHolds(v.kept, v.xwing, v.keptXwingProof)
    ? { xwing: { xwing: v.xwing, proof: v.keptXwingProof } } : {};
  const kept = typeof v.kept === 'string' && isHexKey(v.kept) && typeof v.keptOf === 'string' && typeof v.keptProof === 'string' ? { kept: { signing: v.kept, id: v.keptOf, proof: v.keptProof, ...keptXwing } } : {};
  return { signing: v.signing, name: v.name.slice(0, 200), box: v.box, ...(xwing ? { xwing } : {}), ...kept };
}

/**
 * Keep the statement naming this device's X-Wing key that the holder answered its request with (0755), where it is for
 * the key asked with and this device's X-Wing key; whether it was.
 */
export async function keepXwingAnswered(s: unknown, asked: AskedKey, file = asked.file ?? personFile()): Promise<boolean> {
  const named = readXwingStatement(s);
  if (!named || named.key !== asked.key.publicKey.toString('hex') || named.xwing !== asked.xwing?.xwing) return false;
  return keepXwingNamed(named, file);
}

/**
 * The signing key a device asks to be vouched for with (0454): its own, where no identity is kept here; else one made
 * for the request, taken up only once vouched for (keepVouched), so no key is vouched for by two identities (whose
 * would be no one's) and a request never answered changes nothing.
 */
/** A key asked with: one made for the request (`pending`, its secret here until it is kept), or this device's own. */
export type AskedKey = ({ key: SecretPair; pending: true } | { key: SigningKey; pending: false }) & {
  file?: string;
  box?: string;
  xwing?: XwingAsked;
  /** The key this device has already (1040), offered beside one made for the request: vouched for, it is kept. */
  kept?: { key: SigningKey; id: string; xwing?: XwingAsked };
};

/** What a device says of the key it has already as it asks (deviceRequest, a server's sign-in). */
export function keptSaid(asked: AskedKey): KeptSaid | undefined {
  // Its word for this request (keptWord): none where the request names no box key, and then the key made for it is vouched for.
  if (!asked.kept || !asked.box) return undefined;
  return { signing: asked.kept.key.publicKey.toString('hex'), id: asked.kept.id, proof: keptWord(asked.kept.key, asked.key.publicKey.toString('hex'), asked.box), ...(asked.kept.xwing ? { xwing: asked.kept.xwing } : {}) };
}

/**
 * The key an answer vouches for (1040): the one this device had already, where the answer is for it, and nothing of
 * the device changes; else the one asked with. What keepVouched and keepXwingAnswered are then given.
 */
export function keyAnswered(v: unknown, asked: AskedKey): AskedKey {
  const k = asked.kept;
  if (!k || !readVouched(v, k.key.publicKey.toString('hex'), asked.box)) return asked;
  const { kept: _kept, xwing: _made, ...rest } = asked;
  return { ...rest, key: k.key, pending: false, ...(k.xwing ? { xwing: k.xwing } : {}) };
}

export async function requestKey(file = personFile()): Promise<AskedKey & { file: string; box: string }> {
  const box = (await boxKeys(file)).publicKey.toString('hex');
  const here = await readPerson(file);
  const asked: AskedKey = here ? { key: crypto.keyPair(), pending: true } : { key: await signingKey(signingFile(file)), pending: false };
  // Its X-Wing key too (0755), with the word of the key it asks with, so the holder names it as it adds it.
  const xwing = (await xwingKeys(file).catch(() => null))?.publicKey.toString('hex');
  // The key it has, where the identity here vouched for it (1040): the same identity answering keeps it this device's.
  const vouched = here && !holdsIdentity(here) ? await vouchedHere(file) : null;
  const own = vouched && vouched.id === here!.id ? await signingKey(signingFile(file)) : null;
  const kept = own ? { kept: { key: own, id: here!.id, ...(xwing ? { xwing: { xwing, proof: xwingWord(own, xwing) } } : {}) } } : {};
  return { ...asked, file, box, ...(xwing ? { xwing: { xwing, proof: xwingWord(asked.key, xwing) } } : {}), ...kept };
}

/**
 * An answer to this device's request that is not for it to keep, now or later (it vouches for another key, or the
 * identity is held here): told apart from one that could not be kept just now (the key store locked, the disk full),
 * which is kept as the device next starts (vouchAnswer.ts, 1040).
 */
export class AnswerNotKept extends Error {
  override name = 'AnswerNotKept';
}

/**
 * Keep here what the holder answered a device's request with (0454): its vouch for the key asked with (requestKey),
 * checked, and the identity's public half. Another identity kept here is put aside (person.json.replaced-<time>), as
 * importing one did; this one held here is refused (it would let go of its key).
 */
export async function keepVouched(v: unknown, answeredFor: AskedKey, file = answeredFor.file ?? personFile()): Promise<Person> {
  const asked = keyAnswered(v, answeredFor);
  const vouched = readVouched(v, asked.key.publicKey.toString('hex'), asked.box);
  if (!vouched) throw new AnswerNotKept('That answer does not vouch for this device’s key');
  const now = await readPerson(file);
  if (now && holdsIdentity(now) && now.id === vouched.id) throw new AnswerNotKept('Your identity is held on this device already');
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
// event; the old holder takes it in and goes on as a device vouched for. Whatever it still had of the key is worth
// nothing from then on. A device that sees the move in a workspace does the same (adoptLog).

/** A device's request to keep your identity (moveRequest): the key made for it, its signing key, its name. */
export interface MoveRequest {
  key: string;
  signing: string;
  name: string;
}

export function moveRequest(r: MoveRequest): string {
  return lineOf('kuraa-move', { key: r.key, signing: r.signing, name: r.name.slice(0, 200) });
}

/** A move request, read; refused where it is not one. */
export function readMoveRequest(line: string): MoveRequest {
  const v = readLine(line, 'kuraa-move');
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

/**
 * The holder's half of a move to `to` (0454), keeping `keep` as your signing keys: written down here before it is given
 * out (0702, M6), so that, cut short and seen later in a workspace, it is known as this device's own.
 */
export async function moveOffer(p: Person, to: string, keep: string[], file = personFile()): Promise<MoveOffer> {
  const unsigned = moveBody(p.events, p.publicKey.toString('hex'), to, keep);
  const offer = { move: { ...unsigned, sig: signHex('identity', identityKeyOf(p), moveText(unsigned)) }, events: p.events };
  await writePrivate(movesMadeFile(file), JSON.stringify([...(await movesMade(file)).slice(-49), { prior: unsigned.prior, key: to, at: unsigned.at }]));
  return offer;
}

// Moves this device never made (0702, M6) ------------------------------------------------
//
// A move needs only the identity's key now. Where this device holds it (alone: 0702, never copied), a move from that key
// that it did not make (moveOffer writes down each it makes) was made with a key taken from it: it is not followed, its
// key is kept, and the person is told, who may stop it (stopMove): a move of this device's own at the same place, so the
// two stand as a dispute and nothing either key signs counts, until the person recovers the identity with their
// recovery key, which outweighs any move.

/** The moves this device made from its identity's key, last 50: where each went on from, and the key it went to. */
export function movesMadeFile(person = personFile()): string {
  return join(dirname(person), 'moves-made.json');
}

/**
 * A move to a server's account begun and not known finished (0702, M9): the server's move, this device's offer and where
 * it goes, kept before the server is asked to finish it, so that an answer lost is asked for again (the server gives the
 * same move back) and this device never holds on beside the server.
 */
export interface MoveInPending { server: string; id: string; key: string; email: string; offer: unknown }

export function moveInPendingFile(person = personFile()): string {
  return join(dirname(person), 'move-in.json');
}

export async function moveInPending(file = personFile()): Promise<MoveInPending | null> {
  // None only where none is kept (0832): one that cannot be read is thrown, never a fresh move begun over it.
  const text = await readIfThere(moveInPendingFile(file));
  const m = (text === null ? null : JSON.parse(text)) as Partial<MoveInPending> | null;
  return m && typeof m.server === 'string' && typeof m.id === 'string' && typeof m.key === 'string' && typeof m.email === 'string' && m.offer ? (m as MoveInPending) : null;
}

export async function keepMoveInPending(m: MoveInPending | null, file = personFile()): Promise<void> {
  if (m) await writePrivate(moveInPendingFile(file), JSON.stringify(m));
  else await rm(moveInPendingFile(file), { force: true });
}

/** A list kept in a file; none where there is none. One that cannot be read is thrown, never taken for none (0832). */
async function listIn(f: string): Promise<unknown[]> {
  const text = await readIfThere(f);
  if (text === null) return [];
  const v: unknown = JSON.parse(text);
  if (!Array.isArray(v)) throw new Error(`${f} is not a list`);
  return v;
}

async function movesMade(file: string): Promise<{ prior: string; key: string; at: number }[]> {
  return (await listIn(movesMadeFile(file))).filter((m): m is { prior: string; key: string; at: number } => {
    const o = m as Record<string, unknown> | null;
    return !!o && typeof o.prior === 'string' && typeof o.key === 'string' && typeof o.at === 'number';
  });
}

/**
 * The move in `events` that takes the identity from this device's key, where this device holds it and never made that
 * move; null where there is none, or it is this device's own.
 */
export async function moveNotMadeHere(events: KeyEvent[], file = personFile()): Promise<Move | null> {
  const p = await readPerson(file);
  if (!p || !holdsIdentity(p)) return null;
  const own = p.publicKey.toString('hex');
  const id = p.id;
  // A move that goes on from the log kept here, by this device's key; a dispute there too (another change beside it).
  const prior = resolve(p.events)?.events.at(-1);
  if (!prior) return null;
  // Recovered since, by the recovery key (a rotation outweighs any move): followed, whatever moves were made.
  if (resolve(events, id)?.events.slice(p.events.length).some((e) => e.t === 'rot')) return null;
  const from = eventHash(prior);
  const after = events.filter((e): e is Move => e.t === 'mov' && e.id === id && e.from === own && e.prior === from);
  const made = await movesMade(file);
  return after.find((m) => !made.some((x) => x.prior === m.prior && x.key === m.key)) ?? null;
}

/**
 * A move this device never made, stopped (0702, M6): a move of its own at the same place, to a key made here, so the two
 * are a dispute everywhere and the one who took the key acts as no one. The identity, frozen so, is the person's again
 * by their recovery key. Keeping `keep` as your signing keys.
 */
export async function stopMove(keep: string[], file = personFile()): Promise<Person> {
  if (!(await movedWithout(file))) throw new Error('No move of your identity was made without this device');
  const p = await readPerson(file);
  if (!p) throw new Error('Your identity is not on this device');
  if (identityHome(file) === 'memory') throw new Error('This device has no key store to keep your identity in');
  // The key it moves to, made first: the act declared with it before the identity's key is read (0743, step 5).
  const to = crypto.keyPair();
  declareAct({ t: 'move', name: 'a new key on this device', key: to.publicKey.toString('hex') });
  const from = await identityKey(p);
  const event = await move(p.events, edSigner(from), edSigner(to), keep);
  const q: Person = { name: p.name, id: p.id, events: [...p.events, event], publicKey: to.publicKey, secretKey: to.secretKey };
  await own.write(file, q);
  personStore().held.delete(p.publicKey.toString('hex'));
  // The move made without this device stands beside this one now, a dispute.
  await rm(movedWithoutFile(file), { force: true });
  return q;
}

/**
 * Where your identity may be moved to this device: one that keeps its public half only (a device vouched for), and
 * somewhere to keep its key (a key store, or the file in development). The key it would move to, made now.
 */
export async function moveHere(file = personFile()): Promise<{ key: SecretPair; person: Person; file: string }> {
  const person = await readPerson(file);
  if (!person) throw new Error('Sign in on this device first, then move your identity key here.');
  if (holdsIdentity(person)) throw new Error('Your identity is kept on this device already');
  if (identityHome(file) === 'memory') throw new Error('This device has no key store for your identity key. Keep it where it is.');
  return { key: crypto.keyPair(), person, file };
}

/** The new holder's half (0454): the holder's move (moveOffer) signed with the key made here (moveHere), and kept. The event, for the holder. */
export async function takeMove(given: unknown, key: SecretPair, file = personFile()): Promise<Move> {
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
  const event = readEvent({ ...m, keySig: signHex('identity', key, moveText(unsigned as UnsignedMove)) });
  void sig;
  if (!event || event.t !== 'mov') throw new Error('That move is not signed by your identity’s key');
  const after = resolve([...state.events, event]);
  if (!after || after.disputed || after.current !== pub) throw new Error('That move does not follow your identity’s log');
  // Held here now: no longer a device vouched for by another (its own key vouched for by the key it keeps now, where
  // that is in the key store: write).
  await rm(vouchedFile(file), { force: true });
  await own.write(file, { name: now.name, id: now.id, events: after.events, publicKey: key.publicKey, secretKey: key.secretKey });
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

// Your identity taken back from the server that kept it (0611; 0702: no key leaves the server) ------------------
//
// The device makes the key to keep the identity and the next recovery key, and names their public halves, with the keys
// to keep as yours (those this device knows to be yours). The server, where it made the identity and keeps its recovery
// key, rotates to the device's next recovery key, so the recovery key is yours from then on; then signs its half of
// the move to the device's key. The device signs the move too and keeps the identity; nothing the server kept is worth
// anything after.

/** What the device makes to take the identity back: the key to keep it, and the next recovery key. */
export function keysToTakeBack(): { to: SecretPair; next: SecretPair } {
  return { to: crypto.keyPair(), next: crypto.keyPair() };
}

/** The server's half of a move back (0702): the log it goes on from (with the rotation, where it kept the recovery key), and its move. */
export interface ServerMoveOffer {
  events: unknown;
  move: unknown;
}

/**
 * The identity taken back from the server that kept it: its offer checked (the identity this device knows, a move to
 * the key made here, the rotation where there is one to the next recovery key made here), signed here too, and kept.
 * The events that take it from the server's keys (a rotation, where it had the recovery key, and the move), for the
 * server; and whether a new recovery key was made here, to save.
 */
export async function takeFromServer(offer: ServerMoveOffer, made: { to: SecretPair; next: SecretPair }, file = personFile()): Promise<{ person: Person; events: KeyEvent[]; recoveryMade: boolean }> {
  const now = await readPerson(file);
  if (!now) throw new Error('Sign in with your account first.');
  if (holdsIdentity(now)) throw new Error('Your identity is kept on this device already');
  if (identityHome(file) === 'memory') throw new Error('This device has no key store for your identity key. Keep it where it is.');
  const events = Array.isArray(offer.events) ? offer.events.map(readEvent) : [];
  const state = events.length && !events.some((e) => !e) ? resolve(events as KeyEvent[]) : null;
  if (!state || state.disputed || state.id !== now.id || !logGoesOn(state.events, now.events)) throw new Error('That is not your identity as this device knows it');
  const to = made.to.publicKey.toString('hex');
  const m = offer.move as (Partial<Move> & { sig?: unknown }) | null;
  if (!m || m.t !== 'mov' || m.key !== to || typeof m.sig !== 'string') throw new Error('That move is not to the key this device made for it');
  const { sig, ...unsigned } = m;
  void sig;
  const event = readEvent({ ...m, keySig: signHex('identity', made.to, moveText(unsigned as UnsignedMove)) });
  if (!event || event.t !== 'mov') throw new Error('That move is not signed by your identity’s key');
  const after = resolve([...state.events, event]);
  if (!after || after.disputed || after.current !== to) throw new Error('That move does not follow your identity’s log');
  // A rotation by the server, where it kept the recovery key: only to the next recovery key made here.
  const last = state.events.at(-1)!;
  const rotated = last.t === 'rot' && !now.events.some((e) => e.sig === last.sig);
  if (rotated && last.next !== nextDigest(made.next.publicKey.toString('hex'))) throw new Error('That rotation is not to the recovery key this device made');
  const p: Person = { name: now.name, id: now.id, events: after.events, publicKey: made.to.publicKey, secretKey: made.to.secretKey };
  // The next recovery key kept before the identity that commits to it (0453, M4), as a recovery keeps it.
  const recoveryMade = rotated;
  if (recoveryMade) {
    await writePair(own.nextRecoveryFile(file), made.next, own.RECOVERY);
    await writePrivate(own.madeMarkFile(file), JSON.stringify({ next: own.lastNext(p) }));
  }
  // Held here now: no longer a device vouched for by another.
  await rm(vouchedFile(file), { force: true });
  await own.write(file, p);
  if (recoveryMade) {
    await own.takeNextRecovery(file);
    // The next recovery key's backup key's X-Wing half named while it is in hand (0806, step 4).
    await keepBackupXwing(nameBackupXwing(p.id, made.next), file);
  }
  return { person: p, events: after.events.slice(now.events.length), recoveryMade };
}

/**
 * The identity's log as it stands with `theirs` and `mine` judged as one (0702, M4: never by length or prefix), where it
 * is not `mine`: gone on from it, or a recovery that undid a move this device took. Null where `mine` stands, or a
 * dispute.
 */
export function newerLog(mine: readonly KeyEvent[], theirs: readonly KeyEvent[], id: string): IdentityState | null {
  const state = resolve([...mine, ...theirs], id);
  return state && !state.disputed && !sameLog(state.events, mine) ? state : null;
}

/**
 * A log that goes on from the one kept here, as your devices say it (0454): a move to another device, or a recovery
 * made on one. Taken in; where the identity's key is another now, whatever this device had of it let go of, as the
 * old holder does. Null where it does not go on from this one (another identity's, a dispute, nothing new).
 */
export async function adoptLog(events: KeyEvent[], file = personFile()): Promise<Person | null> {
  const p = await readPerson(file);
  // Never a move this device did not make, from the key it holds alone (0702, M6): its key kept, the move noted.
  const taken = p && (await moveNotMadeHere(events, file));
  if (taken) {
    if (!(await movedWithout(file))) await writePrivate(movedWithoutFile(file), JSON.stringify({ seen: Date.now(), to: taken.key }));
    return null;
  }
  const state = p && newerLog(p.events, events, p.id);
  if (!p || !state) return null;
  await rm(movedWithoutFile(file), { force: true });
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
    const box = (await boxKeys(file)).publicKey.toString('hex');
    await writePrivate(vouchedFile(file), JSON.stringify(vouchFor(p, signing, p.name, { box })));
  }
  const same = state.current === was;
  const q: Person = { name: p.name, id: p.id, events: state.events, publicKey: Buffer.from(state.current, 'hex'), secretKey: same ? p.secretKey : null, ...(same && p.inStore ? { inStore: p.inStore } : {}) };
  const before = await own.keptAt(file);
  await own.write(file, q);
  if (!same) {
    if (typeof before?.keyStore === 'string') await personStore().systemKeyStore()?.store.remove(before.keyStore).catch(() => undefined);
    personStore().held.delete(was);
  }
  return q;
}
