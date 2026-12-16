// The backup key's X-Wing half (0806, step 4; 0755's *Later*): an X-Wing key derived from the recovery key, as the backup
// key is, named by the backup key itself. Its own XEdDSA signature (xeddsa.ts) over the identity, the backup key and the
// X-Wing key; so the statement holds wherever the identity's log names that backup key, and only whoever had the recovery
// key could make it: no device, nor the identity's key, can name another. Nothing is said early, nothing rotated.
//
// What is sealed for a reader's backup is sealed to it where it is named (spaceKeyring.ts), so carriers keep it (0755) and
// a recovery on a device with nothing else opens it with the recovery key alone. Made where the recovery key is in hand
// (an identity made, recovered, renewed; once by pasting it, for one made before), kept beside the person's file
// (`backup-xwing.json`), and said in each workspace as a record (`backup-xwing`), whose every device may pass it on.
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { BACKUP_XWING_INFO, backupXwingText } from '@kuraa-writer/kernel/signed';
import { hkdf } from '../base/crypto.js';
import { writePrivate } from '../base/keys.js';
import { xwingPublicOf } from '../signerCore.js';
import { xeddsaSign, xeddsaVerify } from '../xeddsa.js';
import { backupKeyOf, type BackupKeys } from './backupKey.js';
import { isHexKey } from './shapes.js';

/** The backup key's X-Wing half named by the backup key (0806): what a record of kind `backup-xwing` carries. */
export interface BackupXwing {
  /** The identity (its ID). */
  person: string;
  /** Its backup key (X25519, hex), as its log names it. */
  backup: string;
  /** The X-Wing key's public half, hex. */
  xwing: string;
  /** The backup key's XEdDSA signature over backupXwingText. */
  proof: string;
}

const XWING = /^[0-9a-f]{2432}$/;
const SIGNATURE = /^[0-9a-f]{128}$/;

/** The backup key's X-Wing half of a recovery key (its secret: the X-Wing seed). */
export function backupXwingOf(recovery: { secretKey: Buffer }): BackupKeys {
  const secretKey = hkdf('sha256', recovery.secretKey.subarray(0, 32), Buffer.alloc(0), BACKUP_XWING_INFO, 32);
  return { publicKey: xwingPublicOf(secretKey), secretKey };
}

/** The statement naming the backup key's X-Wing half, for the identity `person`, made with its recovery key in hand. */
export function nameBackupXwing(person: string, recovery: { secretKey: Buffer }): BackupXwing {
  const backup = backupKeyOf(recovery);
  const b = backup.publicKey.toString('hex');
  const xwing = backupXwingOf(recovery).publicKey.toString('hex');
  const proof = xeddsaSign(backup.secretKey, Buffer.from(backupXwingText(person, b, xwing))).toString('hex');
  backup.secretKey.fill(0);
  return { person, backup: b, xwing, proof };
}

/** Whether the statement's signature is its backup key's. */
export const backupXwingHolds = (s: BackupXwing): boolean =>
  XWING.test(s.xwing) && SIGNATURE.test(s.proof) && isHexKey(s.backup) && isHexKey(s.person)
  && xeddsaVerify(Buffer.from(s.backup, 'hex'), Buffer.from(backupXwingText(s.person, s.backup, s.xwing)), Buffer.from(s.proof, 'hex'));

/** A statement read, its signature checked (whether its backup key is the one the identity's log names is the reader's to say); null if it is not one. */
export function readBackupXwing(v: unknown): BackupXwing | null {
  const x = v as Partial<BackupXwing> | null;
  if (!x || typeof x.person !== 'string' || typeof x.backup !== 'string' || typeof x.xwing !== 'string' || typeof x.proof !== 'string') return null;
  const s = { person: x.person, backup: x.backup, xwing: x.xwing, proof: x.proof };
  return backupXwingHolds(s) ? s : null;
}

/** Where the statement for this person's backup key is kept, beside their file. */
export const backupXwingFile = (person: string) => join(dirname(person), 'backup-xwing.json');

/** The statement kept for the identity `id` and the backup key its log names now (`backup`); null where none, or another's. */
export async function backupXwingHere(id: string, backup: string | null, person: string): Promise<BackupXwing | null> {
  if (!backup) return null;
  try {
    const s = readBackupXwing(JSON.parse(await readFile(backupXwingFile(person), 'utf8')));
    return s && s.person === id && s.backup === backup ? s : null;
    // eslint-disable-next-line kuraa/read-not-absent -- re-signed statement for the current backup
  } catch {
    return null;
  }
}

/** Keep the statement beside the person's file, where it is not the one kept already. Whether it was kept. */
export async function keepBackupXwing(s: BackupXwing, person: string): Promise<boolean> {
  if ((await backupXwingHere(s.person, s.backup, person))?.xwing === s.xwing) return false;
  await writePrivate(backupXwingFile(person), JSON.stringify(s));
  return true;
}
