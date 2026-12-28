// A space's keys, by epoch (0073, step 2): what readers' devices seal a space's packs with (sealedPacks.ts, step 3),
// and what opens them. Pure: records in, keys out; spaceKeyring.ts keeps them and passes them on (among readers'
// devices, and in a sealed workspace through carriers too). The keys themselves are the signer's (0743): the host names
// an epoch by its id, and never holds its key.
//
// - An **epoch** is a key of 32 random bytes, named by a hash of it with its workspace and space, so whoever opens a
//   key can tell it is the epoch's and not one put in its place. Its record (signed by the device that made it) names
//   the epochs it follows and seals each of their keys with its own (XChaCha20-Poly1305), so whoever holds the latest
//   key opens the whole history, and a new reader needs one key. Two made at once are both heads; the next follows both.
// - A **lockbox** is an epoch's key sealed for one box key (libsodium's sealed box): a device's, as its person's
//   statement for it names it, or a person's backup key (backupKey.ts), so that a recovery opens their spaces too. It
//   says how it is sealed (`seal`), so that another way can come beside it without a break; one sealed a way not known
//   here is kept and passed on, never opened. Against a quantum computer (0755): `xwing-2`, to a device's X-Wing key as
//   its identity named it, bound to the epoch and the key (0802; `xwing-1`, from before, still opened), the lockbox naming
//   the key by a hash of it (lockboxFor: 64 hex digits, as a box key); such lockboxes, and epochs, carriers keep and pass
//   on too (carriable), where X25519 ones go among readers' devices alone.
import crypto from 'hypercore-crypto';
import { signedList, spaceEpochText, spaceLockboxText } from '@kuraa-writer/kernel/signed';
import { hashing } from '../base/crypto.js';
import type { KeyPair } from '../base/keys.js';
import { makeEpochKey, openBack as openSealedBack, openLockboxWith, sealBack, sealLockbox, signHex, XWING_SEAL, type EpochKey } from '../signer.js';

/** How a lockbox is sealed here: libsodium's sealed box to an X25519 key. */
export const SEAL = 'x25519-sealed-box';
/**
 * Or to an X-Wing key (0755): its ciphertext, a nonce, XChaCha20-Poly1305 under its secret, bound to the epoch and the
 * key (0802: `xwing-2`; signerCore.ts, xwingSeal).
 */
export { XWING_SEAL };
// Lockboxes sealed `xwing-1` before 0802 (bound to nothing): opened, kept and carried still, for good (0754), as dropping
// them would lose the epochs' keys they hold.
const XWING_BEFORE = 'xwing-1';

/** Whether a lockbox says it is sealed to an X-Wing key: `xwing-2`, or `xwing-1` from before. */
const xwingSealed = (seal: string): boolean => seal === XWING_SEAL || seal === XWING_BEFORE;

/** An X-Wing key's public half, hex: 1216 bytes. */
const isXwingHex = (key: string) => key.length === 2432;

/** What a lockbox for `key` names it by (`for`): a box key itself; an X-Wing key by a hash of it, as long as a box key. */
export const lockboxFor = (key: string): string => (isXwingHex(key) ? hashing('sha256').update(`kuraa-xwing-for\0${key}`).digest('hex') : key);

/** Whether a carrier keeps and passes on a record (0755): an epoch, or a lockbox sealed against a quantum computer. */
export const carriable = (r: SpaceKeyRecord): boolean => r.kind === 'epoch' || xwingSealed(r.seal);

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

/** A key that opens something: a box key (a device's, held by the signer; or a backup key in hand). */
export type BoxPair = { publicKey: Buffer; secretKey?: Buffer };

/** An epoch's name: its key, its workspace and its space, hashed (the signer's, which holds the key). */
export { epochId } from '../signer.js';

const backAd = (workspace: string, space: string, epoch: string, earlier: string) => Buffer.from(`kuraa-space-epoch-back\0${workspace}\0${space}\0${epoch}\0${earlier}`);

/** An earlier epoch's key, opened from a later one's record with its key; null where it does not open, or is not that epoch's. */
export function openBack(e: Epoch, key: EpochKey, earlier: string): EpochKey | null {
  const b = e.back.find((x) => x.epoch === earlier);
  if (!b) return null;
  return openSealedBack(key, Buffer.from(b.sealed, 'base64url'), backAd(e.workspace, e.space, e.id, earlier), e.workspace, e.space, earlier);
}

