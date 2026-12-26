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
import { hashing } from './base/crypto.js';
import { ml_kem768_x25519 as xwing } from '@noble/post-quantum/hybrid.js';
import rules from './signerRoles.json' with { type: 'json' };

/**
 * Whose key signs. `identity`: a person's identity (or its recovery key): its key events, its word that a key is one
 * of its devices and what it is called, its revocations. `device`: anything else a key of a device's says (a
 * computer's signing key, a workspace's device key, a server's key, an invite link's own key).
 */
export type Role = 'identity' | 'device';

/**
 * The kinds of signed text each role signs (the first field of each, as the kernel's signed.ts and the host build them),
 * in signerRoles.json, which the app's signer reads too (core/signer): what each is, by its kind's name.
 */
const ROLES: Record<Role, ReadonlySet<string>> = { identity: new Set(rules.roles.identity), device: new Set(rules.roles.device) };

/** Kinds a device's key signs only for itself: their first field after the kind is the key they speak of. */
const OWN_KEY: ReadonlySet<string> = new Set(rules.ownKey);

/** What a server-add proof is, by its second field: the identity's own word (`as`) or a device's for it (`device`). */
const SERVER_ADD: Record<Role, string> = rules.serverAdd;

/**
 * What the signer opens and gives the host (`open`), by what it was sealed for (0802): your settings key, a server
 * device's vault key, a server account's (0709), a meeting's, the workspace's secret a removal carries (0916), the
 * person's own sealing key (1041: a device of theirs seals it to the next). An epoch's key is never among them: its
 * lockbox is opened into the signer alone (lockboxOpen).
 */
export type OpenedFor = 'kuraa-settings-key' | 'kuraa-server-device-vault' | 'kuraa-account-vault' | 'kuraa-meeting' | 'kuraa-workspace-secret' | 'kuraa-person-key';
const OPENS: ReadonlySet<string> = new Set(rules.opens);

/** Why the signer opens nothing sealed for `purpose` for the host, or null where it does (signerRoles.json, `opens`). */
export function openRefusal(purpose: string): string | null {
  return OPENS.has(purpose) ? null : `nothing sealed for ${purpose ? `"${purpose.slice(0, 40)}"` : 'no purpose'} is opened for the host`;
}

/** What an epoch's lockbox is sealed for, sealed `xwing-2` (0802): that epoch's key, by its name. */
export const lockboxPurpose = (epoch: string): string => `kuraa-lockbox:${epoch}`;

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

/** One signature asked of a signer, as its log keeps it (0743, step 5): when, in which role, of what kind, by which key; why not, where refused. */
export interface SignedEntry {
  at: number;
  role: Role;
  kind: string;
  key: string;
  refused?: string;
}

/** Signatures asked of one key in one role, of one kind, since the signer started: made, and refused. */
export interface SignedCount {
  role: Role;
  kind: string;
  key: string;
  signed: number;
  refused: number;
}

/** What a signer was asked to sign since it started (`since`, ms): counted, and the last few hundred asks (`recent`). */
export interface SignedLog {
  since: number;
  counts: SignedCount[];
  recent: SignedEntry[];
}

/** How many of the last asks a signer keeps. */
export const SIGNED_KEPT = 300;
/** How many role, kind and key together are counted apart; those after, together as "other". */
const COUNTED = 1000;

/** A message's kind as the log says it: its first field's printable characters, at most 40, or "unnamed" (as core/signer's roles.rs). */
export function kindSaid(message: Buffer): string {
  const [kind] = fields(message);
  return (kind ?? '').replace(/[^\x21-\x7e]/g, '').slice(0, 40) || 'unnamed';
}

/** The signatures asked of a signer since it started (core/signer's signed.rs, the same). */
export class Signings {
  private readonly since = Date.now();
  private readonly recent: SignedEntry[] = [];
  private readonly counts = new Map<string, SignedCount>();

