// The host's one crypto interface (0321): what it makes itself (HKDF, a random integer) as Node makes it, and sealing
// that opens only what it sealed.
import { createCipheriv, createHash, hkdfSync } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { hashing, hkdf, keyedHashing, openWith, randomBytes, randomInt, sameSecret, sealWith } from '../src/base/crypto.js';

describe('the host\'s crypto (0321)', () => {
  it('hashes and keys as Node does', () => {
    expect(hashing('sha256').update('a').update(Buffer.from('b')).digest('hex')).toBe(createHash('sha256').update('ab').digest('hex'));
    expect(hashing('sha1').update('blob 0\0').digest('hex')).toBe('e69de29bb2d1d6434b8b29ae775ad8c2e48c5391');
    expect(keyedHashing('sha256', 'key').update('The quick brown fox jumps over the lazy dog').digest('hex')).toBe('f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8');
  });

  it('derives keys as Node\'s HKDF does, with a salt or none, of any length', () => {
    for (const [digest, salt, size] of [['sha256', '', 32], ['sha256', 'salt', 42], ['sha1', 'pepper', 20], ['sha512', '', 100]] as const) {
      const ikm = randomBytes(32);
      expect(hkdf(digest, ikm, salt, 'kuraa info', size)).toEqual(Buffer.from(hkdfSync(digest, ikm, salt, 'kuraa info', size)));
    }
    expect(() => hkdf('sha256', 'x', '', '', 255 * 32 + 1)).toThrow(RangeError);
  });

  it('draws integers in the range, each one', () => {
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i++) {
      const n = randomInt(3, 9);
      expect(n).toBeGreaterThanOrEqual(3);
      expect(n).toBeLessThan(9);
      seen.add(n);
    }
    expect(seen.size).toBe(6);
    expect(randomInt(1)).toBe(0);
    expect(() => randomInt(5, 5)).toThrow(RangeError);
  });

  it('compares secrets: the same, different, of different lengths', () => {
    expect(sameSecret(Buffer.from('abc'), Buffer.from('abc'))).toBe(true);
    expect(sameSecret(Buffer.from('abc'), Buffer.from('abd'))).toBe(false);
    expect(sameSecret(Buffer.from('abc'), Buffer.from('abcd'))).toBe(false);
  });

  for (const cipher of ['chacha20-poly1305', 'aes-256-gcm'] as const) {
    it(`seals with ${cipher}: opened with its key, nonce and associated data alone, and not once changed`, () => {
      const key = randomBytes(32);
      const nonce = randomBytes(12);
      const aad = Buffer.from('kuraa test');
      const sealed = sealWith(cipher, key, nonce, 'a secret line', aad);
      expect(sealed.length).toBe('a secret line'.length + 16);
      expect(openWith(cipher, key, nonce, sealed, aad)?.toString('utf8')).toBe('a secret line');
      expect(openWith(cipher, randomBytes(32), nonce, sealed, aad)).toBeNull();
      expect(openWith(cipher, key, randomBytes(12), sealed, aad)).toBeNull();
      expect(openWith(cipher, key, nonce, sealed, Buffer.from('another'))).toBeNull();
      const changed = Buffer.from(sealed);
      changed[0] = changed[0]! ^ 1;
      expect(openWith(cipher, key, nonce, changed, aad)).toBeNull();
      expect(openWith(cipher, key, nonce, sealed.subarray(0, 10), aad)).toBeNull();
    });
  }

  it('seals as Node\'s cipher does, so what was sealed before opens', () => {
    const key = randomBytes(32);
    const nonce = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', key, nonce);
    c.setAAD(Buffer.from('name'));
    const before = Buffer.concat([c.update('kept', 'utf8'), c.final(), c.getAuthTag()]);
    expect(sealWith('aes-256-gcm', key, nonce, 'kept', Buffer.from('name'))).toEqual(before);
  });
});
