// The identity's acts as the signer reads them (0743, step 5; changes 0578): an act the person starts is declared with
// the ask for the identity's key (`keyStore.unlockHold`), and the app's signer words the dialog asking that it is them
// from it, not from the host's words, then signs with that key, for that act, only what the act signs. The same rules
// in core/signer's acts.rs, checked against these by the shared vectors (dev/tests/fixtures/signer/vectors.json, `acts`); here,
// every signature of the identity's in an act is checked by them too (signer.ts), so that an act declared wrongly is
// found in the host's own tests, and not first by a person whose app refuses it.
//
// What an act may sign with the identity's key, besides this device's own word (a statement, a vouch or a key's name
// for one of this device's own signing keys, which any act may renew: vouchOwn):
//   - `add` a device: those, for the key added;
//   - `move` the identity: its move, to the key moved to;
//   - `remove` a device: its key's revocation, and the server keeping the identity told of it;
//   - `owner`: a workspace handed on (0979), to the one it names (`to`: their identity's ID, or `l:` and a link's);
//   - `retire`: the identity retired into another (1010), the one it names (`to`): each workspace of its
//     handed on to it, its word that it goes on as it, its servers handed on, and this device's own key let go of;
//   - `server`: a request to one of your servers, as you (its proof on the connection);
//   - `server-device`: a server made one of your devices (its requests, and the key it gives vouched for: not known
//     before it is given);
//   - `own` (any act that declares nothing more): nothing besides.
// And in any act, a device of yours' X-Wing key named (0755: `kuraa-xwing`), where the statement carries that device's
// own word for it, its signing key's signature, which is checked here: the identity names no X-Wing key a device did
// not say, so nothing but a device's own key gives it one.
import crypto from 'hypercore-crypto';
import { xwingKeyText } from '@kuraa-writer/kernel/signed';

/** An act as it is declared: what the dialog says, and what it may sign. */
export type ActSaid =
  | { t: 'own'; what: string }
  | { t: 'add'; name: string; key: string }
  | { t: 'move'; name: string; key: string }
  | { t: 'remove'; name: string; key: string }
  | { t: 'owner'; name: string; to: string }
  | { t: 'retire'; name: string; to: string }
  | { t: 'server'; server: string; what: string }
  | { t: 'server-device'; server: string };

const KEY = /^[0-9a-f]{64}([0-9a-f]{2})?$/;
/** Whom a handover is to (0979): an identity's ID, or `l:` and a link's ID. */
const HANDED_TO = /^(?:[0-9a-f]{64}|l:[0-9a-f]{16})$/;
const ED25519 = /^[0-9a-f]{64}$/;
const XWING = /^[0-9a-f]{2432}$/;
const SIGNATURE = /^[0-9a-f]{128}$/;

/**
 * Whether an X-Wing statement's fields (0755: kind, key, person, X-Wing key, number, the key's word) carry the device's
 * own word for its X-Wing key: its signing key's (Ed25519) signature over xwingKeyText.
 */
export function xwingSaidByKey(f: readonly string[]): boolean {
  const [, key, , xwing, , proof] = f;
  if (f.length !== 6 || !key || !xwing || !proof || !ED25519.test(key) || !XWING.test(xwing) || !SIGNATURE.test(proof)) return false;
  return crypto.verify(Buffer.from(xwingKeyText(key, xwing)), Buffer.from(proof, 'hex'), Buffer.from(key, 'hex'));
}
/** A name or a phrase as the dialog says it: no control characters, at most 80 (characters, as Rust's `chars` counts them). */
const plain = (s: string) =>
  Array.from(s)
    .filter((c) => c.codePointAt(0)! >= 0x20 && c !== '\u007f')
    .slice(0, 80)
    .join('');
const short = (key: string) => `${key.slice(0, 8)}…`;

/** An act declared, read: null where it is not one. */
export function actOf(v: unknown): ActSaid | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const text = (k: string) => (typeof o[k] === 'string' ? (o[k] as string) : null);
  const key = text('key');
  switch (o.t) {
    case 'own':
      return text('what') !== null ? { t: 'own', what: text('what')! } : null;
    case 'add':
    case 'move':
    case 'remove':
      return text('name') !== null && key && KEY.test(key) ? { t: o.t, name: text('name')!, key } : null;
    case 'owner':
      return text('name') !== null && HANDED_TO.test(text('to') ?? '') ? { t: 'owner', name: text('name')!, to: text('to')! } : null;
    case 'retire':
      return text('name') !== null && ED25519.test(text('to') ?? '') ? { t: 'retire', name: text('name')!, to: text('to')! } : null;
    case 'server':
      return text('server') !== null && text('what') !== null ? { t: 'server', server: text('server')!, what: text('what')! } : null;
    case 'server-device':
      return text('server') !== null ? { t: 'server-device', server: text('server')! } : null;
    default:
      return null;
  }
}

/** What the dialog says of an act: it finishes "Kuraa is trying to …". */
export function actWords(a: ActSaid): string {
  switch (a.t) {
    case 'own':
      return plain(a.what);
    case 'add':
      return `add “${plain(a.name)}” (${short(a.key)}) to your devices`;
    case 'move':
      return `move your identity to “${plain(a.name)}” (${short(a.key)})`;
    case 'remove':
      return `remove “${plain(a.name)}” (${short(a.key)}) from your devices`;
    case 'owner':
      return `make “${plain(a.name)}” the owner of a workspace`;
    case 'retire':
      return `retire your identity, “${plain(a.name)}” (${short(a.to)}) taking its place`;
    case 'server':
      return `act as you on ${plain(a.server)}: ${plain(a.what)}`;
    case 'server-device':
      return `make ${plain(a.server)} one of your devices`;
  }
}

/** Kinds that say what one key is among a person's devices, the key their second field. */
const ABOUT_A_KEY = new Set(['kuraa-vouch', 'kuraa-vouch-held', 'kuraa-device', 'kuraa-device-2', 'kuraa-key-name']);

/**
 * Whether the identity's key may sign `message` for act `a`. `own`: whether a key is one of this device's own signing
 * keys (the signer's: those it holds that no act holds).
 */
export function actPermits(a: ActSaid, message: Buffer, own: (key: string) => boolean): boolean {
  const f = message.toString('latin1').split('\0');
  const [kind, subject] = f;
  if (kind && ABOUT_A_KEY.has(kind)) return (!!subject && own(subject)) || (a.t === 'add' && subject === a.key) || a.t === 'server-device';
  if (kind === 'kuraa-xwing') return xwingSaidByKey(f);
  if (kind === 'kuraa-revoke-key') return (a.t === 'remove' && subject === a.key) || (a.t === 'retire' && !!subject && own(subject));
  if (kind === 'kuraa-handover') return (a.t === 'owner' || a.t === 'retire') && f.length === 6 && f[3] === a.to;
  // That it goes on as the one it names (1010); or as itself, taking that back, in any act.
  if (kind === 'kuraa-goes-on') return f.length === 5 && (f[3] === f[2] || (a.t === 'retire' && f[3] === a.to));
  if (kind === 'kuraa-account-gone') return a.t === 'remove' && f[3] === a.key;
  if (kind === 'kuraa-identity') return a.t === 'move' && f[2] === 'mov' && f[7] === a.key;
  if (kind === 'kuraa-server-add/1') return a.t === 'server' || a.t === 'server-device' || a.t === 'retire';
  return false;
}