  /** A signature asked of `key` in `role`: made, or refused and why. */
  add(role: Role, message: Buffer, key: string, refused?: string): void {
    const kind = kindSaid(message);
    const k = key.slice(0, 66);
    let id = `${role}\0${kind}\0${k}`;
    let c = this.counts.get(id);
    if (!c && this.counts.size >= COUNTED) {
      id = `${role}\0other\0`;
      c = this.counts.get(id);
    }
    if (!c) {
      c = this.counts.size >= COUNTED ? { role, kind: 'other', key: '', signed: 0, refused: 0 } : { role, kind, key: k, signed: 0, refused: 0 };
      this.counts.set(id, c);
    }
    if (refused) c.refused++;
    else c.signed++;
    this.recent.push({ at: Date.now(), role, kind, key: k, ...(refused ? { refused } : {}) });
    if (this.recent.length > SIGNED_KEPT) this.recent.shift();
  }

  log(): SignedLog {
    return { since: this.since, counts: [...this.counts.values()].map((c) => ({ ...c })), recent: this.recent.map((e) => ({ ...e })) };
  }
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
/** What a key is for: signing (Ed25519), or opening what was sealed to it: an X25519 box key, or an X-Wing one (0755). */
export type KeyKind = 'sign' | 'box' | 'xwing';

export interface SignerBackend {
  /** Where it runs: inside the host, or apart from it (the app, a program of its own, the iPhone's native code). */
  readonly kind: 'in-host' | 'app' | 'program' | 'native';
  /** A key the host still holds, given to the signer to hold too (step 1c ends this): its public half, hex. */
  adopt(kind: KeyKind, secret: Buffer, publicKey?: Buffer): string;
  /** A key let go of (0709: a server device stopped, its keys held no longer). */
  forget(kind: KeyKind, key: string): void;
  /** What it was asked to sign since it started (step 5); null from a signer that does not keep it (an app from before). */
  signed(): SignedLog | null;
  /** `message` signed by a key in a role, once read (SignRefused where the role signs no such message). */
  sign(role: Role, key: string, message: Buffer): Buffer;
  /**
   * What was sealed to a box key for `purpose`, opened: null where it does not open. To an X-Wing key, sealed `xwing-2`
   * for that purpose (0802; or `xwing-1`, from before). Refused (SignRefused) for a purpose not among `opens`.
   */
  open(box: string, sealed: Buffer, purpose: OpenedFor): Buffer | null;
  /** A new epoch's key for a space, made and held here: its name. */
  epochMake(workspace: string, space: string): string;
  /** An earlier epoch's key sealed by a later one's, with `ad` bound to it: a nonce, then the sealed key. */
  epochSealBack(later: string, earlier: string, ad: Buffer): Buffer;
  /** An earlier epoch's key opened from what a later one's sealed (`sealedBack`), held where it is that epoch's. */
  epochOpenBack(later: string, sealedBack: Buffer, ad: Buffer, workspace: string, space: string, earlier: string): boolean;
  /** An epoch's key sealed for a box key (hex): libsodium's sealed box; for an X-Wing key, `xwing-2`, for that epoch (0802). */
  lockboxSeal(epoch: string, forKey: string): Buffer;
  /** An epoch's key opened from a lockbox with a box key, held where it is that epoch's. */
  lockboxOpen(box: string, sealed: Buffer, workspace: string, space: string, epoch: string): boolean;
  /** A pack block's body sealed in place by an epoch's key, bound to its place (XChaCha20-Poly1305). */
  blockSeal(epoch: string, place: Buffer, body: Buffer): BlockSeal;
  /** A pack block's body opened in place: false where it does not open. */
  blockOpen(epoch: string, place: Buffer, body: Buffer, seal: BlockSeal): boolean;
  /**
   * A key kept in a file read into the signer by the signer itself (step 3: a server's, the command line's, where its
   * files are the keys' only place): whether it is `publicKey`'s (held, then); null where the file keeps none. Only a
   * signer apart from the host reads files.
   */
  holdFile?(path: string, kind: KeyKind, publicKey: string): boolean | null;
  /** A new key made by the signer and written to `path` as the host writes a key file: its public half; null where a file is there already and not `replace`d. */
  makeFile?(path: string, kind: KeyKind, format: number, replace: boolean): string | null;
}

const NONCE = () => sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES;
const TAG = () => sodium.crypto_aead_xchacha20poly1305_ietf_ABYTES;
const KEY = () => sodium.crypto_aead_xchacha20poly1305_ietf_KEYBYTES;

/** The signer inside the host: keys in its memory, which a fault in the host could still read (said where it is used). */
export class InHostSigner implements SignerBackend {
  readonly kind = 'in-host' as const;
  private readonly signing = new Map<string, Buffer>();
  private readonly boxes = new Map<string, { publicKey: Buffer; secretKey: Buffer }>();
  /** X-Wing keys (0755): their seeds, by their public halves. */
  private readonly xwings = new Map<string, Buffer>();
  private readonly epochs = new Map<string, Buffer>();
  private readonly signings = new Signings();

