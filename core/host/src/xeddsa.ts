// XEdDSA (0806, step 4): a signature by an X25519 key, as Signal specifies it (https://signal.org/docs/specifications/xeddsa/),
// so that a person's backup key, which their identity's log names and which only their recovery key makes, can say what
// its X-Wing half is. No maintained package does it; @noble/curves does the arithmetic, and the check is Ed25519's own
// (noble's, strict): the X25519 key turned into the Edwards key whose sign bit is 0, as XEdDSA has it. Only the signing is
// written here, so a mistake in it makes signatures that do not hold, never one that holds where it should not.
//
// The nonce is XEdDSA's hash over the secret and the message with `Z` fixed (64 zero bytes): deterministic, as Ed25519's
// own is, so the same backup key says the same thing in the same words on every device that makes it (records.ts keeps
// it once).
import { ed25519 } from '@noble/curves/ed25519.js';
import { hashing } from './base/crypto.js';

const Point = ed25519.Point;
const Fp = Point.Fp;
const Fn = Point.Fn;

const le = (b: Uint8Array): bigint => {
  let n = 0n;
  for (let i = b.length - 1; i >= 0; i--) n = (n << 8n) | BigInt(b[i]!);
  return n;
};

const le32 = (n: bigint): Buffer => {
  const out = Buffer.alloc(32);
  for (let i = 0; i < 32; i++, n >>= 8n) out[i] = Number(n & 0xffn);
  return out;
};

const sha512 = (...parts: Uint8Array[]): Buffer => {
  const h = hashing('sha512');
  for (const p of parts) h.update(p);
  return h.digest();
};

/** XEdDSA's hash1 prefix: 0xFE then 31 bytes of 0xFF, kept apart from Ed25519's own hashes. */
const HASH1 = Buffer.from([0xfe, ...Array<number>(31).fill(0xff)]);
const Z = Buffer.alloc(64);

/** An X25519 secret key as X25519 uses it (clamped): the Edwards key pair whose public half has sign bit 0, A and a. */
function keyPairOf(secret: Uint8Array): { A: Buffer; a: bigint } {
  if (secret.length !== 32) throw new Error('Not an X25519 secret key');
  const k = Buffer.from(secret);
  k[0]! &= 248;
  k[31]! &= 127;
  k[31]! |= 64;
  const scalar = Fn.create(le(k));
  k.fill(0);
  const E = Buffer.from(Point.BASE.multiply(scalar).toBytes());
  const negative = (E[31]! & 0x80) !== 0;
  E[31]! &= 0x7f;
  return { A: E, a: negative ? Fn.neg(scalar) : scalar };
}

/** `message` signed by the X25519 secret key `secret`: R and s, 64 bytes. */
export function xeddsaSign(secret: Uint8Array, message: Uint8Array): Buffer {
  const { A, a } = keyPairOf(secret);
  const r = Fn.create(le(sha512(HASH1, le32(a), message, Z)));
  const R = Buffer.from(Point.BASE.multiply(r).toBytes());
  const h = Fn.create(le(sha512(R, A, message)));
  return Buffer.concat([R, le32(Fn.add(r, Fn.mul(h, a)))]);
}

/** The Edwards key (sign bit 0) of an X25519 public key: y = (u - 1) / (u + 1); null where it is none. */
export function edwardsOf(publicKey: Uint8Array): Buffer | null {
  if (publicKey.length !== 32) return null;
  const u = le(publicKey);
  if (u >= Fp.ORDER || u === Fp.ORDER - 1n) return null;
  const y = Fp.div(Fp.sub(u, 1n), Fp.add(u, 1n));
  return le32(y);
}

/** Whether `signature` is the X25519 public key `publicKey`'s, over `message`. */
export function xeddsaVerify(publicKey: Uint8Array, message: Uint8Array, signature: Uint8Array): boolean {
  const A = edwardsOf(publicKey);
  if (!A || signature.length !== 64) return false;
  try {
    return ed25519.verify(signature, message, A, { zip215: false });
  } catch {
    return false;
  }
}