const epochText = (e: Omit<Epoch, 'sig'>) => Buffer.from(spaceEpochText(e.workspace, e.space, e.id, e.after, e.back.map((b) => `${b.epoch}:${b.sealed}`), e.by));
const lockboxText = (l: Omit<Lockbox, 'sig'>) => Buffer.from(spaceLockboxText(l.workspace, l.space, l.epoch, l.for, l.seal, l.sealed, l.by));

/** The most epochs one follows: two or three made at once is already rare. */
export const MOST_AFTER = 32;

/**
 * A new epoch of a space, following `earlier` (whose keys it seals), signed by `signer`: its record and its key (the
 * signer's). At most MOST_AFTER of them, the first given (the caller's: heads before other tips): a record following
 * more is no one's (readSpaceKeyRecord), so epochs made by the dozen (a reader's device at fault, or one taken) would
 * otherwise leave every later epoch unread, by this device too; those left out are followed by the next.
 */
export function makeEpoch(workspace: string, space: string, signer: KeyPair, earlier: { id: string; key: EpochKey }[]): { epoch: Epoch; key: EpochKey } {
  const key = makeEpochKey(workspace, space);
  const id: string = key;
  const sorted = earlier.slice(0, MOST_AFTER).sort((a, b) => a.id.localeCompare(b.id));
  const unsigned: Omit<Epoch, 'sig'> = {
    v: 1, kind: 'epoch', workspace, space, id,
    after: sorted.map((e) => e.id),
    back: sorted.map((e) => ({ epoch: e.id, sealed: sealBack(key, e.key, backAd(workspace, space, id, e.id)).toString('base64url') })),
    by: signer.publicKey.toString('hex'),
  };
  return { epoch: { ...unsigned, sig: signHex('device', signer, epochText(unsigned)) }, key };
}

/** An epoch's key sealed for a box key or an X-Wing key (hex: 0755, `xwing-2`), signed by `signer`. */
export function makeLockbox(workspace: string, space: string, epoch: string, key: EpochKey, forKey: string, signer: KeyPair): Lockbox {
  const sealed = sealLockbox(key, forKey).toString('base64url');
  const seal = isXwingHex(forKey) ? XWING_SEAL : SEAL;
  const unsigned: Omit<Lockbox, 'sig'> = { v: 1, kind: 'lockbox', workspace, space, epoch, for: lockboxFor(forKey), seal, sealed, by: signer.publicKey.toString('hex') };
  return { ...unsigned, sig: signHex('device', signer, lockboxText(unsigned)) };
}

/** An epoch's key from a lockbox, with the box key (or X-Wing key) it is for; null where it is sealed otherwise, does not open, or is not the epoch's. */
export function openLockbox(l: Lockbox, box: BoxPair): EpochKey | null {
  const key = box.publicKey.toString('hex');
  if (!(isXwingHex(key) ? xwingSealed(l.seal) : l.seal === SEAL) || l.for !== lockboxFor(key)) return null;
  return openLockboxWith(box, Buffer.from(l.sealed, 'base64url'), l.workspace, l.space, l.epoch);
}

const str = (v: unknown, re: RegExp, most = 4096): v is string => typeof v === 'string' && v.length <= most && re.test(v);
const verify = (text: Buffer, sig: string, by: string) => {
  try {
    return crypto.verify(text, Buffer.from(sig, 'hex'), Buffer.from(by, 'hex'));
  } catch {
    return false;
  }
};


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
  private readonly opened = new Map<string, EpochKey>();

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

  /** Whether no lockbox of an epoch is held here, by anyone: as far as this device knows, sealed for no one (0868, step 7). */
  sealedForNone(epoch: string): boolean {
    return !this.lockboxes.some((l) => l.epoch === epoch);
  }

  /**
   * An epoch's key, opened with any of `boxes`: from a lockbox of it, or from a later epoch's record that seals it
   * (whose key is opened so in turn). Null where none opens it.
   */
  keyOf(epoch: string, boxes: readonly BoxPair[], seen = new Set<string>()): EpochKey | null {
    const known = this.opened.get(epoch);
    if (known) return known;
    if (seen.has(epoch)) return null;
    seen.add(epoch);
    let key: EpochKey | null = null;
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
