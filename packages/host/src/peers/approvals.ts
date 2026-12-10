// The checks of what an identity and its devices sign (docs/decisions/0170, 0174, 0453 C1, 0473 W3, 0454): a vouch
// for a key, an approval of a sign-in on a server, who is asking for one code there (the identity by its key now, or a
// device of theirs by its vouched key), a browser's present key, and whether a log given goes on from one known. Pure:
// no keys or files of this device's, so a server checks what it is given with them alone. What signs them is
// person.ts's (vouchFor, approveFor, whoFor, deviceWhoFor…), beside the identity's key. Split out of person.ts (0613).
import crypto from 'hypercore-crypto';
import { approveDeviceMessage, approveMessage, approveWhoDeviceMessage, approveWhoMessage, keyNameMessage, vouchMessage } from './records.js';
import { eventHash, readEvent, resolve, vouchCounts, type IdentityState, type KeyEvent } from './kel.js';
import { P256_KEY, ED25519_KEY, verifyHex } from './keyKinds.js';
import type { PresentVouch } from './present.js';
import { isHexKey, isSignature } from './shapes.js';
import type { DeviceWord, Vouched } from './person.js';

/** An identity's key, of either kind (0454). */
export const isIdentityKey = (k: string) => ED25519_KEY.test(k) || P256_KEY.test(k);

/** Whether `approval` is the approval of a vouch's identity, by its key now, of this sign-in. */
export function approvalCounts(v: Vouched, approval: unknown, server: string, code: string, seat: string): boolean {
  return isSignature(approval)
    && verifyHex(v.personKey, approveMessage(server, code, seat, v.id), approval);
}

/**
 * A device's word (deviceWhoFor), checked against the identity's log as a server knows it (0473 W3): the log given goes
 * on from it and is not in dispute, the identity vouched for the device's key and the log still keeps that vouch (a
 * recovery leaving the device out ends it), and the device signed for this code on this server. The person and the
 * device's key, or null. Whether the key was revoked since is the server's to see (its workspaces).
 */
export function deviceWhoCounts(w: unknown, known: readonly KeyEvent[], server: string, code: string): { person: string; key: string } | null {
  const x = w as Partial<DeviceWord> | null;
  const d = x?.device as Partial<DeviceWord['device']> | undefined;
  if (!x || typeof x.person !== 'string' || !isSignature(x.proof) || !Array.isArray(x.events) || !x.events.length || x.events.length > 1000) return null;
  if (!d || !isHexKey(d.key) || typeof d.personKey !== 'string' || !isIdentityKey(d.personKey)
    || typeof d.name !== 'string' || d.name.length > 200 || !isSignature(d.vouch)) return null;
  const events = x.events.map(readEvent);
  if (events.some((e) => !e) || !logGoesOn(events as KeyEvent[], known)) return null;
  const state = resolve(events as KeyEvent[]);
  if (!state || state.disputed || state.id !== x.person) return null;
  if (!verifyHex(d.personKey, vouchMessage(d.key, state.id, d.name), d.vouch) || !vouchCounts(state, d.personKey, d.key)) return null;
  if (!verifyHex(d.key, approveWhoDeviceMessage(server, code, state.id, d.key), x.proof)) return null;
  return { person: state.id, key: d.key };
}

/** Whether `approval` is a device's (`device`, checked by deviceWhoCounts) approval of this sign-in into `seat`'s place. */
export function deviceApprovalCounts(device: string, approval: unknown, server: string, code: string, seat: string, person: string): boolean {
  return isSignature(approval) && verifyHex(device, approveDeviceMessage(server, code, seat, person, device), approval);
}

/** Whether `who` (whoFor) is the identity whose log is `known`, by its key now, for this code on this server. */
export function whoCounts(who: unknown, known: readonly KeyEvent[], server: string, code: string): who is { person: string; personKey: string; proof: string } {
  const w = who as { person?: unknown; personKey?: unknown; proof?: unknown } | null;
  if (!w || typeof w.person !== 'string' || typeof w.personKey !== 'string' || typeof w.proof !== 'string' || !isIdentityKey(w.personKey) || !isSignature(w.proof)) return false;
  const state = resolve([...known]);
  if (!state || state.disputed || state.id !== w.person || state.current !== w.personKey) return false;
  return verifyHex(w.personKey, approveWhoMessage(server, code, w.person), w.proof);
}

/**
 * Whether a log given (an approval's, 0453 C1) goes on from one known: each known event in it, in place, and none
 * fewer. A log cut short (before a recovery) is a way a superseded key would still pass for the identity's key now.
 */
