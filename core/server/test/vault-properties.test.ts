// What a server keeps sealed for its people, as properties (0709, 0702 M2; 0792 A4): a vault key wrapped by a passkey's
// PRF, a session's token or the server's recovery key opens only with that secret and for what it was wrapped for; a
// secret sealed in a vault, or by the accounts' key, only with that key and for its place; anything changed in what is
// kept opens nothing. And an address as accounts are named by it carries nothing a mail's headers could be split by.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { openFromVault, sealInVault, unwrapVault, wrapVault } from '../src/vault.js';
import { openSecret, sealSecret } from '../src/accountsKey.js';
import { emailOf } from '../src/accounts.js';

const key = fc.uint8Array({ minLength: 32, maxLength: 32 }).map((b) => Buffer.from(b));
const about = fc.string({ maxLength: 80 });

/** A kept value with one character of its body changed (after its prefix; not its last, whose low bits base64 may not use). */
const changed = (v: string, prefix: number, at: number) => {
  const i = prefix + (at % (v.length - prefix - 1));
  return v.slice(0, i) + (v[i] === 'A' ? 'B' : 'A') + v.slice(i + 1);
};

describe('what a server keeps sealed (properties)', () => {
  it('unwraps a vault key only by the secret and the purpose it was wrapped for', () => {
    fc.assert(fc.property(key, key, key, about, about, fc.nat(), (vault, secret, other, a, b, at) => {
      const wrapped = wrapVault(vault, secret, a);
      expect(unwrapVault(wrapped, secret, a)).toEqual(vault);
      if (!other.equals(secret)) expect(unwrapVault(wrapped, other, a)).toBeNull();
      if (a !== b) expect(unwrapVault(wrapped, secret, b)).toBeNull();
      expect(unwrapVault(changed(wrapped, 'wrap1:'.length, at), secret, a)).toBeNull();
    }));
  });

  it('opens a secret sealed in a vault only by that vault key, for that place', () => {
    fc.assert(fc.property(key, key, fc.string({ maxLength: 200 }), about, about, fc.nat(), (vault, other, secret, a, b, at) => {
      const sealed = sealInVault(vault, secret, a);
      expect(openFromVault(vault, sealed, a)).toBe(secret);
      if (!other.equals(vault)) expect(openFromVault(other, sealed, a)).toBeNull();
      if (a !== b) expect(openFromVault(vault, sealed, b)).toBeNull();
      expect(openFromVault(vault, changed(sealed, 'vault1:'.length, at), a)).toBeNull();
      // A vault key wrapped is not a secret sealed in a vault, nor the other way round.
      expect(openFromVault(vault, wrapVault(vault, vault, a), a)).toBeNull();
      expect(unwrapVault(sealed, vault, a)).toBeNull();
    }));
  });

  it('opens what the accounts’ key sealed only by that key, for that place', () => {
    fc.assert(fc.property(key, key, fc.string({ maxLength: 200 }), about, about, (k, other, secret, a, b) => {
      const sealed = sealSecret(k, secret, a);
      expect(openSecret(k, sealed, a)).toBe(secret);
      if (!other.equals(k)) expect(() => openSecret(other, sealed, a)).toThrow();
      if (a !== b) expect(() => openSecret(k, sealed, b)).toThrow();
    }));
  });

  it('names an account by an address with nothing in it a mail’s header could be split by, the same named twice', () => {
    const near = fc.stringMatching(/^[a-zA-Z0-9 .\r\n\t<>"@-]{0,30}@[a-z0-9.\r\n-]{0,20}$/);
    fc.assert(fc.property(fc.oneof(fc.string(), near, fc.emailAddress()), (raw) => {
      const e = emailOf(raw);
      if (e === null) return;
      expect(e).not.toMatch(/[\s\x00-\x1f\x7f<>"]/);
      expect(e.length).toBeLessThanOrEqual(254);
      expect(e).toBe(e.toLowerCase());
      expect(emailOf(e)).toBe(e);
    }));
  });
});
