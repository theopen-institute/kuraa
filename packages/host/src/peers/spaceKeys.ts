// A space's keys, by epoch (0073, step 2): what readers' devices will seal a space's packs with (step 3), and what
// opens them. Pure: records in, keys out; spaceKeyring.ts keeps them and passes them among readers' devices.
//
// - An **epoch** is a key of 32 random bytes, named by a hash of it with its workspace and space, so whoever opens a
//   key can tell it is the epoch's and not one put in its place. Its record (signed by the device that made it) names
//   the epochs it follows and seals each of their keys with its own (XChaCha20-Poly1305), so whoever holds the latest
//   key opens the whole history, and a new reader needs one key. Two made at once are both heads; the next follows both.
// - A **lockbox** is an epoch's key sealed for one box key (libsodium's sealed box): a device's, as its person's
//   statement for it names it, or a person's backup key (backupKey.ts), so that a recovery opens their spaces too. It
//   says how it is sealed (`seal`), so that another way (against a quantum computer, 0073's *Decided* 9) can come beside
//   it without a break; one sealed a way not known here is kept and passed on, never opened.
import crypto from 'hypercore-crypto';
import sodium from 'sodium-universal';
import { signedList, spaceEpochText, spaceLockboxText } from '@kuraa-writer/kernel/signed';
import { hashing } from '../crypto.js';
import type { KeyPair } from '../keys.js';

/** How a lockbox is sealed here: libsodium's sealed box to an X25519 key. */
export const SEAL = 'x25519-sealed-box';

const HEX64 = /^[0-9a-f]{64}$/;
const SPACE = /^[0-9a-f]{32}$/;
const B64 = /^[A-Za-z0-9_-]+$/;

/** An epoch of a space's key, as its maker signed it. */
export interface Epoch {
  v: 1;
  kind: 'epoch';
  workspace: string;
  space: string;
  /** Its name: epochId of its key. */
  id: string;
  /** The epochs it follows: none for a space's first. */
  after: string[];
  /** Each of those epochs' key sealed by this one's (`sealBack`). */
  back: { epoch: string; sealed: string }[];
  /** The signing key that made it, and its signature (hex). */
  by: string;
  sig: string;
}

/** An epoch's key sealed for one box key. */
export interface Lockbox {
  v: 1;
  kind: 'lockbox';
  workspace: string;
  space: string;
  epoch: string;
  /** The box key it is sealed for (hex): a device's, or a person's backup key. */
  for: string;
  /** How (SEAL); another way is kept, not opened. */
  seal: string;
  sealed: string;
  by: string;
  sig: string;
}

export type SpaceKeyRecord = Epoch | Lockbox;

/** A key that opens something: a box key pair (a device's, or a backup key). */
export interface BoxPair {
  publicKey: Buffer;
  secretKey: Buffer;
}

/** An epoch's name: its key, its workspace and its space, hashed. */
export const epochId = (workspace: string, space: string, key: Buffer): string =>
  hashing('sha256').update(`kuraa-space-epoch-id\0${workspace}\0${space}\0`).update(key).digest('hex');

const backAd = (workspace: string, space: string, epoch: string, earlier: string) => Buffer.from(`kuraa-space-epoch-back\0${workspace}\0${space}\0${epoch}\0${earlier}`);

const NONCE = () => sodium.crypto_aead_xchacha20poly1305_ietf_NPUBBYTES;
const TAG = () => sodium.crypto_aead_xchacha20poly1305_ietf_ABYTES;

/** An earlier epoch's key sealed by a later one's: a nonce, then the sealed key. Base64url. */
function sealBack(workspace: string, space: string, epoch: string, key: Buffer, earlier: { id: string; key: Buffer }): string {
  const nonce = Buffer.alloc(NONCE());
  sodium.randombytes_buf(nonce);
  const out = Buffer.alloc(earlier.key.length + TAG());
  sodium.crypto_aead_xchacha20poly1305_ietf_encrypt(out, earlier.key, backAd(workspace, space, epoch, earlier.id), null, nonce, key);
  return Buffer.concat([nonce, out]).toString('base64url');
}

/** An earlier epoch's key, opened from a later one's record with its key; null where it does not open, or is not that epoch's. */
export function openBack(e: Epoch, key: Buffer, earlier: string): Buffer | null {
  const b = e.back.find((x) => x.epoch === earlier);
  if (!b) return null;
  const all = Buffer.from(b.sealed, 'base64url');
  if (all.length !== NONCE() + 32 + TAG()) return null;
  const out = Buffer.alloc(32);
  try {
    sodium.crypto_aead_xchacha20poly1305_ietf_decrypt(out, null, all.subarray(NONCE()), backAd(e.workspace, e.space, e.id, earlier), all.subarray(0, NONCE()), key);
  } catch {
    return null;
  }
  return epochId(e.workspace, e.space, out) === earlier ? out : null;
}