export function logGoesOn(given: readonly KeyEvent[], known: readonly KeyEvent[]): boolean {
  if (given.length < known.length) return false;
  return known.every((e, i) => eventHash(e) === eventHash(given[i]!));
}

/** A vouch for `key`, checked: its log whole, signed by the identity's key now. Null if not one. */
export function readVouched(v: unknown, key: string): Vouched | null {
  const r = checkVouched(v, key);
  return 'vouched' in r ? r.vouched : null;
}

/**
 * A vouch for `key`, checked as readVouched does; if it is not one, which check it failed, in words for the person
 * whose approval it was (a server says it to them).
 */
export function checkVouched(v: unknown, key: string): { vouched: Vouched } | { why: string } {
  const x = v as Partial<Vouched> | null;
  if (!x || typeof x.id !== 'string' || typeof x.name !== 'string' || !x.name.trim() || typeof x.personKey !== 'string' || typeof x.proof !== 'string' || !Array.isArray(x.events)
    || !isIdentityKey(x.personKey) || !isSignature(x.proof)) {
    return { why: 'The approval is not in a form this release reads: the app and this one may be too far apart (update the older)' };
  }
  const events = x.events.map(readEvent);
  if (events.some((e) => !e)) return { why: 'Your identity’s log has a change this release does not read: the app may be newer than this one (update it)' };
  const state = resolve(events as KeyEvent[]);
  if (!state) return { why: 'Your identity’s log, as the app sent it, does not hold together' };
  if (state.disputed) return { why: 'Your identity is in dispute (two different changes were made to it): recover it with your recovery key' };
  if (state.id !== x.id) return { why: 'The approval names an identity its log is not' };
  if (state.current !== x.personKey) return { why: 'The approval was signed with a key your identity no longer uses: approve again from a computer that has it as it is now' };
  const held = x.held === true;
  const signed = (h: boolean) => verifyHex(x.personKey!, vouchMessage(key, x.id!, x.name!, h), x.proof!);
  if (!signed(held)) {
    // Signed, but as held (0174) where this release reads it as not, or the other way: two releases apart.
    if (signed(!held)) return { why: 'The approval is signed as for a key held by a server, which this release reads differently: the app and this one are releases apart (update the older)' };
    return { why: 'The approval is not signed for this seat’s key: start again in the browser, for a new code' };
  }
  return { vouched: { id: x.id, name: x.name, personKey: x.personKey, events: events as KeyEvent[], proof: x.proof, ...(held ? { held: true as const } : {}) } };
}

/** An identity's log as given whole (0174: made in a browser), each event checked, resolved; null if it is not one. */
export function resolveLog(events: unknown[]): IdentityState | null {
  const read = events.map(readEvent);
  if (!read.length || read.some((e) => !e)) return null;
  return resolve(read as KeyEvent[]);
}

/**
 * A present key's vouch (0174, step 2), checked against the identity's word for a seat (`v`): the same identity,
 * key and name, signed by that key (its key now) and by the present key itself. Null if not one.
 */
export function readPresentVouch(p: unknown, v: Vouched): PresentVouch | null {
  const x = p as Partial<PresentVouch> | null;
  if (!x || !isHexKey(x.key) || typeof x.proof !== 'string' || typeof x.keyProof !== 'string') return null;
  if (!isSignature(x.proof) || !isSignature(x.keyProof)) return null;
  const m = vouchMessage(x.key, v.id, v.name);
  if (!verifyHex(v.personKey, m, x.proof) || !crypto.verify(m, Buffer.from(x.keyProof, 'hex'), Buffer.from(x.key, 'hex'))) return null;
  // What it is among their devices, where the identity said (0550): kept only as it signed it, else left out.
  const seat = isHexKey(x.seat) ? x.seat : undefined;
  const named = typeof x.keyName === 'string' && x.keyName.trim() && !x.keyName.includes('\0') && x.keyName.length <= 200 && typeof x.keyNameProof === 'string' && /^[0-9a-f]+$/.test(x.keyNameProof)
    && verifyHex(v.personKey, keyNameMessage(x.key, v.id, x.keyName, seat ?? ''), x.keyNameProof);
  return { key: x.key, person: v.id, personKey: v.personKey, name: v.name, proof: x.proof, keyProof: x.keyProof, ...(named ? { keyName: x.keyName!, ...(seat ? { seat } : {}), keyNameProof: x.keyNameProof! } : {}) };
}
