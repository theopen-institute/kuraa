// XEdDSA (0806, step 4): signatures by an X25519 key, checked against libsodium, an implementation of its own.
import { describe, expect, it } from 'vitest';
import sodium from 'sodium-universal';
import { edwardsOf, xeddsaSign, xeddsaVerify } from '../src/xeddsa.js';

/** libsodium's Ed25519, which the app's own declarations leave out (vendor.d.ts): the check of an implementation of its own. */
const ed = sodium as unknown as {
  crypto_sign_verify_detached(sig: Buffer, m: Buffer, pk: Buffer): boolean;
  crypto_sign_keypair(pk: Buffer, sk: Buffer): void;
  crypto_sign_ed25519_pk_to_curve25519(u: Buffer, pk: Buffer): void;
};

function x25519Pair(): { publicKey: Buffer; secretKey: Buffer } {
  const secretKey = Buffer.alloc(32);
  sodium.randombytes_buf(secretKey);
  const publicKey = Buffer.alloc(32);
  sodium.crypto_scalarmult_base(publicKey, secretKey);
  return { publicKey, secretKey };
}

describe('XEdDSA (0806)', () => {
  it('signs with an X25519 key what its public half checks, and libsodium’s Ed25519 too', () => {
    for (let i = 0; i < 32; i++) {
      const k = x25519Pair();
      const m = Buffer.from(`message ${i}`);
      const sig = xeddsaSign(k.secretKey, m);
      expect(xeddsaVerify(k.publicKey, m, sig)).toBe(true);
      // An implementation of its own: the Edwards key, as XEdDSA makes it from the X25519 key, checks it as Ed25519 does.
      expect(ed.crypto_sign_verify_detached(sig, m, edwardsOf(k.publicKey)!)).toBe(true);
    }
  });

  it('turns an X25519 key into the Edwards key it came from, its sign bit 0', () => {
    for (let i = 0; i < 16; i++) {
      const pk = Buffer.alloc(32);
      const sk = Buffer.alloc(64);
      ed.crypto_sign_keypair(pk, sk);
      const u = Buffer.alloc(32);
      ed.crypto_sign_ed25519_pk_to_curve25519(u, pk);
      const want = Buffer.from(pk);
      want[31]! &= 0x7f;
      expect(edwardsOf(u)).toEqual(want);
    }
  });

  it('is the same each time: the same key says the same thing in the same words', () => {
    const k = x25519Pair();
    expect(xeddsaSign(k.secretKey, Buffer.from('m'))).toEqual(xeddsaSign(k.secretKey, Buffer.from('m')));
  });

  it('holds for nothing else: another message, another key, a byte changed', () => {
    const k = x25519Pair();
    const m = Buffer.from('the backup key’s X-Wing half');
    const sig = xeddsaSign(k.secretKey, m);
    expect(xeddsaVerify(k.publicKey, Buffer.from('another'), sig)).toBe(false);
    expect(xeddsaVerify(x25519Pair().publicKey, m, sig)).toBe(false);
    for (const at of [0, 31, 32, 63]) {
      const bad = Buffer.from(sig);
      bad[at]! ^= 1;
      expect(xeddsaVerify(k.publicKey, m, bad)).toBe(false);
    }
    expect(xeddsaVerify(k.publicKey, m, sig.subarray(0, 63))).toBe(false);
    expect(xeddsaVerify(Buffer.alloc(32, 0xff), m, sig)).toBe(false);
  });
});
