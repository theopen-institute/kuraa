// A recovery key as the line a person keeps (docs/decisions/0761-a-recovery-key-of-fixed-length.md): `kuraa-recovery:`
// and, in base64url, the form (one byte), the identity's ID (32 bytes), the recovery key's secret, its seed (32 bytes),
// and the identity's name as it was when the key was made (UTF-8, the rest). Its length is fixed when it is made: the
// identity's log is not in it, as the log itself names the one event that committed to the key (the first to say its
// hash as `next`), and the device that recovers reads the log from what it knows (the identity here, its workspaces).
// Built here once, for the host (peers/person.ts) and the browser (apps/web recoveryKey.ts), with no Buffer or atob, so
// that it reads the same everywhere.

/** The prefix of a recovery key's line. */
export const RECOVERY_PREFIX = 'kuraa-recovery:';

/** The first byte of a recovery key of fixed length; the lines before it were JSON, `{` first. */
const FORM = 2;

/** What a recovery key's line says: whose identity, its name, and the key's seed (hex each). */
export interface RecoveryKeyLine {
  id: string;
  name: string;
  seed: string;
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function base64url(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i]! << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    const chars = Math.min(4, Math.ceil(((bytes.length - i) * 8) / 6));
    for (let j = 0; j < chars; j++) out += ALPHABET[(n >> (18 - 6 * j)) & 63];
  }
  return out;
}

function fromBase64url(s: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(s) || s.length % 4 === 1) return null;
  const out = new Uint8Array(Math.floor((s.length * 6) / 8));
  let bits = 0;
  let value = 0;
  let at = 0;
  for (const c of s) {
    value = (value << 6) | ALPHABET.indexOf(c);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[at++] = (value >> bits) & 255;
    }
  }
  return out;
}

const fromHex = (h: string): Uint8Array => Uint8Array.from(h.match(/../g) ?? [], (b) => parseInt(b, 16));
const toHex = (b: Uint8Array): string => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const isKey = (h: string) => /^[0-9a-f]{64}$/.test(h);

/** The line for a recovery key: the identity's ID and the key's seed (32 bytes each, hex), and the identity's name. */
export function recoveryKeyLine(k: RecoveryKeyLine): string {
  if (!isKey(k.id) || !isKey(k.seed)) throw new Error('A recovery key needs an identity’s ID and a seed of 32 bytes');
  const name = new TextEncoder().encode(k.name);
  const bytes = new Uint8Array(65 + name.length);
  bytes[0] = FORM;
  bytes.set(fromHex(k.id), 1);
  bytes.set(fromHex(k.seed), 33);
  bytes.set(name, 65);
  return `${RECOVERY_PREFIX}${base64url(bytes)}`;
}

/**
 * What a recovery key's line says, or null where it is no such line of fixed length (another text, or a line of the
 * form before, JSON, which the host reads apart). Throws where it is one of this form but damaged.
 */
export function readRecoveryKeyLine(text: string): RecoveryKeyLine | null {
  const t = text.trim();
  if (!t.startsWith(RECOVERY_PREFIX)) return null;
  const bytes = fromBase64url(t.slice(RECOVERY_PREFIX.length));
  if (!bytes || bytes[0] !== FORM) return null;
  if (bytes.length < 65) throw new Error('This recovery key is damaged');
  let name: string;
  try {
    name = new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(65));
  } catch {
    throw new Error('This recovery key is damaged');
  }
  return { id: toHex(bytes.subarray(1, 33)), seed: toHex(bytes.subarray(33, 65)), name };
}
