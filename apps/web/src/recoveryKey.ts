// A recovery key made in the browser (docs/decisions/0170-signing-in-to-a-server-from-a-browser.md),
// for someone who only uses one: their identity, kept on the server, commits to it, and only its
// public half is ever sent there. Shown once, as the line the app shows on a computer
// (`kuraa-recovery:…`, peers/person.ts recoveryLine), to keep somewhere safe; with it, a lost
// passkey is replaced, here or on any computer.
import { keygenAsync } from '@noble/ed25519';
import { x25519 } from '@noble/curves/ed25519.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { BACKUP_KEY_INFO, identityIdText, recoveryKeyLine, type KeyEvent } from '@kuraa-writer/kernel';
import { hex, unhex } from './bytes.js';

/** A key pair as the host keeps keys (libsodium's layout): the secret half is the seed and the public half, 64 bytes. */
export interface RecoveryKey {
  publicKey: string;
  secretKey: string;
}


/**
 * A recovery key's backup key (0702, 0073), its public half (hex): derived as the host derives it (peers/backupKey.ts,
 * by the kernel's BACKUP_KEY_INFO), so that the identity's log names it and nothing more need be saved.
 */
export function backupOf(key: RecoveryKey): string {
  const seed = unhex(key.secretKey.slice(0, 64));
  return hex(x25519.getPublicKey(hkdf(sha256, seed, new Uint8Array(0), new TextEncoder().encode(BACKUP_KEY_INFO), 32)));
}

/** A new recovery key, from the browser's own random numbers. */
export async function newRecoveryKey(): Promise<RecoveryKey> {
  const { secretKey, publicKey } = await keygenAsync();
  return { publicKey: hex(publicKey), secretKey: hex(secretKey) + hex(publicKey) };
}

/**
 * The line to keep (0761), as the app on a computer makes it (peers/person.ts): whose identity (the ID its log's first
 * event gives), its name, and the key's seed. The log is not in it: the app that recovers reads it from what it knows.
 */
export function recoveryLine(name: string, key: RecoveryKey, events: unknown[]): string {
  const icp = events[0] as KeyEvent | undefined;
  if (icp?.t !== 'icp') throw new Error('The identity’s log does not start with its first event');
  const id = hex(sha256(new TextEncoder().encode(identityIdText(icp))));
  return recoveryKeyLine({ id, name, seed: key.secretKey.slice(0, 64) });
}