const epochText = (e: Omit<Epoch, 'sig'>) => Buffer.from(spaceEpochText(e.workspace, e.space, e.id, e.after, e.back.map((b) => `${b.epoch}:${b.sealed}`), e.by));
const lockboxText = (l: Omit<Lockbox, 'sig'>) => Buffer.from(spaceLockboxText(l.workspace, l.space, l.epoch, l.for, l.seal, l.sealed, l.by));

/** A new epoch of a space, following `earlier` (whose keys it seals), signed by `signer`: its record and its key. */
export function makeEpoch(workspace: string, space: string, signer: KeyPair, earlier: { id: string; key: Buffer }[]): { epoch: Epoch; key: Buffer } {
  const key = Buffer.alloc(sodium.crypto_aead_xchacha20poly1305_ietf_KEYBYTES);
  sodium.randombytes_buf(key);
  const id = epochId(workspace, space, key);
  const sorted = [...earlier].sort((a, b) => a.id.localeCompare(b.id));
  const unsigned: Omit<Epoch, 'sig'> = {
    v: 1, kind: 'epoch', workspace, space, id,
    after: sorted.map((e) => e.id),
    back: sorted.map((e) => ({ epoch: e.id, sealed: sealBack(workspace, space, id, key, e) })),
    by: signer.publicKey.toString('hex'),
  };
  return { epoch: { ...unsigned, sig: crypto.sign(epochText(unsigned), signer.secretKey).toString('hex') }, key };
}

/** An epoch's key sealed for a box key (hex), signed by `signer`. */
export function makeLockbox(workspace: string, space: string, epoch: string, key: Buffer, forKey: string, signer: KeyPair): Lockbox {
  const out = Buffer.alloc(key.length + sodium.crypto_box_SEALBYTES);
  sodium.crypto_box_seal(out, key, Buffer.from(forKey, 'hex'));
  const unsigned: Omit<Lockbox, 'sig'> = { v: 1, kind: 'lockbox', workspace, space, epoch, for: forKey, seal: SEAL, sealed: out.toString('base64url'), by: signer.publicKey.toString('hex') };
  return { ...unsigned, sig: crypto.sign(lockboxText(unsigned), signer.secretKey).toString('hex') };
}

/** An epoch's key from a lockbox, with the box key it is for; null where it is sealed otherwise, does not open, or is not the epoch's. */
export function openLockbox(l: Lockbox, box: BoxPair): Buffer | null {
  if (l.seal !== SEAL || l.for !== box.publicKey.toString('hex')) return null;
  const sealed = Buffer.from(l.sealed, 'base64url');
  if (sealed.length !== 32 + sodium.crypto_box_SEALBYTES) return null;
  const out = Buffer.alloc(32);
  if (!sodium.crypto_box_seal_open(out, sealed, box.publicKey, box.secretKey)) return null;
  return epochId(l.workspace, l.space, out) === l.epoch ? out : null;
}

const str = (v: unknown, re: RegExp, most = 4096): v is string => typeof v === 'string' && v.length <= most && re.test(v);
const verify = (text: Buffer, sig: string, by: string) => {
  try {
    return crypto.verify(text, Buffer.from(sig, 'hex'), Buffer.from(by, 'hex'));
  } catch {
    return false;
  }
};

/** The most epochs one follows: two or three made at once is already rare. */
const MOST_AFTER = 32;

/** A record as another device sent it, checked for its shape and its maker's signature; null where it is not one. */
export function readSpaceKeyRecord(v: unknown): SpaceKeyRecord | null {
  if (!v || typeof v !== 'object') return null;
  const r = v as Record<string, unknown>;
  if (r.v !== 1 || !str(r.workspace, /^[0-9a-f]{1,128}$/) || !str(r.space, SPACE) || !str(r.by, HEX64) || !str(r.sig, /^[0-9a-f]{128}$/)) return null;
  if (r.kind === 'epoch') {
    if (!str(r.id, HEX64) || !Array.isArray(r.after) || !Array.isArray(r.back) || r.after.length > MOST_AFTER || r.back.length !== r.after.length) return null;
    const after = r.after as unknown[];
    const back = r.back as unknown[];
    if (!after.every((a) => str(a, HEX64))) return null;
    const pairs = back.map((b) => (b && typeof b === 'object' ? (b as Record<string, unknown>) : {}));
    if (!pairs.every((b, i) => b.epoch === after[i] && str(b.sealed, B64, 200))) return null;
    const e: Epoch = { v: 1, kind: 'epoch', workspace: r.workspace, space: r.space, id: r.id, after: after as string[], back: pairs.map((b) => ({ epoch: b.epoch as string, sealed: b.sealed as string })), by: r.by, sig: r.sig };
    return verify(epochText(e), e.sig, e.by) ? e : null;
  }
  if (r.kind === 'lockbox') {
    if (!str(r.epoch, HEX64) || !str(r.for, HEX64) || !str(r.seal, /^[a-z0-9-]{1,40}$/) || !str(r.sealed, B64)) return null;
    const l: Lockbox = { v: 1, kind: 'lockbox', workspace: r.workspace, space: r.space, epoch: r.epoch, for: r.for, seal: r.seal, sealed: r.sealed, by: r.by, sig: r.sig };
    return verify(lockboxText(l), l.sig, l.by) ? l : null;
  }
  return null;
}

