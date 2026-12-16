// Key pairs kept in files: a device's connection key, a person's signing key. In the sync core's leaf (src/base,
// 0792 R2).
//
// A key is made only when its file does not exist, and written whole or not at
// all (a temporary file, linked into place), so two hosts starting at once agree
// on one key, and a file that cannot be read is never replaced: a key lost that
// way would be a device or a computer no one recognises.
import { mkdir, readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import crypto from 'hypercore-crypto';
import { makeFolderIn, writeAtomic } from './files.js';
import { isSignature } from '../peers/shapes.js';
import { KEY_FORMAT, NewerData, writtenByNewer } from './newerData.js';

/** A key pair whose secret the host holds: a workspace's link key (Noise), a key read before the signer holds it. */
export interface SecretPair { publicKey: Buffer; secretKey: Buffer }

/**
 * A key to sign with (0743, step 1c): its public half, and its secret only where the host still holds it (a key the
 * signer holds has none here: HeldKey).
 */
export type KeyPair = { publicKey: Buffer; secretKey?: Buffer };

/**
 * A key pair from its secret key (hex), or null if it is not one. Ed25519's secret key is its seed and its public key:
 * the public half made from the seed again and compared (0473, L2), so a key whose halves differ is none (it would sign
 * what no one could check, and halves that differ are what Ed25519's "double public key" attack needs).
 */
export function keyFromSecret(secret: unknown): SecretPair | null {
  if (!isSignature(secret)) return null;
  const secretKey = Buffer.from(secret, 'hex');
  const made = crypto.keyPair(secretKey.subarray(0, 32));
  if (!made.publicKey.equals(secretKey.subarray(32))) return null;
  return { secretKey, publicKey: secretKey.subarray(32) };
}

/** The key's file as kept: both halves, hex, and the form it is in (0644: KEY_FORMAT). */
export const keyJson = (k: SecretPair, extra: Record<string, unknown> = {}) =>
  JSON.stringify({ ...extra, publicKey: k.publicKey.toString('hex'), secretKey: k.secretKey.toString('hex'), format: KEY_FORMAT });

/** What a key file that is not some newer Kuraa's (newerData.ts) and that this code cannot use is said to be. */
export const damagedKey = (file: string): Error =>
  new Error(`The key in ${file} is damaged. It is left as it is; move it aside to make a new one (its device or computer will be a new one to the others).`);

/** Each file's writes from this process, in the order made: the last of them, settled. */
const privateWrites = new Map<string, Promise<void>>();

/**
 * Write `content` to `file` whole, readable only by its owner (writeAtomic, 0338: to a file beside it, flushed, then
 * put in its place), so whoever reads it meanwhile (this process too) finds it as it was, or as it is now, never half
 * written. Writes to one file from this process go in the order made.
 */
export function writePrivate(file: string, content: string): Promise<void> {
  const write = (privateWrites.get(file) ?? Promise.resolve()).then(() => writeAtomic(file, content, { mode: 0o600 }));
  const settled = write.catch(() => undefined);
  privateWrites.set(file, settled);
  void settled.then(() => {
    if (privateWrites.get(file) === settled) privateWrites.delete(file);
  });
  return write;
}

/**
 * Write `content` to `file` only if there is no such file yet, whole: false if there is one. Readable only by its owner.
 * `parents: false`: its folder made only in one that is there (makeFolderIn: a workspace's, never made again once gone).
 */
export async function createOnly(file: string, content: string, o: { parents?: boolean } = {}): Promise<boolean> {
  if (o.parents === false) await makeFolderIn(dirname(file));
  else await mkdir(dirname(file), { recursive: true });
  // Flushed before it is given its name, and its folder after (0473, L1; 0665: writeAtomic's, the one way): a key file a
  // power cut left empty, or left out, would be no key at all.
  try {
    await writeAtomic(file, content, { mode: 0o600, exclusive: true });
    return true;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'EEXIST') return false;
    throw e;
  }
}

async function readKey(file: string): Promise<SecretPair | null> {
  let text: string;
  try {
    text = await readFile(file, 'utf8');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw new Error(`Could not read the key in ${file}: ${(e as Error).message}`, { cause: e });
  }
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    throw damagedKey(file);
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw damagedKey(file);
  const kept = v as { publicKey?: unknown; secretKey?: unknown };
  let k = keyFromSecret(kept.secretKey);
  if (k && kept.publicKey !== undefined && kept.publicKey !== k.publicKey.toString('hex')) k = null;
  // A form this code does not know is a newer Kuraa's (0644): said so, never damaged, and never to be moved aside.
  if (writtenByNewer(kept as Record<string, unknown>, { fields: ['publicKey', 'secretKey'], usable: !!k })) throw new NewerData(file);
  if (!k) throw damagedKey(file);
  return k;
}

/** Keys being read or made: whoever asks meanwhile gets the same one. */
const reading = new Map<string, Promise<SecretPair>>();

/** The key pair kept in `file`, made the first time it is asked for (`parents`: as createOnly makes its folder). */
export function keptKey(file: string, o: { parents?: boolean } = {}): Promise<SecretPair> {
  const path = resolve(file);
  let k = reading.get(path);
  if (!k) {
    k = (async () => {
      const now = await readKey(path);
      if (now) return now;
      const made = crypto.keyPair();
      if (await createOnly(path, keyJson(made), o)) return made;
      // Another host made it first: theirs.
      return (await readKey(path))!;
    })();
    reading.set(path, k);
    // Read again next time: the folder may be another by then (a workspace removed, and made again).
    void k.catch(() => undefined).finally(() => reading.delete(path));
  }
  return k;
}
