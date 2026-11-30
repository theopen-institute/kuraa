// A recovery key made in the browser (docs/decisions/0164-signing-in-to-a-server-from-a-browser.md),
// for someone who only uses one: their identity, kept on the server, commits to it, and only its
// public half is ever sent there. Shown once, as the line the app shows on a computer
// (`kuraa-recovery:…`, peers/person.ts recoveryLine), to keep somewhere safe; with it, a lost
// passkey is replaced, here or on any computer.
import { keygenAsync } from '@noble/ed25519';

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

/** The line to keep: whose identity, the key, and the identity's log (all a recovery needs, as on a computer). */
export function recoveryLine(name: string, key: RecoveryKey, events: unknown[]): string {
  return `kuraa-recovery:${base64url(JSON.stringify({ name, secretKey: key.secretKey, events }))}`;
}
