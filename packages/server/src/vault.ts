// Keys a server keeps for a person, opened only while they are there (docs/decisions/0709): an account's identity key
// (0611) and a server device's own keys (0170, 0702: a server made one of their devices). Each is sealed by a vault key of its
// own, a random 32 bytes the server never writes down. The vault key is kept only wrapped: for each of the person's
// passkeys, by what the passkey's PRF (WebAuthn's pseudo-random function, the `prf` extension) gives for this
// server's salt, which only that passkey, used, can give again; and for a server device, for each of its sign-in sessions, by
// the session's token, which only the browser's cookie holds. So a copy of the server's disk, or a backup, acts as no
// one: what it holds opens only with a passkey or a cookie it does not have.
//
// The PRF gives the same 32 bytes for the same passkey and salt every time, and nothing about the passkey's secret: the
// page asks for it with the server's salt (`prfAsked`), and sends what it got with the passkey's answer. The server
// trusts it no further than to try it: a wrong one opens nothing.
import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from 'node:crypto';

/** The salt every passkey's PRF is asked with here: the same for every server and passkey, one purpose's. */
export const PRF_SALT = createHash('sha256').update('kuraa-passkey-vault-v1').digest();

/** What a passkey's options carry to ask for its PRF (WebAuthn's `prf` extension), the salt as the page reads it (base64url). */
export const prfAsked = (): { prf: { eval: { first: string } } } => ({ prf: { eval: { first: PRF_SALT.toString('base64url') } } });

/** What a page sent of a passkey's PRF: 32 bytes, or null where it sent none, or not that. */
export function prfOf(raw: unknown): Buffer | null {
  if (typeof raw !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(raw)) return null;
  const b = Buffer.from(raw, 'base64url');
  return b.length === 32 ? b : null;
}

/** A new vault key. */
export const newVaultKey = (): Buffer => randomBytes(32);

const WRAPPED = 'wrap1:';
const VAULTED = 'vault1:';

function seal(key: Buffer, plain: Buffer, aad: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  c.setAAD(Buffer.from(aad));
  const body = Buffer.concat([c.update(plain), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url');
}

function open(key: Buffer, sealed: string, aad: string): Buffer | null {
  try {
    const raw = Buffer.from(sealed, 'base64url');
    if (raw.length < 28) return null;
    const d = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12));
    d.setAAD(Buffer.from(aad));
    d.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([d.update(raw.subarray(28)), d.final()]);
  } catch {
    return null;
  }
}

/** The key a secret (a PRF's 32 bytes, a session's token) wraps with, for `about` alone. */
const wrappingKey = (secret: Buffer, about: string): Buffer => Buffer.from(hkdfSync('sha256', secret, Buffer.from('kuraa-vault-wrap'), Buffer.from(about), 32));

/** A vault key wrapped by `secret` (a passkey's PRF, a session's token), for `about` (whose vault, by what). */
export function wrapVault(vault: Buffer, secret: Buffer, about: string): string {
  return WRAPPED + seal(wrappingKey(secret, about), vault, `kuraa-vault\0${about}`);
}

/** A vault key unwrapped by the secret it was wrapped with; null where it is another's, or not that. */
export function unwrapVault(wrapped: unknown, secret: Buffer, about: string): Buffer | null {
  if (typeof wrapped !== 'string' || !wrapped.startsWith(WRAPPED)) return null;
  const v = open(wrappingKey(secret, about), wrapped.slice(WRAPPED.length), `kuraa-vault\0${about}`);
  return v && v.length === 32 ? v : null;
}

/** Whether a value kept is sealed by a vault key. */
export const isVaulted = (v: unknown): v is string => typeof v === 'string' && v.startsWith(VAULTED);

/** A secret sealed by a vault key, bound to what it is (`about`). */
export function sealInVault(vault: Buffer, secret: string, about: string): string {
  return VAULTED + seal(vault, Buffer.from(secret, 'utf8'), `kuraa-vaulted\0${about}`);
}

/** A secret opened by its vault key; null where the key is another's, or it was sealed for something else. */
export function openFromVault(vault: Buffer, sealed: string, about: string): string | null {
  if (!isVaulted(sealed)) return null;
  return open(vault, sealed.slice(VAULTED.length), `kuraa-vaulted\0${about}`)?.toString('utf8') ?? null;
}

/** Said where a passkey gave no PRF: required (0709), as without it the keys kept here would open without the person. */
export const NO_PRF = 'This passkey cannot protect your keys on this server (it gives no PRF). Use a passkey kept by a recent Safari, Chrome, Edge or Firefox, by your phone, or by a password manager that supports it';
