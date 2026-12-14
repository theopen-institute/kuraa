// The signer inside the host (0743, step 1b; its *Decided* 4: where there is no app, and until each platform's own
// takes its place): every secret key Kuraa uses, held here and asked for by its public half (an epoch's key by its
// name), and each ask read before it is answered. The signers apart from the host (the desktop app's, a server's
// program, the iPhone's) answer the same asks (SignerBackend), checked against this one by shared test vectors.
//
// A message signed is one of Kuraa's signed texts (its fields joined by NUL, the first its kind: `kuraa-policy`,
// `kuraa-vouch` …) or what git's SSH signature signs for a commit (`SSHSIG`); a key signs only the kinds its role may
// (ROLES), and a device's key a person's word for a device only where that device is itself (its proof that it holds
// the key vouched for).
import { p256 } from '@noble/curves/nist.js';
import crypto from 'hypercore-crypto';
import sodium from 'sodium-universal';
import { hashing } from './crypto.js';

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

/** An ask the signer will not answer: nothing signed or opened, and said why. */
export class SignRefused extends Error {}

/** A message's fields as far as they are read here: the kind, and the next two (latin1: the fields read are ASCII). */
function fields(message: Buffer): string[] {
  const head = message.subarray(0, 512).toString('latin1');
  if (head.startsWith('SSHSIG')) return ['SSHSIG'];
  return head.split('\0', 3);
}

/** How a refusal names a role's key. */
const KEY_OF: Record<Role, string> = { identity: "an identity's key", device: "a device's key" };

/** Why a role may not sign this message, or null where it may. `key`: the signing key's public half, hex. */
export function refusal(role: Role, message: Buffer, key: string): string | null {
  const [kind, second] = fields(message);
  if (!kind || !ROLES[role].has(kind)) return `${KEY_OF[role]} signs no ${kind ? `"${kind.slice(0, 40)}"` : 'unnamed'} message`;
  if (role === 'device' && OWN_KEY.has(kind) && second !== key) return `a device's key speaks for no key but its own (${kind})`;
  if (kind === 'kuraa-server-add/1' && second !== SERVER_ADD[role]) return `${KEY_OF[role]} signs no server-add "${second}"`;
  return null;
}

/** An epoch's name: its key, its workspace and its space, hashed (0073, step 2), so a key opened is told to be the epoch's. */
export const epochId = (workspace: string, space: string, key: Buffer): string =>
  hashing('sha256').update(`kuraa-space-epoch-id\0${workspace}\0${space}\0`).update(key).digest('hex');

/** A sealed block's nonce and tag, beside its body sealed in place. */
export interface BlockSeal {
  nonce: Buffer;
  tag: Buffer;
}

/**
 * What a signer answers, wherever it runs. Each ask names a key by its public half (hex), or an epoch's by its name; a
 * key not held is refused. Answered at once: Hypercore seals a block without waiting (step 1b).
 */
export interface SignerBackend {
  /** Where it runs: inside the host, or apart from it (the app, a program of its own, the iPhone's native code). */
  readonly kind: 'in-host' | 'app' | 'program' | 'native';
  /** A key the host still holds, given to the signer to hold too (step 1c ends this): its public half, hex. */
  adopt(kind: 'sign' | 'box', secret: Buffer, publicKey?: Buffer): string;
  /** A key let go of (0709: a server device stopped, its keys held no longer). */
  forget(kind: 'sign' | 'box', key: string): void;
  /** `message` signed by a key in a role, once read (SignRefused where the role signs no such message). */
  sign(role: Role, key: string, message: Buffer): Buffer;
  /** What was sealed to a box key, opened: null where it does not open. */
  open(box: string, sealed: Buffer): Buffer | null;
  /** A new epoch's key for a space, made and held here: its name. */
  epochMake(workspace: string, space: string): string;
  /** An earlier epoch's key sealed by a later one's, with `ad` bound to it: a nonce, then the sealed key. */
  epochSealBack(later: string, earlier: string, ad: Buffer): Buffer;
  /** An earlier epoch's key opened from what a later one's sealed (`sealedBack`), held where it is that epoch's. */
  epochOpenBack(later: string, sealedBack: Buffer, ad: Buffer, workspace: string, space: string, earlier: string): boolean;
  /** An epoch's key sealed for a box key (hex): libsodium's sealed box. */
  lockboxSeal(epoch: string, forKey: string): Buffer;
  /** An epoch's key opened from a lockbox with a box key, held where it is that epoch's. */
  lockboxOpen(box: string, sealed: Buffer, workspace: string, space: string, epoch: string): boolean;
  /** A pack block's body sealed in place by an epoch's key, bound to its place (XChaCha20-Poly1305). */
  blockSeal(epoch: string, place: Buffer, body: Buffer): BlockSeal;
  /** A pack block's body opened in place: false where it does not open. */
  blockOpen(epoch: string, place: Buffer, body: Buffer, seal: BlockSeal): boolean;
}

const NONCE = () => sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES;
const TAG = () => sodium.crypto_aead_xchacha20poly1305_ietf_ABYTES;
const KEY = () => sodium.crypto_aead_xchacha20poly1305_ietf_KEYBYTES;