  signed(): SignedLog {
    return this.signings.log();
  }

  adopt(kind: KeyKind, secret: Buffer, publicKey?: Buffer): string {
    if (kind === 'xwing') {
      if (secret.length !== 32) throw new SignRefused('Not held: an X-Wing key is a seed of 32 bytes.');
      const made = xwingPublicOf(secret);
      if (publicKey && !made.equals(publicKey)) throw new SignRefused("Not held: an X-Wing key's halves do not match.");
      const key = made.toString('hex');
      if (!this.xwings.has(key)) this.xwings.set(key, Buffer.from(secret));
      return key;
    }
    if (kind === 'sign') {
      if (secret.length !== 64) throw new SignRefused('Not held: an Ed25519 secret key is 64 bytes.');
      const key = Buffer.from(secret.subarray(32)).toString('hex');
      const had = this.signing.get(key);
      if (had?.equals(secret)) return key;
      // Its halves the same key's (libsodium's: the seed, then the public half), as the app's signer asks too.
      if (!crypto.keyPair(secret.subarray(0, 32)).publicKey.equals(secret.subarray(32))) throw new SignRefused("Not held: an Ed25519 secret key's halves do not match.");
      if (!had) this.signing.set(key, Buffer.from(secret));
      return key;
    }
    if (!publicKey || publicKey.length !== 32 || secret.length !== 32) throw new SignRefused('Not held: a box key is 32 bytes, with its public half.');
    const key = publicKey.toString('hex');
    if (this.boxes.get(key)?.secretKey.equals(secret)) return key;
    const made = Buffer.alloc(32);
    sodium.crypto_scalarmult_base(made, secret);
    if (!made.equals(publicKey)) throw new SignRefused("Not held: a box key's halves do not match.");
    if (!this.boxes.has(key)) this.boxes.set(key, { publicKey: Buffer.from(publicKey), secretKey: Buffer.from(secret) });
    return key;
  }

  forget(kind: KeyKind, key: string): void {
    (kind === 'sign' ? this.signing : kind === 'box' ? this.boxes : this.xwings).delete(key);
  }

  sign(role: Role, key: string, message: Buffer): Buffer {
    const secret = this.signing.get(key);
    const refused = secret ? refusal(role, message, key) : `no key ${key.slice(0, 8)}… is held here`;
    this.signings.add(role, message, key, refused ?? undefined);
    if (refused || !secret) throw new SignRefused(`Not signed: ${refused}.`);
    return crypto.sign(message, secret);
  }

  open(box: string, sealed: Buffer, purpose: OpenedFor): Buffer | null {
    const refused = openRefusal(purpose);
    if (refused) throw new SignRefused(`Not opened: ${refused}.`);
    // An X25519 box binds no purpose (0802), so a lockbox sealed so would open here as what the host asked for, and hand
    // it a space's key: nothing from a box key is given to the host (0871).
    if (!isXwing(box)) throw new SignRefused('Not opened: nothing sealed to a box key is opened for the host (0871).');
    return this.opened(box, sealed, purpose, false);
  }

