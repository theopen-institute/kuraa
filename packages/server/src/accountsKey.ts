// Account keys sealed at rest (docs/decisions/0702, M2): the identity and recovery keys a server keeps for its
// accounts are written to accounts.json sealed (AES-256-GCM) by a key kept apart from the data folder, so that a copy of
// that folder (a backup, a disk taken, a misplaced archive) acts as no one. The key is made once, where the server's
// command line or KURAA_ACCOUNTS_KEY_FILE says, else in the user's config folder, named for the data folder it serves.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { writeAtomic } from '@kuraa-writer/host';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { writePrivate } from '@kuraa-writer/host';

const SEALED = 'sealed:';

/** Where a server's accounts' key is kept: as given, else beside the user's config, one per data folder. */
export function accountsKeyFile(data: string, given?: string): string {
  if (given) return resolve(given);
  if (process.env.KURAA_ACCOUNTS_KEY_FILE) return resolve(process.env.KURAA_ACCOUNTS_KEY_FILE);
  const config = process.env.XDG_CONFIG_HOME || join(homedir(), '.config');
  return join(config, 'kuraa-server', `accounts-${createHash('sha256').update(resolve(data)).digest('hex').slice(0, 16)}.key`);
}

/** The accounts' key, read; made where there is none yet (`make`), else null. */
export async function accountsKey(file: string, make: boolean): Promise<Buffer | null> {
  try {
    const key = Buffer.from((await readFile(file, 'utf8')).trim(), 'hex');
    if (key.length !== 32) throw new Error(`${file} is not the key your accounts' keys are sealed with`);
    return key;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
  }
  if (!make) return null;
  const key = randomBytes(32);
  await mkdir(dirname(file), { recursive: true, mode: 0o700 });
  await writePrivate(file, key.toString('hex'));
  return key;
}

/** Whether a value kept is sealed. */
export const isSealed = (v: string): boolean => v.startsWith(SEALED);

/** A secret sealed by the accounts' key, bound to where it is kept (`about`: the account and the field). */
export function sealSecret(key: Buffer, secret: string, about: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  c.setAAD(Buffer.from(`kuraa-account-secret\0${about}`));
  const body = Buffer.concat([c.update(secret, 'utf8'), c.final()]);
  return SEALED + Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url');
}

/** A secret opened; refused where it was sealed by another key, or for another place. */
export function openSecret(key: Buffer, sealed: string, about: string): string {
  const raw = Buffer.from(sealed.slice(SEALED.length), 'base64url');
  const d = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12));
  d.setAAD(Buffer.from(`kuraa-account-secret\0${about}`));
  d.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([d.update(raw.subarray(28)), d.final()]).toString('utf8');
}

/**
 * The server's recovery key for its accounts (0709): wraps each account's vault key, so that a passcode mailed to its
 * address restores it. Given, never made here: KURAA_ACCOUNTS_RECOVERY_KEY (hex), or a file
 * (`--accounts-recovery-key-file`, KURAA_ACCOUNTS_RECOVERY_KEY_FILE) outside the data folder, which backups of that
 * folder leave out. None: null (accounts' passkeys added by mail sign in only).
 */
export async function accountsRecoveryKey(data: string, given?: string): Promise<{ key: Buffer; where: string } | null> {
  const text = process.env.KURAA_ACCOUNTS_RECOVERY_KEY;
  if (text) {
    const key = Buffer.from(text.trim(), 'hex');
    if (key.length !== 32) throw new Error('KURAA_ACCOUNTS_RECOVERY_KEY is not a key (64 hex digits)');
    return { key, where: 'KURAA_ACCOUNTS_RECOVERY_KEY' };
  }
  const file = given ?? process.env.KURAA_ACCOUNTS_RECOVERY_KEY_FILE;
  if (!file) return null;
  const at = resolve(file);
  const rel = relative(resolve(data), at);
  if (!rel.startsWith('..') && !isAbsolute(rel)) throw new Error(`The accounts' recovery key (${at}) is in the data folder: keep it outside it, and outside what backs it up`);
  const key = Buffer.from((await readFile(at, 'utf8')).trim(), 'hex');
  if (key.length !== 32) throw new Error(`${at} is not a recovery key (64 hex digits)`);
  return { key, where: at };
}

/** A new recovery key for a server's accounts written to `file` (outside `data`), for `--accounts-recovery-key-file`. */
export async function newAccountsRecoveryKey(data: string, file: string): Promise<string> {
  const at = resolve(file);
  const rel = relative(resolve(data), at);
  if (!rel.startsWith('..') && !isAbsolute(rel)) throw new Error('Keep the recovery key outside the data folder, and outside what backs it up');
  await mkdir(dirname(at), { recursive: true, mode: 0o700 });
  // Whole or not at all (0816): a key cut short would open nothing it sealed.
  await writeAtomic(at, randomBytes(32).toString('hex'), { exclusive: true, mode: 0o600 }).catch((e: NodeJS.ErrnoException) => {
    throw e.code === 'EEXIST' ? new Error(`${at} is there already: it is not written over`) : e;
  });
  return at;
}
