// The one place a secret key signs, or opens what was sealed to it (0742, step 1): every signature Kuraa makes and every
// sealed box it opens goes through here, and each message is read before it is signed. A message is one of Kuraa's
// signed texts (its fields joined by NUL, the first its kind: `kuraa-policy`, `kuraa-vouch` …) or what git's SSH
// signature signs for a commit (`SSHSIG`); a key signs only the kinds its role may (ROLES), and a device's key a
// person's word for a device only where that device is itself (its proof that it holds the key vouched for).
//
// This is still the host's own process: its later steps move these keys into a signer apart from it (the desktop app's
// process, a program of its own on a server), asked for these same things, so that a fault in the host cannot copy a
// key. Here it settles what is asked, and that nothing else signs.
import { p256 } from '@noble/curves/nist.js';
import crypto from 'hypercore-crypto';
import sodium from 'sodium-universal';

/**
 * Whose key signs. `identity`: a person's identity (or its recovery key): its key events, its word that a key is one
 * of its devices and what it is called, its revocations. `device`: anything else a key of a device's says (a
 * computer's signing key, a workspace's device key, a server's key, an invite link's own key).
 */
export type Role = 'identity' | 'device';

/** The kinds of signed text each role signs (the first field of each, as the kernel's signed.ts and the host build them). */
const ROLES: Record<Role, ReadonlySet<string>> = {
  identity: new Set([
    'kuraa-identity', // its key events: inception, rotations, moves (kel.ts)
    'kuraa-vouch', 'kuraa-vouch-held', 'kuraa-device', 'kuraa-device-2', // a key is one of its devices (records.ts)
    'kuraa-key-name', // what one of its keys is called
    'kuraa-revoke-key', // one of its keys revoked
    'kuraa-account-gone', // one of its devices gone, told to a server keeping its account
    'kuraa-server-add/1', // its word to a server it adds (serverAdd.ts: `as`)
  ]),
  device: new Set([
    'SSHSIG', // a commit, as git's SSH signature signs it (signing.ts)
    'kuraa-vouch', 'kuraa-vouch-held', 'kuraa-device', // its own key's word beside its person's (only its own: OWN_KEY)
    'kuraa-record', 'kuraa-signs', 'kuraa-signs-2', 'kuraa-continues', 'kuraa-founded', // the workspace's records
    'kuraa-policy', 'kuraa-grant/4', 'kuraa-invite', 'kuraa-link-proof', 'kuraa-link-holder', // the policy, invites
    'kuraa-space-epoch', 'kuraa-space-lockbox', 'kuraa-pack-log', // sealed spaces (0073)
    'kuraa-box', 'kuraa-sealed-for', 'kuraa-settings-key-now', 'kuraa-settings-key-anew', // your settings' keys
    'kuraa-setting', 'kuraa-setting-sealed', 'kuraa-settings-signed', 'kuraa-settings-all-signed', 'kuraa-settings-said',
    'kuraa-account-ask', 'kuraa-account-given', 'kuraa-account-you-2', 'kuraa-server-info', 'kuraa-yours-ask', // servers
    'kuraa-server-add/1', // a device's word to a server it adds for its identity (serverAdd.ts: `device`)
    'kuraa-whose', 'kuraa-room-lead', 'kuraa-room-pass', // links and rooms
  ]),
};

/** Kinds a device's key signs only for itself: their first field after the kind is the key they speak of. */
const OWN_KEY = new Set(['kuraa-vouch', 'kuraa-vouch-held', 'kuraa-device']);

/** What a server-add proof is, by its second field: the identity's own word (`as`) or a device's for it (`device`). */
const SERVER_ADD: Record<Role, string> = { identity: 'as', device: 'device' };

/** A key that may not sign a message: never signed, and said so. */
export class SignRefused extends Error {}

/** A message's fields as far as they are read here: the kind, and the next two (latin1: the fields read are ASCII). */
function fields(message: Buffer): string[] {
  const head = message.subarray(0, 512).toString('latin1');
  if (head.startsWith('SSHSIG')) return ['SSHSIG'];
  return head.split('\0', 3);
}

/** How a refusal names a role's key. */
const KEY_OF: Record<Role, string> = { identity: 'an identity\'s key', device: 'a device\'s key' };

/** Why a role may not sign this message, or null where it may. `key`: the signing key's public half, hex. */
export function refusal(role: Role, message: Buffer, key: string): string | null {
  const [kind, second] = fields(message);
  if (!kind || !ROLES[role].has(kind)) return `${KEY_OF[role]} signs no ${kind ? `"${kind.slice(0, 40)}"` : 'unnamed'} message`;
  if (role === 'device' && OWN_KEY.has(kind) && second !== key) return `a device's key speaks for no key but its own (${kind})`;
  if (kind === 'kuraa-server-add/1' && second !== SERVER_ADD[role]) return `${KEY_OF[role]} signs no server-add "${second}"`;
  return null;
}

/** The public half of an Ed25519 secret key as hypercore-crypto keeps it (seed, then public key). */
const publicOf = (secretKey: Buffer): string => Buffer.from(secretKey.subarray(32, 64)).toString('hex');

/** `message` signed by `key` in its `role` (Ed25519), once read: refused (SignRefused) where the role signs no such message. */
export function sign(role: Role, key: { secretKey: Buffer }, message: Buffer | string): Buffer {
  const m = typeof message === 'string' ? Buffer.from(message) : message;
  const refused = refusal(role, m, publicOf(key.secretKey));
  if (refused) throw new SignRefused(`Not signed: ${refused}.`);
  return crypto.sign(m, key.secretKey);
}

/** `sign`, as hex: how a signature is kept in a record. */
export const signHex = (role: Role, key: { secretKey: Buffer }, message: Buffer | string): string => sign(role, key, message).toString('hex');

/** What was sealed to a box key (libsodium's sealed box), opened by it: null where it does not open. */
export function openSealed(box: { publicKey: Buffer; secretKey: Buffer }, sealed: Buffer): Buffer | null {
  if (sealed.length < sodium.crypto_box_SEALBYTES) return null;
  const out = Buffer.alloc(sealed.length - sodium.crypto_box_SEALBYTES);
  return sodium.crypto_box_seal_open(out, sealed, box.publicKey, box.secretKey) ? out : null;
}

/**
 * A P-256 key pair kept in software, as an identity's key (0454): for tests, and for a device whose chip a test stands
 * in for. A chip's own key signs through the platform, its signature made low (`lowS`) before it is kept.
 */
export function p256Signer(secret = p256.utils.randomSecretKey()): { publicKey: string; secretKey: Uint8Array; sign(message: Uint8Array): Buffer } {
  const publicKey = Buffer.from(p256.getPublicKey(secret, true)).toString('hex');
  return {
    secretKey: secret,
    publicKey,
    sign: (m) => {
      const refused = refusal('identity', Buffer.from(m), publicKey);
      if (refused) throw new SignRefused(`Not signed: ${refused}.`);
      return Buffer.from(p256.sign(m, secret, { lowS: true, prehash: true, format: 'compact' }));
    },
  };
}