  /**
   * What was sealed to a key for `purpose`, opened here: for the host (open), or to be held (a lockbox's). `before`:
   * `xwing-1` too, which binds no purpose: only for a lockbox, whose key stays here (the security audit of 2026-12-20,
   * CK-3), never for the host, which could otherwise have an epoch's lockbox opened as a settings key.
   */
  private opened(box: string, sealed: Buffer, purpose: string, before: boolean): Buffer | null {
    if (isXwing(box)) {
      const seed = this.xwings.get(box);
      return seed ? xwingOpen(seed, Buffer.from(box, 'hex'), sealed, purpose, before) : null;
    }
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
    // To an X-Wing key alone (0871): a device or backup key that names none is sealed nothing. One sealed to a box key
    // before still opens (lockboxOpen: the key stays here, whatever the box binds).
    if (!isXwing(forKey)) throw new SignRefused('Not sealed: nothing is sealed to a box key, only to an X-Wing key (0871).');
    return xwingSeal(Buffer.from(forKey, 'hex'), key, lockboxPurpose(epoch));
  }

  lockboxOpen(box: string, sealed: Buffer, workspace: string, space: string, epoch: string): boolean {
    if (sealed.length !== KEY() + (isXwing(box) ? XWING_OVERHEAD : sodium.crypto_box_SEALBYTES)) return false;
    const out = this.opened(box, sealed, lockboxPurpose(epoch), true);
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

// Sealed to a device against a quantum computer (0755): X-Wing, ML-KEM-768 with X25519 (draft-connolly-cfrg-xwing-kem),
// so that what is sealed opens only with both. `xwing-2` (0802): X-Wing's ciphertext, then a nonce, then what is sealed,
// sealed with XChaCha20-Poly1305 under the secret X-Wing gives both ends, bound (its associated data) to what it is
// sealed for and to whom: `kuraa-xwing-2`, the purpose, the recipient's X-Wing public key; so what was sealed for one
// thing (an epoch's lockbox, opened into the signer alone) opens as no other (a settings key, given to the host), nor
// for any other key. `xwing-1` (0755) bound a constant alone: a lockbox sealed so still opened into the signer
// (TRANSITION below), nothing else, and nothing sealed so. The app's
// signer (core/signer, signer.rs) seals and opens the same, checked against this by the signers' shared vectors. Here,
// in the signer's file, as its AEAD is the signer's (0743): sealing needs only a public key, so the host seals
// (xwingSeal); opening is the signer's alone (xwingOpen, not exported).

/** How it is sealed, as a lockbox says it (spaceKeys.ts, `seal`). */
export const XWING_SEAL = 'xwing-2';
/** An X-Wing public key's bytes: ML-KEM-768's, then X25519's. */
export const XWING_PUBLIC = 1216;
/** X-Wing's ciphertext's bytes. */
const XWING_CT = 1120;
const XWING_NONCE = 24;
const XWING_TAG = 16;
/** What `xwing-2` adds to what it seals: the ciphertext, a nonce, a tag (as `xwing-1` did). */
export const XWING_OVERHEAD = XWING_CT + XWING_NONCE + XWING_TAG;

/** `xwing-2`'s associated data: what it is sealed for, and to whom. A purpose holds no NUL, so the two cannot run together. */
function xwingAd(purpose: string, publicKey: Buffer): Buffer {
  if (!purpose || purpose.length > 256 || purpose.includes('\0')) throw new Error('Not sealed: not a purpose.');
  return Buffer.concat([Buffer.from(`kuraa-xwing-2\0${purpose}\0`), publicKey]);
}

// `xwing-1`'s associated data, a constant: an epoch's lockbox sealed so before 0802 is opened still, into the signer
// alone (lockboxOpen); nothing is sealed so, and nothing so is opened for the host (0971). Kept for good (0754): without
// it, the epochs whose lockboxes are sealed so could be read no more.
const AD_BEFORE = Buffer.from('kuraa-xwing-1');

/** A view of bytes as a Buffer, not a copy: so that wiping it wipes them. */
const view = (b: Uint8Array): Buffer => Buffer.from(b.buffer, b.byteOffset, b.byteLength);

/** Whether a key (hex) is an X-Wing one: by its length, as no other key is so long. */
export const isXwing = (key: string): boolean => key.length === XWING_PUBLIC * 2;

/** An X-Wing key's public half, from its secret (a seed of 32 bytes). */
export function xwingPublicOf(seed: Buffer): Buffer {
  return Buffer.from(xwing.keygen(seed).publicKey);
}

/** A new X-Wing key: its seed (what is kept) and its public half. */
export function xwingMake(): { secretKey: Buffer; publicKey: Buffer } {
  const seed = Buffer.alloc(32);
  sodium.randombytes_buf(seed);
  return { secretKey: seed, publicKey: xwingPublicOf(seed) };
}

/**
 * `plain` sealed `xwing-2` to an X-Wing public key, for `purpose` (OpenedFor, or an epoch's lockbox). `drawn`: the
 * randomness, for the shared vectors only (X-Wing's 64 bytes, and the nonce); otherwise drawn here.
 */
export function xwingSeal(publicKey: Buffer, plain: Buffer, purpose: string, drawn?: { kem: Buffer; nonce: Buffer }): Buffer {
  if (publicKey.length !== XWING_PUBLIC) throw new Error('Not sealed: not an X-Wing key.');
  const ad = xwingAd(purpose, publicKey);
  const { cipherText, sharedSecret } = drawn ? xwing.encapsulate(publicKey, drawn.kem) : xwing.encapsulate(publicKey);
  const nonce = drawn?.nonce ?? Buffer.alloc(XWING_NONCE);
  if (!drawn) sodium.randombytes_buf(nonce);
  const sealed = Buffer.alloc(plain.length + XWING_TAG);
  sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(sealed, plain, ad, null, nonce, view(sharedSecret));
  view(sharedSecret).fill(0);
  return Buffer.concat([Buffer.from(cipherText), nonce, sealed]);
}

/**
 * What was sealed `xwing-2` for `purpose` to `publicKey`, opened with its seed: null where it does not open, or was sealed
 * for another purpose or another key. `before`: what was sealed `xwing-1`, before 0802, opened too (kept for good, above):
 * a lockbox's alone.
 */
function xwingOpen(seed: Buffer, publicKey: Buffer, sealed: Buffer, purpose: string, before = false): Buffer | null {
  if (sealed.length < XWING_OVERHEAD || !purpose || purpose.length > 256 || purpose.includes('\0')) return null;
  let shared: Uint8Array;
  try {
    shared = xwing.decapsulate(sealed.subarray(0, XWING_CT), seed);
  } catch {
    return null;
  }
  const out = Buffer.alloc(sealed.length - XWING_OVERHEAD);
  const nonce = sealed.subarray(XWING_CT, XWING_CT + XWING_NONCE);
  try {
    for (const ad of before ? [xwingAd(purpose, publicKey), AD_BEFORE] : [xwingAd(purpose, publicKey)]) {
      try {
        sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(out, null, sealed.subarray(XWING_CT + XWING_NONCE), ad, nonce, view(shared));
        return out;
      } catch {
        // Not sealed so: the way before, or none.
      }
    }
    return null;
  } finally {
    view(shared).fill(0);
  }
}

/** What a report is sealed for (0936): a reports inbox's key, which is never a device's or a person's. */
export const REPORT_PURPOSE = 'kuraa-report';

/**
 * A report opened with its inbox's seed (0936), or null where it does not open. Not the signer's: the inbox's key is no
 * device's or person's, kept by whoever reads the reports (`kuraa server reports`), and opens nothing else.
 */
export function openReport(seed: Buffer, sealed: Buffer): Buffer | null {
  return xwingOpen(seed, xwingPublicOf(seed), sealed, REPORT_PURPOSE);
}
