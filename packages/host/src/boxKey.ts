// This computer's box key (decision 0454): an X25519 key pair of its own, your settings key sealed to its public half
// (settingsKeys.ts), so the key reaches each computer of yours without the identity's key. Out of sealing.ts (0660).
import sodium from 'sodium-universal';
import { dirname, join } from 'node:path';
import { keyJson, writePrivate, type KeyPair } from './keys.js';
import { personFile } from './peers/person.js';
import { storedPair, type StoredPair } from './storedKeys.js';

/** A key as it is written and carried: 64 hex digits. */
const KEY_TEXT = /^[0-9a-f]{64}$/;

/** A box key pair. */
export interface BoxKeys {
  publicKey: Buffer;
  secretKey: Buffer;
}

/** Where it is kept, beside your identity's. */
export const boxFile = (person = personFile()) => join(dirname(person), 'box.json');

/** A box key pair from its secret half (hex), its public half made from it; null where it is not one. */
function boxFromSecret(secret: unknown): KeyPair | null {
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

function makeBox(): KeyPair {
  const publicKey = Buffer.alloc(sodium.crypto_box_PUBLICKEYBYTES);
  const secretKey = Buffer.alloc(sodium.crypto_box_SECRETKEYBYTES);
  sodium.crypto_box_keypair(publicKey, secretKey);
  return { publicKey, secretKey };
}

/** This computer's box key, made the first time it is asked for; asked again meanwhile, the same one. */
export function boxKeys(person = personFile()): Promise<BoxKeys> {
  return storedPair(boxFile(person), BOX, makeBox);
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

/** Sealed to a box key's public half (libsodium's sealed box): only its secret half opens it. Base64url. */
export function sealTo(boxPublic: Buffer, plain: Buffer): string {
  const out = Buffer.alloc(plain.length + sodium.crypto_box_SEALBYTES);
  sodium.crypto_box_seal(out, plain, boxPublic);
  return out.toString('base64url');
}

/** What was sealed to this box key, or null where it does not open with it. */
export function openSealedTo(box: BoxKeys, text: string): Buffer | null {
  const sealed = Buffer.from(text, 'base64url');
  if (sealed.length < sodium.crypto_box_SEALBYTES) return null;
  const out = Buffer.alloc(sealed.length - sodium.crypto_box_SEALBYTES);
  return sodium.crypto_box_seal_open(out, sealed, box.publicKey, box.secretKey) ? out : null;
}
