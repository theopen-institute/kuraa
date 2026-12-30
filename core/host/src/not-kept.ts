// Changes to a file that were not kept (0072): made by someone who may not change it, kept out by a merge, which says so
// (`Kuraa-Refused: <commit> <path>`). Read from the history by every host (space-reads.ts, the notes host: 0601).
//
// And those no other device took live (1000 R1: peers/rooms.ts, yieldText): what a person wrote in a file before their
// device heard that they may no longer change it. It is in no commit of the workspace's, so the text as it read here is
// kept in one of its own, signed, on a ref no device is shown (peers/access.ts, hiddenRefs): on this device alone.
import { isAppPath } from '@kuraa-writer/kernel';
import { hashing } from './base/crypto.js';
import { refusalsIn, REFUSING } from './peers/index.js';
import type { Repository } from './repository.js';
import { commitSigner } from './signing.js';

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
  const out = new Map<string, NotKept>();
  for (const { oid: merge, message } of await git.log({ from: [tip], ...REFUSING })) {
    for (const r of refusalsIn(message)) if (r.path === path && !out.has(r.commit)) out.set(r.commit, { commit: r.commit, merge });
  }
  return [...out.values()];
}

/** A change not kept lately (NotKeptLately): of which file, when it was made, and the key that signed it (null: none). */
export interface NotKeptLate extends NotKept {
  path: string;
  /** When it was made, and when it was kept out, in milliseconds. */
  at: number;
  outAt: number;
  signer: string | null;
}

/** How long a change not kept is told of: as long as Kuraa keeps a file it puts away (0545). It stays in the history after. */
export const TOLD_MS = 30 * 24 * 60 * 60_000;

/**
 * Every file's changes not kept lately (1084), whoever made them, for the person whose they are to be told of them
 * wherever they are: a file never taken in is not there to be opened, and nothing said so (1005). Each history is read
 * once, then only what came to it since. One whose file has had the same text since, put back by whoever may (1005,
 * 1039) or made again, is told of no more. Nor one that took no words with it (1098): its text is in the workspace, at
 * any path, or it was a deletion, so a move not kept is not told of.
 */
export class NotKeptLately {
  /** Of each history (its ref): as far as it was read, and what it kept out that it has not had since. */
  private readonly read = new Map<string, { tip: string; found: NotKeptLate[] }>();
  /** Those not taken live, by commit: each is the file alone, and never changes. */
  private readonly live = new Map<string, NotKeptLate | null>();

  constructor(private readonly git: Repository) {}

  /** In these histories (HEAD, the spaces' held here), and those not taken live; the latest first. */
  async in(refs: readonly string[], now = Date.now()): Promise<NotKeptLate[]> {
    const since = now - TOLD_MS;
    const out = await this.notLive();
    for (const ref of refs) out.push(...(await this.of(ref, since)));
    return out.filter((c) => c.outAt >= since).sort((a, b) => b.at - a.at);
  }

  private async of(ref: string, since: number): Promise<NotKeptLate[]> {
    const git = this.git;
    const tip = await git.commitAt(ref);
    if (!tip) return [];
    const had = this.read.get(ref);
    if (had?.tip === tip) return had.found;
    const found = new Map<string, NotKeptLate>();
    const texts = this.texts();
    for (const { oid: merge, message, committer } of await git.log({ from: [tip], ...(had ? { not: [had.tip] } : {}), since: new Date(since), ...REFUSING })) {
      for (const r of refusalsIn(message)) {
        // The app's own files (a folder's order, its settings) are no one's to be told of.
        const late = found.has(`${r.commit} ${r.path}`) || isAppPath(r.path) ? null : await this.late(r.commit, r.path, merge, committer.time);
        if (late) found.set(`${r.commit} ${r.path}`, late);
      }
    }
    for (const c of had?.found ?? []) if (c.outAt >= since && !found.has(`${c.commit} ${c.path}`)) found.set(`${c.commit} ${c.path}`, c);
    for (const [key, c] of found) if (await this.hadSince(tip, c, texts)) found.delete(key);
    const kept = [...found.values()];
    this.read.set(ref, { tip, found: kept });
    return kept;
  }

  /** `out`: when it was kept out, in seconds (a commit's time); none, as it was made. */
  private async late(commit: string, path: string, merge: string | null, out?: number): Promise<NotKeptLate | null> {
    const c = await this.git.commit(commit);
    return c && { commit, path, merge, at: c.author.time * 1000, outAt: (out ?? c.author.time) * 1000, signer: await commitSigner(this.git, commit) };
  }

  /** What every file is at a commit, whatever its path: each commit read once. */
  private texts(): (commit: string) => Promise<ReadonlySet<string>> {
    const read = new Map<string, Promise<ReadonlySet<string>>>();
    return (commit) => {
      const had = read.get(commit) ?? this.git.list(commit, { recursive: true }).then((files) => new Set(files.map((f) => f.oid)));
      read.set(commit, had);
      return had;
    };
  }

  /**
   * Whether nothing written went with a change (1098): it left no text (a deletion), or a history has had its text since
   * the merge that kept it out: in any file at that merge (a move) or now, or in its own file between the two.
   */
  private async hadSince(tip: string, c: NotKeptLate, texts: (commit: string) => Promise<ReadonlySet<string>>): Promise<boolean> {
    const text = await this.git.objectAt(c.commit, c.path);
    if (!text || (await texts(tip)).has(text) || (await texts(c.merge!)).has(text)) return true;
    for (const x of await this.git.log({ from: [tip], not: [c.merge!], paths: [c.path] })) {
      if ((await this.git.objectAt(x.oid, c.path)) === text) return true;
    }
    return false;
  }

  /** Those no other device took live (keepNotTaken), of every file. */
  private async notLive(): Promise<NotKeptLate[]> {
    const refs = await this.git.refs(NOT_TAKEN);
    for (const { oid } of refs) {
      if (this.live.has(oid)) continue;
      const file = (await this.git.list(oid, { recursive: true, mayFail: true })).find((e) => e.type === 'blob');
      this.live.set(oid, file ? await this.late(oid, file.path, null) : null);
    }
    return refs.flatMap(({ oid }) => this.live.get(oid) ?? []);
  }
}
