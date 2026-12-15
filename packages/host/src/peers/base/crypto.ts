// The host's cryptography, through one interface (0221's step 4, 0321), in the sync core's leaf (peers/base, 0792 R2):
// what it hashes, keys, draws at random and seals, and nothing else of a runtime's crypto. Each is made with the
// runtime's own native crypto: Node's on a computer or a server, Bare's on a phone (the bundle maps `node:crypto` to
// bare-crypto, 0265). What one of them lacks (Bare: HKDF, a random integer) is made here of what both have (HMAC,
// random bytes), so neither needs a fill. Synchronous, as the host's callers are: it hashes what it writes to name it,
// on busy paths. Signatures and the keys of identities are hypercore-crypto's (libsodium's, native on both).
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes as nativeRandomBytes, timingSafeEqual } from 'node:crypto';

/** The digests the host uses: SHA-1 where git's object names are, SHA-512 where a signature is made of a digest, SHA-256 everywhere else. */
export type Digest = 'sha1' | 'sha256' | 'sha512';

/** A hash under way: given its input a piece at a time, then said. */
export interface Hashing {
  update(data: string | Uint8Array): Hashing;
  digest(): Buffer;
  digest(encoding: 'hex' | 'base64' | 'base64url'): string;
}

/** A hash of `digest`, its input given by `update`. */
export function hashing(digest: Digest): Hashing {
  return createHash(digest) as Hashing;
}

/** An HMAC of `digest` with `key`, its input given by `update`. */
export function keyedHashing(digest: Digest, key: string | Uint8Array): Hashing {
  return createHmac(digest, key) as Hashing;
}

/** `size` bytes from the runtime's secure random source. */
export function randomBytes(size: number): Buffer {
  return nativeRandomBytes(size);
}

/** An integer from `min` (0 if one bound is given) up to, not including, `max`, every one as likely. */
export function randomInt(min: number, max?: number): number {
  if (max === undefined) [min, max] = [0, min];
  const range = max - min;
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || range <= 0 || range > 2 ** 48) throw new RangeError(`randomInt(${min}, ${max}): not a range it takes`);
  // Six random bytes, drawn again past the last whole multiple of the range: none more likely than another.
  const limit = 2 ** 48 - (2 ** 48 % range);
  for (;;) {
    const v = nativeRandomBytes(6).readUIntBE(0, 6);
    if (v < limit) return min + (v % range);
  }
}

/** Whether two secrets are the same, in a time that does not tell where they differ; of different lengths, not. */
export function sameSecret(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && timingSafeEqual(a, b);
}

/** HKDF (RFC 5869): `size` bytes of key from `ikm`, by HMAC of `digest`. */
export function hkdf(digest: Digest, ikm: Uint8Array | string, salt: Uint8Array | string, info: Uint8Array | string, size: number): Buffer {
  const bytes = (v: Uint8Array | string) => (typeof v === 'string' ? Buffer.from(v, 'utf8') : Buffer.from(v));
  const length = { sha1: 20, sha256: 32, sha512: 64 }[digest];
  if (size > 255 * length) throw new RangeError(`hkdf: ${size} bytes is more than ${digest} gives`);
  const prk = createHmac(digest, bytes(salt).length ? bytes(salt) : Buffer.alloc(length)).update(bytes(ikm)).digest();
  const out = Buffer.alloc(size);
  let previous = Buffer.alloc(0);
  for (let i = 0, at = 0; at < size; i++) {
    previous = createHmac(digest, prk).update(Buffer.concat([previous, bytes(info), Buffer.from([i + 1])])).digest();
    at += previous.copy(out, at);
  }
  return out;
}

/** The sealing ciphers the host uses (authenticated: what is sealed can be neither read nor changed unnoticed). */
export type Sealing = 'chacha20-poly1305' | 'aes-256-gcm';

/**
 * `plain` sealed with `cipher` (a 32-byte key; a 12-byte nonce never used twice with it), bound to `aad` if given: the
 * sealed bytes, then the 16-byte tag.
 */
export function sealWith(cipher: Sealing, key: Uint8Array, nonce: Uint8Array, plain: Uint8Array | string, aad?: Uint8Array): Buffer {
  // (Typed as GCM, as Node's types have it: ChaCha20-Poly1305's cipher has the same calls.)
  const c = createCipheriv(cipher as 'aes-256-gcm', key, nonce, { authTagLength: 16 });
  if (aad) c.setAAD(aad);
  return Buffer.concat([c.update(typeof plain === 'string' ? Buffer.from(plain, 'utf8') : plain), c.final(), c.getAuthTag()]);
}

/** What `sealWith` sealed, opened; null if not sealed with this cipher, key, nonce and `aad`, or changed since. */
export function openWith(cipher: Sealing, key: Uint8Array, nonce: Uint8Array, sealed: Uint8Array, aad?: Uint8Array): Buffer | null {
  if (sealed.length < 16) return null;
  try {
    const d = createDecipheriv(cipher as 'aes-256-gcm', key, nonce, { authTagLength: 16 });
    if (aad) d.setAAD(aad);
    d.setAuthTag(sealed.subarray(sealed.length - 16));
    return Buffer.concat([d.update(sealed.subarray(0, sealed.length - 16)), d.final()]);
  } catch {
    return null;
  }
}
