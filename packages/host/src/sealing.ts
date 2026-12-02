// What is sealed for your own computers alone (decision 0206: credentials, choice B). A key of 32 random bytes, made
// with your settings' store (0205) the first time a credential is sealed, kept beside your identity on each computer
// of yours (`you-seal.key`, readable only by you) and carried to another of yours in the `kuraa-id:` line, as the
// store's id and secret are. Never given to a seat or a server: a copy of your store anywhere else holds what is
// sealed and cannot read it.
//
// Sealed with AES-256-GCM: what it seals cannot be read, nor changed unnoticed, without the key.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { writePrivate } from './keys.js';
import { personFile } from './peers/person.js';

/** The key's file, beside your identity's. */
export const sealKeyFile = () => join(dirname(personFile()), 'you-seal.key');

/** A key as it is written and carried: 64 hex digits. */
const KEY_TEXT = /^[0-9a-f]{64}$/;

/** The key this computer has, or null where it has none yet (none sealed here or carried to it). */
export async function readSealKey(): Promise<Buffer | null> {
  const text = (await readFile(sealKeyFile(), 'utf8').catch(() => '')).trim();
  return KEY_TEXT.test(text) ? Buffer.from(text, 'hex') : null;
}

/** The key this computer has, made where it has none. */
export async function ensureSealKey(): Promise<Buffer> {
  const have = await readSealKey();
  if (have) return have;
  const key = randomBytes(32);
  await writePrivate(sealKeyFile(), key.toString('hex'));
  return key;
}

/** A key carried in the `kuraa-id:` line, kept here (another computer's of yours, taken with your identity). */
export async function keepSealKey(text: string): Promise<boolean> {
  if (!KEY_TEXT.test(text)) return false;
  await writePrivate(sealKeyFile(), text);
  return true;
}

/** What is sealed, as text: `v1.<iv>.<tag>.<sealed>`, each base64url. */
export function seal(key: Buffer, value: unknown): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const sealed = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), sealed.toString('base64url')].join('.');
}

/** What was sealed, or null where it cannot be opened with this key (another's, or changed). */
export function unseal(key: Buffer, text: string): unknown {
  const [v, iv, tag, sealed] = text.split('.');
  if (v !== 'v1' || !iv || !tag || sealed === undefined) return null;
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return JSON.parse(Buffer.concat([decipher.update(Buffer.from(sealed, 'base64url')), decipher.final()]).toString('utf8')) as unknown;
  } catch {
    return null;
  }
}
