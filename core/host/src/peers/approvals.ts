// The checks of what an identity signs (docs/decisions/0170, 0174, 0454, 0702): a vouch for a key, and whether a log given goes on from one known. Pure: no keys or files of this device's, so a server checks what
// it is given with them alone. What signs them is person.ts's (vouchFor…), beside the identity's key. Split out of
// person.ts (0613). A sign-in approved by its code, and its checks, went with 0702.
import { vouchProofMessage } from './records.js';
import { eventHash, readEvent, resolve, type IdentityState, type KeyEvent } from './kel.js';
import { P256_KEY, ED25519_KEY, verifyHex } from './keyKinds.js';
import { isHexKey, isSignature } from './shapes.js';
import type { Vouched } from './person.js';

/** An identity's key, of either kind (0454). */
export const isIdentityKey = (k: string) => ED25519_KEY.test(k) || P256_KEY.test(k);

/**
 * Whether a log given (an approval's, 0453 C1) goes on from one known: each known event in it, in place, and none
 * fewer. A log cut short (before a recovery) is a way a superseded key would still pass for the identity's key now.
 */
export function logGoesOn(given: readonly KeyEvent[], known: readonly KeyEvent[]): boolean {
  if (given.length < known.length) return false;
  return known.every((e, i) => eventHash(e) === eventHash(given[i]!));
}

/** A vouch for `key`, checked: its log whole, signed by the identity's key now. Null if not one. */
export function readVouched(v: unknown, key: string, box?: string): Vouched | null {
  const r = checkVouched(v, key, box);
  return 'vouched' in r ? r.vouched : null;
}

/**
 * A vouch for `key`, checked as readVouched does; if it is not one, which check it failed, in words for the person
 * whose approval it was (a server says it to them).
 */
export function checkVouched(v: unknown, key: string, box?: string): { vouched: Vouched } | { why: string } {
  const x = v as Partial<Vouched> | null;
  // The device's box key, where its statement names one (0702): this device's own, where it says which it has.
  if (x?.box !== undefined && (!isHexKey(x.box) || x.held)) return { why: 'The approval is not in a form this release reads: the app and this one may be too far apart (update the older)' };
  if (box !== undefined && x?.box !== undefined && x.box !== box) return { why: 'The approval names another box key than this device’s: ask again' };
  // Numbered (0713): a statement, with a box key, and what the key is among its person's devices only inside it.
  if (x?.n !== undefined && (!Number.isSafeInteger(x.n) || x.n < 1 || x.box === undefined || (x.keyName !== undefined && (typeof x.keyName !== 'string' || !x.keyName.trim() || x.keyName.includes('\0')))
    || (x.server !== undefined && (x.keyName === undefined || typeof x.server !== 'string' || !isHexKey(x.server))))) {
    return { why: 'The approval is not in a form this release reads: the app and this one may be too far apart (update the older)' };
  }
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
  const stated = x.n !== undefined ? { n: x.n, ...(x.keyName !== undefined ? { keyName: x.keyName } : {}), ...(x.server !== undefined ? { server: x.server } : {}) } : {};
  const signed = (h: boolean) => verifyHex(x.personKey!, vouchProofMessage(key, { person: x.id!, name: x.name!, held: h, ...(x.box !== undefined ? { box: x.box } : {}), ...stated }), x.proof!);
  if (!signed(held)) {
    // Signed, but as held (0174) where this release reads it as not, or the other way: two releases apart.
    if (signed(!held)) return { why: 'The approval is signed as for a key held by a server, which this release reads differently: the app and this one are releases apart (update the older)' };
    return { why: 'The approval is not signed for this server device’s key: start again in the browser, for a new code' };
  }
  return { vouched: { id: x.id, name: x.name, personKey: x.personKey, events: events as KeyEvent[], proof: x.proof, ...(held ? { held: true as const } : {}), ...(x.box !== undefined ? { box: x.box } : {}), ...stated } };
}

/** An identity's log as given whole (0174: made in a browser), each event checked, resolved; null if it is not one. */
export function resolveLog(events: unknown[]): IdentityState | null {
  const read = events.map(readEvent);
  if (!read.length || read.some((e) => !e)) return null;
  return resolve(read as KeyEvent[]);
}

