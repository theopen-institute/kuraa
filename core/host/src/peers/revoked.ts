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
    const seen = await seenKept(file);
    if (seen.some((r) => gone.has(r.key))) await writePrivate(seenFile(file), JSON.stringify(seen.filter((r) => !gone.has(r.key))));
  });
  revoking.set(file, turn);
  await turn;
}

/**
 * Keys of this person's that a workspace here has revoked by their identity (1041): with those kept here, what their
 * own sealing key is named without (personKey.ts). A device that came to hold the identity later has no list of what
 * the one before revoked; the workspaces have. Kept beside the list, each with the identity's word for it as the workspace
 * has it, so that a server keeping the identity can be shown it (the review of 26 December: it was shown only what
 * this device's own identity file had revoked, and left every other key in for good).
 */
const seenFile = (file: string) => join(dirname(file), 'revoked-seen.json');

/** A revocation a workspace showed: the key, and its identity's word for it where the record was at hand (`by`: which of its keys signed). */
export interface RevokedSeen {
  key: string;
  proof?: string;
  by?: string;
}

/** As kept: a plain key (before the proofs were kept), or one with its proof. */
async function seenKept(file: string): Promise<RevokedSeen[]> {
  const text = await readIfThere(seenFile(file));
  if (text === null) return [];
  try {
    const list: unknown = JSON.parse(text);
    if (!Array.isArray(list)) return [];
    return list.flatMap((x: unknown): RevokedSeen[] => {
      if (isHexKey(x)) return [{ key: x }];
      const r = x as { key?: unknown; proof?: unknown; by?: unknown } | null;
      return r && isHexKey(r.key) ? [{ key: r.key, ...(isSignature(r.proof) && isHexKey(r.by) ? { proof: r.proof, by: r.by } : {}) }] : [];
    });
    // Not read: seen again in any workspace that has them.
  } catch {
    return [];
  }
}

export async function revokedSeen(file = revokedFile()): Promise<string[]> {
  return (await seenKept(file)).map((r) => r.key);
}

/** Those seen with their identity's word for them: what a server keeping the identity is shown, to name a key without them (personKey.ts, offerPersonKey). */
export async function revokedSeenProven(file = revokedFile()): Promise<Required<RevokedSeen>[]> {
  return (await seenKept(file)).filter((r): r is Required<RevokedSeen> => !!r.proof && !!r.by);
}

/** `seen` kept as revoked, each with its proof where given; whether any was not yet, or had none. */
export async function noteRevokedSeen(seen: readonly RevokedSeen[], file = revokedFile()): Promise<boolean> {
  if (!seen.length) return false;
  let added = false;
  const turn = (revoking.get(file) ?? Promise.resolve()).catch(() => undefined).then(async () => {
    const all = new Map((await seenKept(file)).map((r) => [r.key, r]));
    for (const r of seen) {
      const had = all.get(r.key);
      if (!isHexKey(r.key) || (had && (had.proof || !r.proof))) continue;
      all.set(r.key, r.proof && r.by ? { key: r.key, proof: r.proof, by: r.by } : { key: r.key });
      added = true;
    }
    if (added) await writePrivate(seenFile(file), JSON.stringify([...all.values()].sort((x, y) => (x.key < y.key ? -1 : 1))));
  });
  revoking.set(file, turn);
  await turn;
  return added;
}

/** Whether `proof` is `key`'s own revocation of itself (0454: a browser signed out), as who.ts counts one. */
export function revokedByItself(key: string, proof: string): boolean {
  return isHexKey(key) && isSignature(proof) && verifyHex(key, revokeKeyMessage(key), proof);
}

/**
 * A revocation kept: once for a key and the key of the identity's that signed it. One kept for the same key by
 * another of the identity's keys is replaced (the audit of 27 December): where a recovery kept a key that the key it
 * replaced had revoked, that revocation counts no more (kel.ts, revocationCounts), and with it listed the device
 * could not be removed again.
 */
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
    if (list.some((r) => r.key === entry.key && r.by === entry.by)) return;
    await writePrivate(file, JSON.stringify([...list.filter((r) => r.key !== entry.key), entry], null, 1));
  });
  revoking.set(file, turn);
  await turn;
}
