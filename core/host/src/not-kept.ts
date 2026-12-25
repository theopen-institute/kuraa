// Changes to a file that were not kept (0072): made by someone who may not change it, kept out by a merge, which says so
// (`Kuraa-Refused: <commit> <path>`). Read from the history by every host (space-reads.ts, the notes host: 0601).
//
// And those no other device took live (1000 R1: peers/rooms.ts, yieldText): what a person wrote in a file before their
// device heard that they may no longer change it. It is in no commit of the workspace's, so the text as it read here is
// kept in one of its own, signed, on a ref no device is shown (peers/access.ts, hiddenRefs): on this device alone.
import { hashing } from './base/crypto.js';
import { REFUSED_TRAILER, trailers } from './peers/index.js';
import type { Repository } from './repository.js';

/** Changes to a file not kept: the commit with the file's text, and the merge that kept it out (null: not taken live, never in the history). */
export interface NotKept {
  commit: string;
  merge: string | null;
}

/** The texts not taken live, by file: `refs/kuraa/not-taken/<the path's hash>/<commit>`. */
const NOT_TAKEN = 'refs/kuraa/not-taken/';
const notTakenOf = (path: string) => `${NOT_TAKEN}${hashing('sha256').update(path).digest('hex').slice(0, 32)}/`;
/** How many of a file's are kept: the latest. */
const MOST_NOT_TAKEN = 20;

/** Of a file, not taken live: newest first. */
async function notTakenAt(git: Repository, path: string): Promise<{ name: string; commit: string }[]> {
  const refs = await git.refs(notTakenOf(path));
  if (!refs.length) return [];
  const at = new Map((await git.commits(refs.map((r) => r.oid))).map((c) => [c.oid, c.author.time]));
  return refs.map((r) => ({ name: r.name, commit: r.oid })).sort((a, b) => (at.get(b.commit) ?? 0) - (at.get(a.commit) ?? 0));
}

/** Keep a file's text as it read here, with what no other device took: the file alone, on no commit, signed as this device's. */
export async function keepNotTaken(git: Repository, path: string, text: string, sign?: (raw: Buffer) => Buffer): Promise<void> {
  const had = await notTakenAt(git, path);
  // Asked again, its room not replaced the first time: the same text once.
  if (had[0] && (await git.fileAt(had[0].commit, path))?.toString('utf8') === text) return;
  const made = await git.commitFiles({ base: null, changes: [{ path, content: text }], always: true, message: `Edit ${path}\n`, ...(sign ? { sign } : {}) });
  await git.setRef(`${notTakenOf(path)}${made!.commit}`, made!.commit);
  for (const old of had.slice(MOST_NOT_TAKEN - 1)) await git.deleteRef(old.name, { mayFail: true });
}

/** A file's changes not taken live, newest first. */
export async function notTaken(git: Repository, path: string): Promise<NotKept[]> {
  return (await notTakenAt(git, path)).map(({ commit }) => ({ commit, merge: null }));
}

/** Each the commit proposing the file's text, and the merge that kept it out, in the history up to `tip`; newest first. */
export async function notKeptAt(git: Repository, tip: string, path: string): Promise<NotKept[]> {
  const log = await git.log({ from: [tip], merges: 'only', max: 500, grep: `^${REFUSED_TRAILER}: ` });
  const out: NotKept[] = [];
  const seen = new Set<string>();
  for (const { oid: merge, message: body } of log) {
    for (const v of trailers(body, REFUSED_TRAILER)) {
      const m = /^([0-9a-f]{40,64}) (.+)$/.exec(v);
      if (m && m[2] === path && !seen.has(m[1]!)) {
        seen.add(m[1]!);
        out.push({ commit: m[1]!, merge });
      }
    }
  }
  return out;
}