/** The signer inside the host: keys in its memory, which a fault in the host could still read (said where it is used). */
export class InHostSigner implements SignerBackend {
  readonly kind = 'in-host' as const;
  private readonly signing = new Map<string, Buffer>();
  private readonly boxes = new Map<string, { publicKey: Buffer; secretKey: Buffer }>();
  private readonly epochs = new Map<string, Buffer>();

  adopt(kind: 'sign' | 'box', secret: Buffer, publicKey?: Buffer): string {
    if (kind === 'sign') {
      if (secret.length !== 64) throw new SignRefused('Not held: an Ed25519 secret key is 64 bytes.');
      const key = Buffer.from(secret.subarray(32)).toString('hex');
      if (!this.signing.has(key)) this.signing.set(key, Buffer.from(secret));
      return key;
    }
    if (!publicKey || publicKey.length !== 32 || secret.length !== 32) throw new SignRefused('Not held: a box key is 32 bytes, with its public half.');
    const key = publicKey.toString('hex');
    if (!this.boxes.has(key)) this.boxes.set(key, { publicKey: Buffer.from(publicKey), secretKey: Buffer.from(secret) });
    return key;
  }

  forget(kind: 'sign' | 'box', key: string): void {
    (kind === 'sign' ? this.signing : this.boxes).delete(key);
  }

  sign(role: Role, key: string, message: Buffer): Buffer {
    const secret = this.signing.get(key);
    if (!secret) throw new SignRefused(`Not signed: no key ${key.slice(0, 8)}… is held here.`);
    const refused = refusal(role, message, key);
    if (refused) throw new SignRefused(`Not signed: ${refused}.`);
    return crypto.sign(message, secret);
  }

  open(box: string, sealed: Buffer): Buffer | null {
    const pair = this.boxes.get(box);
    if (!pair || sealed.length < sodium.crypto_box_SEALBYTES) return null;
    const out = Buffer.alloc(sealed.length - sodium.crypto_box_SEALBYTES);
    return sodium.crypto_box_seal_open(out, sealed, pair.publicKey, pair.secretKey) ? out : null;
  }

  epochMake(workspace: string, space: string): string {
    const key = Buffer.alloc(KEY());
    sodium.randombytes_buf(key);
    const id = epochId(workspace, space, key);
    this.epochs.set(id, key);
    return id;
  }

  private epoch(id: string): Buffer {
    const key = this.epochs.get(id);
    if (!key) throw new SignRefused(`No key held here for epoch ${id.slice(0, 8)}….`);
    return key;
  }

  epochSealBack(later: string, earlier: string, ad: Buffer): Buffer {
    const key = this.epoch(later);
    const back = this.epoch(earlier);
    const nonce = Buffer.alloc(NONCE());
    sodium.randombytes_buf(nonce);
    const out = Buffer.alloc(back.length + TAG());
    sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(out, back, ad, null, nonce, key);
    return Buffer.concat([nonce, out]);
  }

  epochOpenBack(later: string, sealedBack: Buffer, ad: Buffer, workspace: string, space: string, earlier: string): boolean {
    const key = this.epochs.get(later);
    if (!key || sealedBack.length !== NONCE() + KEY() + TAG()) return false;
    const out = Buffer.alloc(KEY());
    try {
      sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(out, null, sealedBack.subarray(NONCE()), ad, sealedBack.subarray(0, NONCE()), key);
    } catch {
      return false;
    }
    return this.held(workspace, space, earlier, out);
  }

  lockboxSeal(epoch: string, forKey: string): Buffer {
    const key = this.epoch(epoch);
    const out = Buffer.alloc(key.length + sodium.crypto_box_SEALBYTES);
    sodium.crypto_box_seal(out, key, Buffer.from(forKey, 'hex'));
    return out;
  }

  lockboxOpen(box: string, sealed: Buffer, workspace: string, space: string, epoch: string): boolean {
    if (sealed.length !== KEY() + sodium.crypto_box_SEALBYTES) return false;
    const out = this.open(box, sealed);
    return !!out && this.held(workspace, space, epoch, out);
  }

  /** A key opened, held where it is the epoch's it was said to be. */
  private held(workspace: string, space: string, epoch: string, key: Buffer): boolean {
    if (epochId(workspace, space, key) !== epoch) return false;
    this.epochs.set(epoch, key);
    return true;
  }

  blockSeal(epoch: string, place: Buffer, body: Buffer): BlockSeal {
    const key = this.epoch(epoch);
    const nonce = Buffer.alloc(NONCE());
    sodium.randombytes_buf(nonce);
    const tag = Buffer.alloc(TAG());
    sodium.crypto_aead_xchacha20poly1305_ietf_encrypt_detached(body, tag, body, place, null, nonce, key);
    return { nonce, tag };
  }

  blockOpen(epoch: string, place: Buffer, body: Buffer, seal: BlockSeal): boolean {
    const key = this.epochs.get(epoch);
    if (!key) return false;
    // sodium-native throws where it does not open; a binding that answers false instead is taken as well.
    try {
      return sodium.crypto_aead_xchacha20poly1305_ietf_decrypt_detached(body, null, body, seal.tag, place, seal.nonce, key) !== false;
    } catch {
      return false;
    }
  }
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
