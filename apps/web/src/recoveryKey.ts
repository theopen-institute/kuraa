// A recovery key made in the browser (docs/decisions/0170-signing-in-to-a-server-from-a-browser.md),
// for someone who only uses one: their identity, kept on the server, commits to it, and only its
// public half is ever sent there. Shown once, as the line the app shows on a computer
// (`kuraa-recovery:…`, peers/person.ts recoveryLine), to keep somewhere safe; with it, a lost
// passkey is replaced, here or on any computer.
import { keygenAsync } from '@noble/ed25519';
import type { KeyEvent } from './identity.js';

/** A key pair as the host keeps keys (libsodium's layout): the secret half is the seed and the public half, 64 bytes. */
export interface RecoveryKey {
  publicKey: string;
  secretKey: string;
}

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

/** A new recovery key, from the browser's own random numbers. */
export async function newRecoveryKey(): Promise<RecoveryKey> {
  const { secretKey, publicKey } = await keygenAsync();
  return { publicKey: hex(publicKey), secretKey: hex(secretKey) + hex(publicKey) };
}

/** base64url of UTF-8 text. */
function base64url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** UTF-8 text from base64url, as `base64url` and the host (Buffer's base64url) write it. */
function fromBase64url(s: string): string {
  const bytes = Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

/** The line to keep: whose identity, the key, and the identity's log (all a recovery needs, as on a computer). */
export function recoveryLine(name: string, key: RecoveryKey, events: unknown[]): string {
  return `kuraa-recovery:${base64url(JSON.stringify({ name, secretKey: key.secretKey, events }))}`;
}

/**
 * A recovery key's line, as made here or by the app on a computer (peers/person.ts): whose identity, the key, the
 * identity's log. Its text is UTF-8, so a name such as Zoë comes back as it went in, not as each byte a letter.
 */
export function parseRecoveryLine(text: string): { name: string; secretKey: string; events: KeyEvent[] } {
  const m = /^kuraa-recovery:([A-Za-z0-9_-]+)$/.exec(text.trim());
  if (!m) throw new Error('Your recovery key starts with kuraa-recovery:');
  try {
    const v = JSON.parse(fromBase64url(m[1]!)) as { name?: unknown; secretKey?: unknown; events?: unknown };
    if (typeof v.name === 'string' && typeof v.secretKey === 'string' && Array.isArray(v.events) && v.events.length) return { name: v.name, secretKey: v.secretKey, events: v.events as KeyEvent[] };
  } catch { /* below */ }
  throw new Error('This recovery key is damaged');
}
