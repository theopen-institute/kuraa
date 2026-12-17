// This computer's keys that what is sealed to it is sealed to (decision 0454): its box key, an X25519 key pair of its own,
// and its X-Wing key (0755: ML-KEM-768 with X25519, safe from a quantum computer), each kept as storedKeys.ts keeps a
// key pair and held by the signer, which alone opens what is sealed to them. Your settings key reaches each computer of
// yours sealed to one of them (settingsKeys.ts), so without the identity's key; a server device's vault key reaches your
// devices so too (yourServers.ts). Sealing needs only the public half: sealTo, sealToKey (to an X-Wing key `xwing-2`,
// bound to what it is sealed for: 0802). Out of sealing.ts (0660).
import sodium from 'sodium-universal';
import { dirname, join } from 'node:path';
import { keyJson, writePrivate, type SecretPair } from './base/keys.js';
import { personStore } from './base/personStore.js';
import { heldPair, type StoredPair } from './storedKeys.js';
import { openSealed, type HeldKey, type OpenedFor, type SigningKey } from './signer.js';
import { xwingMake, xwingPublicOf, xwingSeal } from './signerCore.js';

/** A key as it is written and carried: 64 hex digits. */
const KEY_TEXT = /^[0-9a-f]{64}$/;

/** A box key pair, as made for a device not yet made (its secret written to that device's file). */
export interface BoxKeys {
  publicKey: Buffer;
  secretKey: Buffer;
}

/** Where it is kept, beside your identity's. */
export const boxFile = (person = personStore().personFile()) => join(dirname(person), 'box.json');

/** A box key pair from its secret half (hex), its public half made from it; null where it is not one. */
function boxFromSecret(secret: unknown): SecretPair | null {
  if (typeof secret !== 'string' || !KEY_TEXT.test(secret)) return null;
  const secretKey = Buffer.from(secret, 'hex');
  const publicKey = Buffer.alloc(sodium.crypto_box_PUBLICKEYBYTES);
  sodium.crypto_scalarmult_base(publicKey, secretKey);
  return { publicKey, secretKey };
}

/**
 * A box key, kept as storedKeys.ts keeps a key pair (0576: its secret half in the key store as `box/<public key>`, where
 * the app has one). Damaged, or not in the store its file names: a new one, which what is sealed to the old cannot
 * reach; another computer of yours seals to the new.
 */
const BOX: StoredPair = { kind: 'box', pair: boxFromSecret, damaged: 'replace' };

function makeBox(): SecretPair {
  const publicKey = Buffer.alloc(sodium.crypto_box_PUBLICKEYBYTES);
  const secretKey = Buffer.alloc(sodium.crypto_box_SECRETKEYBYTES);
  sodium.crypto_box_keypair(publicKey, secretKey);
  return { publicKey, secretKey };
}

/** This computer's box key, made the first time it is asked for; asked again meanwhile, the same one. Held by the signer. */
export async function boxKeys(person = personStore().personFile()): Promise<HeldKey> {
  return heldPair(boxFile(person), BOX, 'box', makeBox);
}

/** Where this computer's X-Wing key is kept (0755), beside its box key. */
export const xwingFile = (person = personStore().personFile()) => join(dirname(person), 'xwing.json');

/** An X-Wing key pair from its secret (a seed of 32 bytes, hex), its public half made from it; null where it is not one. */
function xwingFromSecret(secret: unknown): SecretPair | null {
  if (typeof secret !== 'string' || !KEY_TEXT.test(secret)) return null;
  const secretKey = Buffer.from(secret, 'hex');
  return { publicKey: xwingPublicOf(secretKey), secretKey };
}

/** An X-Wing key, kept as the box key is: damaged, or not in the store its file names, a new one, stated again. */
const XWING: StoredPair = { kind: 'xwing', pair: xwingFromSecret, damaged: 'replace' };

/**
 * This computer's X-Wing key (0755: ML-KEM-768 with X25519, what is sealed to it safe from a quantum computer), made the
 * first time it is asked for, held by the signer. Kept in the app's key store where it holds X-Wing keys (1.3), by the
 * signer program in its file on a server, else as box keys were before 0743 (its secret read here, given to the signer).
 */
export async function xwingKeys(person = personStore().personFile()): Promise<HeldKey> {
  return heldPair(xwingFile(person), XWING, 'xwing', xwingMake);
}

/** A box key made now, for a device not yet made (0702: a server device, its key named before it is made); kept by keepBoxKeys. */
export const newBoxKeys = (): BoxKeys => makeBox();

/**
 * A box key made before (newBoxKeys) kept beside `person`: the server device it was made for, now made. In its file, as a
 * server keeps a server device's signing key (no key store there).
 */
export function keepBoxKeys(person: string, pair: BoxKeys): Promise<void> {
  return writePrivate(boxFile(person), keyJson(pair));
}

/** An X-Wing key made now, for a device not yet made (0779: a server device, named as it is added); kept by keepXwingKeys. */
export const newXwingKeys = (): BoxKeys => xwingMake();

/** An X-Wing key made before (newXwingKeys) kept beside `person`, as its box key is (keepBoxKeys). */
export function keepXwingKeys(person: string, pair: BoxKeys): Promise<void> {
  return writePrivate(xwingFile(person), keyJson(pair));
}

/** Sealed to a box key's public half (libsodium's sealed box): only its secret half opens it. Base64url. */
export function sealTo(boxPublic: Buffer, plain: Buffer): string {
  const out = Buffer.alloc(plain.length + sodium.crypto_box_SEALBYTES);
  sodium.crypto_box_seal(out, plain, boxPublic);
  return out.toString('base64url');
}

/**
 * `plain` sealed to a key (hex), for `purpose`: a box key, as sealTo (bound to nothing); an X-Wing key (0755), `xwing-2`,
 * bound to `purpose` and the key (signerCore.ts, xwingSeal: 0802); as text either way. Opened by openSealedTo with the
 * key's own pair, whichever it is, for the same purpose.
 */
export function sealToKey(key: string, plain: Buffer, purpose: OpenedFor): string {
  // TRANSITION(0870, until 0.33): to a box key, bound to nothing (0802), for a device that names no X-Wing key: from
  // 0.33 refused, as the signer's `open` gives the host nothing from a box key then.
  return key.length === 2432 ? xwingSeal(Buffer.from(key, 'hex'), plain, purpose).toString('base64url') : sealTo(Buffer.from(key, 'hex'), plain);
}

/** What was sealed to this box key (or X-Wing key) for `purpose`, or null where it does not open with it. */
export function openSealedTo(box: SigningKey, text: string, purpose: OpenedFor): Buffer | null {
  return openSealed(box, Buffer.from(text, 'base64url'), purpose);
}