/** What a record says, as one key: the same record, the same key (a lockbox for the same epoch and box key, by the same maker, is the same). */
export const spaceKeyRecordKey = (r: SpaceKeyRecord): string =>
  r.kind === 'epoch' ? `epoch\0${r.space}\0${r.id}` : `lockbox\0${r.space}\0${r.epoch}\0${r.for}\0${r.by}`;

/** Which records of a space a device holds, as one hash (in any order). */
export function spaceDigest(records: readonly SpaceKeyRecord[]): string {
  return hashing('sha256').update(signedList([...new Set(records.map((r) => hashing('sha256').update(spaceKeyRecordKey(r)).digest('hex')))].sort())).digest('hex');
}

/**
 * A space's keys as its records say (one space's records). Which of its makers count is the caller's to say
 * (`counts`: a signing key that is a reader's now): an epoch by anyone else is no head to seal under, nor follows a
 * head, so no one but a reader can put a key of their own before readers to seal with. A key opened is checked against
 * its epoch's name, so a lockbox or record by anyone gives that epoch's key or none.
 */
export class SpaceKeys {
  private readonly epochs = new Map<string, Epoch>();
  private readonly lockboxes: Lockbox[] = [];
  private readonly opened = new Map<string, Buffer>();

  constructor(records: readonly SpaceKeyRecord[], private readonly counts: (signingKey: string) => boolean) {
    for (const r of records) {
      if (r.kind === 'epoch') this.epochs.set(r.id, r);
      else this.lockboxes.push(r);
    }
  }

  /** The epochs no counting epoch follows, made by a key that counts: those to seal under (several where made at once). */
  heads(): Epoch[] {
    const followed = new Set<string>();
    for (const e of this.epochs.values()) if (this.counts(e.by)) for (const a of e.after) followed.add(a);
    return [...this.epochs.values()].filter((e) => this.counts(e.by) && !followed.has(e.id)).sort((a, b) => a.id.localeCompare(b.id));
  }

  /**
   * The epochs no epoch follows, whoever made them: what a new epoch follows besides the heads, so that history stays
   * one chain where the device that made the latest is gone (its key no one's now). Never sealed under for that.
   */
  tips(): Epoch[] {
    const followed = new Set<string>();
    for (const e of this.epochs.values()) for (const a of e.after) followed.add(a);
    return [...this.epochs.values()].filter((e) => !followed.has(e.id)).sort((a, b) => a.id.localeCompare(b.id));
  }

  /** The box keys an epoch's key is sealed for, by lockboxes that count. */
  sealedFor(epoch: string): Set<string> {
    return new Set(this.lockboxes.filter((l) => l.epoch === epoch && this.counts(l.by)).map((l) => l.for));
  }

  /**
   * An epoch's key, opened with any of `boxes`: from a lockbox of it, or from a later epoch's record that seals it
   * (whose key is opened so in turn). Null where none opens it.
   */
  keyOf(epoch: string, boxes: readonly BoxPair[], seen = new Set<string>()): Buffer | null {
    const known = this.opened.get(epoch);
    if (known) return known;
    if (seen.has(epoch)) return null;
    seen.add(epoch);
    let key: Buffer | null = null;
    for (const l of this.lockboxes) {
      if (l.epoch !== epoch) continue;
      for (const b of boxes) if ((key = openLockbox(l, b))) break;
      if (key) break;
    }
    if (!key) {
      for (const later of this.epochs.values()) {
        if (!later.after.includes(epoch)) continue;
        const k = this.keyOf(later.id, boxes, seen);
        if (k && (key = openBack(later, k, epoch))) break;
      }
    }
    if (key) this.opened.set(epoch, key);
    return key;
  }

  /** An epoch's record, where held. */
  epoch(id: string): Epoch | null {
    return this.epochs.get(id) ?? null;
  }

  /** Every epoch held. */
  allEpochs(): Epoch[] {
    return [...this.epochs.values()];
  }
}
