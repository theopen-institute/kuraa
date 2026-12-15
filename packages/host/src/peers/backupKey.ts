// An identity's backup key (decisions 0702, 0073): an X25519 key derived from its recovery key, so that nothing more
// need be saved than the recovery key. Its public half is named in the event that commits to the recovery key (an
// inception, or a recovery's rotation), so whatever seals to the identity's backup finds it in the identity's log; its
// secret half is made again from the recovery key whenever it is in hand. Nothing seals to it yet: 0073's sealing,
// when built, does (a convenience of the break, 0702).
import sodium from 'sodium-universal';
import { BACKUP_KEY_INFO } from '@kuraa-writer/kernel/signed';
import { hkdf } from '../base/crypto.js';

/** A backup key pair (X25519). */
export interface BackupKeys {
  publicKey: Buffer;
  secretKey: Buffer;
}

/** The backup key of a recovery key (its secret half: the Ed25519 seed first, as hypercore-crypto and the browser keep it). */
export function backupKeyOf(recovery: { secretKey: Buffer }): BackupKeys {
  const secretKey = hkdf('sha256', recovery.secretKey.subarray(0, 32), Buffer.alloc(0), BACKUP_KEY_INFO, 32);
  const publicKey = Buffer.alloc(sodium.crypto_box_PUBLICKEYBYTES);
  sodium.crypto_scalarmult_base(publicKey, secretKey);
  return { publicKey, secretKey };
}

/** The backup key's public half (hex), as an event names it. */
export const backupOf = (recovery: { secretKey: Buffer }): string => backupKeyOf(recovery).publicKey.toString('hex');

/**
 * The backup key an identity's log names now: said by the latest event committing to a recovery key (an inception or a
 * rotation; a move keeps the commitment it found); null where that one names none (an identity from before the break).
 */
export function backupNamed(events: readonly { t: string; backup?: string }[]): string | null {
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i]!;
    if (e.t !== 'mov') return e.backup ?? null;
  }
  return null;
}
