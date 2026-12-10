// The kinds of key an identity may have (decision 0454): Ed25519, as every key has been, and P-256, which the secure
// chip of a Mac, an iPhone, a TPM or StrongBox makes and signs with, so that an identity's key can never be copied. Told
// apart by their form: an Ed25519 key is 32 bytes (64 hex digits); a P-256 key is its point compressed, 33 bytes, the
// first 02 or 03 (66 hex digits). Both sign in 64 bytes. Signing keys, device keys and servers' keys stay Ed25519.
//
// A P-256 signature is ECDSA over SHA-256, in its compact form (r and s, 32 bytes each), and only with s in the lower
// half: ECDSA lets anyone turn one signature into a second, as good (s into n - s), and an event's hash is taken over
// its signature, so a second form of one event would be a second event at its place, and the identity in dispute.
// The chip signs as it will; the signature is made low before it is kept (`lowS`).
import { p256 } from '@noble/curves/nist.js';
import crypto from 'hypercore-crypto';
import * as z from 'zod';
import { isSignature } from './shapes.js';

/** An Ed25519 key, hex. */
export const ED25519_KEY = /^[0-9a-f]{64}$/;
/** A P-256 key, compressed, hex. */
export const P256_KEY = /^0[23][0-9a-f]{64}$/;

/** An identity's key, of either kind (0454). */
export const identityKey = z.string().refine((k) => ED25519_KEY.test(k) || P256_KEY.test(k));

/** Whether a key is P-256. */
export const isP256 = (key: string): boolean => P256_KEY.test(key);

/** Whether `sig` is `key`'s signature over `message`, whichever kind `key` is. */
export function verifyBy(key: string, message: Uint8Array, sig: Uint8Array): boolean {
  if (sig.length !== 64) return false;
  if (P256_KEY.test(key)) {
    try {
      return p256.verify(sig, message, Buffer.from(key, 'hex'), { lowS: true, prehash: true, format: 'compact' });
    } catch {
      return false;
    }
  }
  return ED25519_KEY.test(key) && crypto.verify(Buffer.from(message), Buffer.from(sig), Buffer.from(key, 'hex'));
}

/** Hex in, as the fields of records and events are. */
export const verifyHex = (key: string, message: Uint8Array, sig: string): boolean => isSignature(sig) && verifyBy(key, message, Buffer.from(sig, 'hex'));

/** A key that signs, wherever its secret half is (here, a key store, a secure chip): its public half, hex, and a signature. */
export interface Signer {
  publicKey: string;
  sign(message: Uint8Array): Buffer | Promise<Buffer>;
}

/** An Ed25519 key pair as a signer. */
export const edSigner = (pair: { publicKey: Buffer; secretKey: Buffer }): Signer => ({
  publicKey: pair.publicKey.toString('hex'),
  sign: (m) => crypto.sign(Buffer.from(m), pair.secretKey),
});

/**
 * A P-256 key pair kept in software, as a signer: for tests, and for a device whose chip a test stands in for. A chip's
 * own key signs through the platform, its signature made low (`lowS`) before it is kept.
 */
export function p256Signer(secret = p256.utils.randomSecretKey()): Signer & { secretKey: Uint8Array } {
  return {
    secretKey: secret,
    publicKey: Buffer.from(p256.getPublicKey(secret, true)).toString('hex'),
    sign: (m) => Buffer.from(p256.sign(m, secret, { lowS: true, prehash: true, format: 'compact' })),
  };
}

/** A P-256 signature (compact, r and s) with s made low, as one is kept: the one form of it. */
export function lowS(sig: Uint8Array): Buffer {
  const s = p256.Signature.fromBytes(sig, 'compact');
  return Buffer.from((s.hasHighS() ? new p256.Signature(s.r, p256.Point.CURVE().n - s.s) : s).toBytes('compact'));
}
