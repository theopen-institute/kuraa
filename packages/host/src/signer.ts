// The one place a secret key signs, opens what was sealed to it, or seals with a space's key (0743, step 1): every
// signature Kuraa makes, every sealed box it opens and every pack block it seals goes through here, to the signer this
// host is given (SignerBackend: inside the host where there is no app, signerCore.ts; apart from it, as each platform's
// own comes). The signer reads each ask before it answers and holds the keys; the host names a key by its public half
// and a space's epoch key by the epoch's name (EpochKey), and never gets an epoch's key back.
//
// Until step 1c the host still reads most keys itself and hands each to the signer as it first uses it (`adopt`).
//
// The signer apart from the host (step 2: the desktop app's; step 3: the program a server's host is started by) is the
// one it was started with, said in its environment (signerPipe.ts); else the one inside it.
import { InHostSigner, SignRefused, XWING_PUBLIC, type BlockSeal, type KeyKind, type OpenedFor, type Role, type SignerBackend } from './signerCore.js';
import { signerGiven } from './signerPipe.js';

export { epochId, p256Signer, refusal, SignRefused, type BlockSeal, type KeyKind, type OpenedFor, type Role, type SignedLog, type SignerBackend } from './signerCore.js';
export { isXwing, XWING_SEAL, xwingSeal } from './signerCore.js';
export { SignerGone } from './signerPipe.js';

let backend: SignerBackend = (globalThis.process?.env ? signerGiven(globalThis.process.env) : null) ?? new InHostSigner();

/** The signer this host asks: the one inside it, unless it is given one apart from it. */
export const signer = (): SignerBackend => backend;

/** This host's signer set (the app's, a program's), in place of the one inside it; the one before, to put back. */
export function useSigner(given: SignerBackend): SignerBackend {
  const before = backend;
  backend = given;
  return before;
}

/**
 * A key the signer holds, named by its public half (HeldKey); or one the host still holds itself, with its secret, given
 * to the signer as it is first used.
 */
export type SigningKey = { publicKey: Buffer; secretKey?: Buffer };

/** A key held by the signer alone: its public half, and no secret for the host to read (0743, step 1c). */
export interface HeldKey {
  publicKey: Buffer;
  secretKey?: undefined;
}

const keyName = (kind: KeyKind, key: SigningKey): string =>
  key.secretKey ? backend.adopt(kind, key.secretKey, key.publicKey) : key.publicKey.toString('hex');

/** A key pair the host has read given to the signer to hold, the host keeping its public half alone. */
export function hold(kind: KeyKind, pair: { publicKey: Buffer; secretKey: Buffer }): HeldKey {
  backend.adopt(kind, pair.secretKey, pair.publicKey);
  return { publicKey: pair.publicKey };
}

/**
 * Why a key held for an act the person started may not sign a message (person.ts: the act's rules, signerActs.ts), or
 * null: as the app's signer refuses it (0743, step 5), refused here too, whichever signer answers, so that an act
 * declared wrongly is found where the host's own signer answers (development, the tests).
 */
let actCheck: ((key: string, message: Buffer) => string | null) | null = null;
export function checkActs(check: (key: string, message: Buffer) => string | null): void {
  actCheck = check;
}

/** `message` signed by `key` in its `role` (Ed25519), once read: refused (SignRefused) where the role signs no such message. */
export function sign(role: Role, key: SigningKey, message: Buffer | string): Buffer {
  const name = keyName('sign', key);
  const m = typeof message === 'string' ? Buffer.from(message) : message;
  const why = actCheck?.(name, m);
  if (why) throw new SignRefused(`Not signed: ${why}.`);
  return backend.sign(role, name, m);
}

/** `sign`, as hex: how a signature is kept in a record. */
export const signHex = (role: Role, key: SigningKey, message: Buffer | string): string => sign(role, key, message).toString('hex');

/** What was sealed to a box key (libsodium's sealed box) or an X-Wing key (`xwing-2`, for `purpose`: 0799), opened by it: null where it does not open. */
export const openSealed = (box: SigningKey, sealed: Buffer, purpose: OpenedFor): Buffer | null => backend.open(keyName(box.publicKey.length === XWING_PUBLIC ? 'xwing' : 'box', box), sealed, purpose);

/** A space's epoch key as the host knows it: the epoch's name alone, its key held by the signer. */
export type EpochKey = string & { readonly epochKey: unique symbol };

/** A new epoch's key for a space, made by the signer. */
export const makeEpochKey = (workspace: string, space: string): EpochKey => backend.epochMake(workspace, space) as EpochKey;

/** An earlier epoch's key sealed by a later one's (`ad` bound to it): a nonce, then the sealed key. */
export const sealBack = (later: EpochKey, earlier: EpochKey, ad: Buffer): Buffer => backend.epochSealBack(later, earlier, ad);

/** An earlier epoch's key, opened from a later one's record; null where it does not open or is not that epoch's. */
export const openBack = (later: EpochKey, sealedBack: Buffer, ad: Buffer, workspace: string, space: string, earlier: string): EpochKey | null =>
  backend.epochOpenBack(later, sealedBack, ad, workspace, space, earlier) ? (earlier as EpochKey) : null;

/** An epoch's key sealed for a box key (hex). */
export const sealLockbox = (epoch: EpochKey, forKey: string): Buffer => backend.lockboxSeal(epoch, forKey);

/** An epoch's key opened from a lockbox with a box key; null where it does not open or is not the epoch's. */
export const openLockboxWith = (box: SigningKey, sealed: Buffer, workspace: string, space: string, epoch: string): EpochKey | null =>
  backend.lockboxOpen(keyName(box.publicKey.length === XWING_PUBLIC ? 'xwing' : 'box', box), sealed, workspace, space, epoch) ? (epoch as EpochKey) : null;

/** A pack block's body sealed in place by an epoch's key, bound to its place. */
export const sealBlock = (epoch: EpochKey, place: Buffer, body: Buffer): BlockSeal => backend.blockSeal(epoch, place, body);

/** A pack block's body opened in place: false where it does not open. */
export const openBlock = (epoch: EpochKey, place: Buffer, body: Buffer, seal: BlockSeal): boolean => backend.blockOpen(epoch, place, body, seal);
