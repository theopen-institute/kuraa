// Work brought in: the steps Kuraa's host (integrate.ts) and the notes app's (notes-host.ts, 0601) take alike, said once
// (0613 2G), so that "two hosts, one merge" holds by how they are made: a branch not checked out brought in by its ref,
// and what is in the way of what comes committed first.
import { isUtf8 } from 'node:buffer';
import { lstat } from 'node:fs/promises';
import type { DocumentType } from '@kuraa-writer/kernel';
import { exists, readNoFollow, TREE_READ_MOST } from './base/files.js';
import type { MergeOutcome } from './merging.js';
import { describeEdit } from './messages.js';
import type { Repository } from './repository.js';
import type { Turn } from './base/serial.js';

/**
 * Bring a commit into a branch that is not checked out, by its ref alone: the branch made at it where this repository
 * lacks one, else merged with it (`merge`, as every device merges), the ref moved only if it is still where it was.
 */
export async function bringByRef(git: Pick<Repository, 'resolve' | 'setRef'>, branch: string, theirs: string, merge: (mine: string, theirs: string) => Promise<MergeOutcome>, refsChanged: () => void): Promise<MergeOutcome> {
  const ref = `refs/heads/${branch}`;
  const mine = await git.resolve(ref);
  if (!mine) {
    await git.setRef(ref, theirs, { expect: null });
    refsChanged();
    return { commit: theirs, kind: 'fast-forward', conflicts: [], copies: [] };
  }
  const outcome = await merge(mine, theirs);
  if (outcome.commit !== mine) {
    await git.setRef(ref, outcome.commit, { expect: mine });
    refsChanged();
  }
  return outcome;
}

/** What committing what is in the way asks of a host. */
export interface InTheWayHost {
  readonly git: Pick<Repository, 'mergeBase' | 'changes' | 'status'>;
  resolvePath(path: string): string;
  typeFor(path: string): DocumentType | undefined;
  textAt(rev: string, path: string): Promise<string | null>;
  refFor(path: string): string;
  commitPaths(turn: Turn, paths: string[], message: string, coAuthors: [], extra: string[], o: { told?: boolean }): Promise<string | null>;
  log(msg: string): void;
}

/**
 * Commit the files of the working tree that are in no commit (changed in another program and never opened here, or
 * written by a host that stopped before committing them; made, and in git not at all) and that the commits `theirs`
 * brings change too (0136). The rest are left as they are: nothing that comes touches them. An edit made outside the app
 * is so never written over (0037): it is committed as it is, and what comes is merged with it. Each file is given to
 * `first` before it is committed (Kuraa's host: its room, where one is open, takes it in first). `told`: the pages need
 * not be told of the commits.
 */
export async function commitInTheWay(turn: Turn, host: InTheWayHost, head: string, theirs: string, o: { first?: (path: string) => Promise<void>; told?: boolean } = {}): Promise<void> {
  // What comes changes, since the two last met; where they never did, wherever they differ.
  const met = await host.git.mergeBase(head, theirs);
  const touched = new Set((await host.git.changes(met ?? head, theirs).catch(() => [])).map((c) => c.path));
  if (!touched.size) return;
  // Git asked of those paths alone (0613 2H).
  const status = await host.git.status({ paths: [...touched] }).catch(() => null);
  if (!status) return;
  const inTheWay: string[] = [];
  for (const { path } of status) {
    if (!path || !touched.has(path)) continue;
    try {
      // A file as it is here: one deleted here is not in git's way, and a link is never read (0037).
      if ((await lstat(host.resolvePath(path))).isFile()) inTheWay.push(path);
      // eslint-disable-next-line kuraa/read-not-absent -- left to git, whose safe checkout refuses to write over it
    } catch { /* gone, or not to be read: left to git */ }
  }
  for (const path of inTheWay) {
    await o.first?.(path);
    const abs = host.resolvePath(path);
    // Read for what to call the commit, where it is text of a size to read.
    const bytes = (await exists(abs)) && (await lstat(abs)).size <= TREE_READ_MOST ? await readNoFollow(abs) : null;
    const text = bytes && isUtf8(bytes) ? bytes.toString('utf8') : null;
    const was = await host.textAt(host.refFor(path), path);
    const message = text !== null ? describeEdit(host.typeFor(path), path, was, text, []) : `${was === null ? 'Create' : 'Edit'} ${path.slice(path.lastIndexOf('/') + 1)}`;
    if (await host.commitPaths(turn, [path], message, [], [], { told: o.told })) host.log(`${path} was changed here and in no commit: committed before the work that changes it too comes in`);
  }
}
