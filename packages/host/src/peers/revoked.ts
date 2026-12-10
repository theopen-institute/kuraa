// The signing keys a person has revoked (docs/decisions/0035-identities-and-signing-keys.md, 0433, 0453 M5, 0454): a
// lost computer's, or a browser signed out by its own word, each with its signature, kept beside their identity
// (revoked.json) and said in each workspace as it syncs. The list read, kept and taken back one change at a time, and a
// key revoked by the identity. Split out of person.ts (0613).
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import crypto from 'hypercore-crypto';
import { revokeKeyMessage } from './records.js';
import { verifyHex } from './keyKinds.js';
import { writePrivate } from '../keys.js';
import { isHexKey, isSignature } from './shapes.js';
import { identityKey, personFile, readPerson, signingFile, signingKey } from './person.js';

/** Signing keys this person has revoked (lost computers), with their signature, kept here and published to each workspace. */
export function revokedFile(person = personFile()): string {
  return join(dirname(person), 'revoked.json');
}

export interface Revoked {
  key: string;
  proof: string;
  /** The identity's key that signed it; none: kept before identities had logs, signed by their first key. */
  by?: string;
  /** The device may be in someone else's hands (0454): said with the revocation in each workspace. */
  lost?: true;
}

const isRevoked = (r: Partial<Revoked> | null): r is Revoked => !!r && typeof r.key === 'string' && typeof r.proof === 'string' && (r.by === undefined || typeof r.by === 'string') && (r.lost === undefined || r.lost === true);

export async function revokedKeys(file = revokedFile()): Promise<Revoked[]> {
  try {
    return (JSON.parse(await readFile(file, 'utf8')) as Partial<Revoked>[]).filter(isRevoked);
  } catch {
    return [];
  }
}

/** Each revoked list's changes in turn (0453, M5): two at once in this process would each write back what it read. */
const revoking = new Map<string, Promise<unknown>>();

/**
 * Revocations kept here taken back (0454: a recovery undoing what the key it replaced revoked, where the person said
 * it was not theirs): no longer said from this device. Said already, they count for nothing once the recovery keeps
 * those keys (kel.ts, revocationCounts).
 */
export async function forgetRevoked(keys: string[], file = revokedFile()): Promise<void> {
  if (!keys.length) return;
  const gone = new Set(keys);
  const turn = (revoking.get(file) ?? Promise.resolve()).catch(() => undefined).then(async () => {
    const list = await revokedKeys(file);
    if (list.some((r) => gone.has(r.key))) await writePrivate(file, JSON.stringify(list.filter((r) => !gone.has(r.key)), null, 1));
  });
  revoking.set(file, turn);
  await turn;
}

/** Whether `proof` is `key`'s own revocation of itself (0454: a browser signed out), as who.ts counts one. */
export function revokedByItself(key: string, proof: string): boolean {
  return isHexKey(key) && isSignature(proof) && verifyHex(key, revokeKeyMessage(key), proof);
}

export async function keepRevoked(entry: Revoked, file = revokedFile()): Promise<void> {
  const turn = (revoking.get(file) ?? Promise.resolve()).catch(() => undefined).then(async () => {
    let text: string | null = null;
    try {
      text = await readFile(file, 'utf8');
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
    }
    let list: Revoked[] = [];
    if (text !== null) {
      // A damaged list is not written over (its revocations would be lost): said, for someone to look at.
      try {
        list = (JSON.parse(text) as Partial<Revoked>[]).filter(isRevoked);
      } catch {
        throw new Error(`${file} is damaged, so this revocation was not kept: move it aside and try again`);
      }
    }
    if (list.some((r) => r.key === entry.key)) return;
    await writePrivate(file, JSON.stringify([...list, entry], null, 1));
  });
  revoking.set(file, turn);
  await turn;
}

/**
 * Revoke one of this person's signing keys (a lost computer's): what it signs
 * stops counting as theirs on each device as the revocation reaches it; what a
 * device already has stays theirs. Their identity's signature, kept here; each
 * workspace says so as it next syncs.
 */
export async function revokeKey(key: string, file = personFile(), o: { lost?: boolean } = {}): Promise<void> {
  if (!isHexKey(key)) throw new Error('Not a key');
  const p = await readPerson(file);
  if (!p) throw new Error('Only your identity can revoke your keys, and it is not on this computer');
  if (key === (await signingKey(signingFile(file))).publicKey.toString('hex')) throw new Error('That is this computer\'s key');
  // Lost or stolen (0454): said with the revocation, so every workspace the device was in makes its secret anew.
  await keepRevoked({ key, proof: crypto.sign(revokeKeyMessage(key), (await identityKey(p)).secretKey).toString('hex'), by: p.publicKey.toString('hex'), ...(o.lost ? { lost: true as const } : {}) }, revokedFile(file));
}
