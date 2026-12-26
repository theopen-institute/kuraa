// The signing keys a person has revoked (docs/decisions/0035-identities-and-signing-keys.md, 0433, 0453 M5, 0454): a
// lost computer's, or a browser signed out by its own word, each with its signature, kept beside their identity
// (revoked.json) and said in each workspace as it syncs. The list read, kept and taken back one change at a time, and a
// key revoked by the identity (person.ts, revokeKey). Split out of person.ts (0613).
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { revokeKeyMessage } from './records.js';
import { verifyHex } from './keyKinds.js';
import { writePrivate } from '../base/keys.js';
import { readIfThere } from '../base/files.js';
import { isHexKey, isSignature } from './shapes.js';
import { personStore } from '../base/personStore.js';

/** Signing keys this person has revoked (lost computers), with their signature, kept here and published to each workspace. */
export function revokedFile(person = personStore().personFile()): string {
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

/**
 * The keys revoked; none where there is no list. One that cannot be read is thrown, never taken for none (0832): a
 * revoked key would be let in again, kept in a move and sealed to.
 */
export async function revokedKeys(file = revokedFile()): Promise<Revoked[]> {
  const text = await readIfThere(file);
  if (text === null) return [];
  let list: unknown;
  try {
    list = JSON.parse(text);
  } catch (e) {
    throw new Error(`The keys revoked (${file}) could not be read (${(e as Error).message}): look at it, or move it aside`, { cause: e });
  }
  if (!Array.isArray(list)) throw new Error(`The keys revoked (${file}) are not a list: look at it, or move it aside`);
  return (list as Partial<Revoked>[]).filter(isRevoked);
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
    const seen = await revokedSeen(file);
    if (seen.some((k) => gone.has(k))) await writePrivate(seenFile(file), JSON.stringify(seen.filter((k) => !gone.has(k))));
  });
  revoking.set(file, turn);
  await turn;
}

/**
 * Keys of this person's that a workspace here has revoked by their identity (1039): with those kept here, what their
 * own sealing key is named without (personKey.ts). A device that came to hold the identity later has no list of what
 * the one before revoked; the workspaces have. Kept beside the list, as plain keys (their revocations are the workspaces').
 */
const seenFile = (file: string) => join(dirname(file), 'revoked-seen.json');

export async function revokedSeen(file = revokedFile()): Promise<string[]> {
  const text = await readIfThere(seenFile(file));
  if (text === null) return [];
  try {
    const list: unknown = JSON.parse(text);
    return Array.isArray(list) ? list.filter(isHexKey) : [];
    // Not read: seen again in any workspace that has them.
  } catch {
    return [];
  }
}

/** `keys` kept as seen revoked; whether any was not yet. */
export async function noteRevokedSeen(keys: readonly string[], file = revokedFile()): Promise<boolean> {
  if (!keys.length) return false;
  let added = false;
  const turn = (revoking.get(file) ?? Promise.resolve()).catch(() => undefined).then(async () => {
    const had = await revokedSeen(file);
    const all = [...new Set([...had, ...keys.filter(isHexKey)])].sort();
    added = all.length > had.length;
    if (added) await writePrivate(seenFile(file), JSON.stringify(all));
  });
  revoking.set(file, turn);
  await turn;
  return added;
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
