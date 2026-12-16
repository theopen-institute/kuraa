// Where git is in a workspace's working tree, read from git's own files (cheap enough before every write): the branch
// checked out, an operation under way outside the app, and what the workspace requires of a Kuraa (0208).
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { exists } from './base/files.js';
import { formatPause, readFormat } from './workspaceFormat.js';

/**
 * Where git is in the working tree: the branch checked out (null: none, an
 * earlier version is), and a git operation under way outside the app, if any.
 */
export interface GitState {
  branch: string | null;
  operation: string | null;
  /** Why the workspace may not be changed by this Kuraa (0208: `.kuraa/format.json` requires what it does not know), or null. */
  format?: string | null;
  /**
   * Git writing the working tree and its index now, outside the app or in it (a checkout, a reset: `index.lock` there):
   * no pause, but a file it changes is not yet to be taken for an edit, as HEAD may not have moved with it yet.
   */
  writing?: boolean;
}

/** An index lock older than this is one left by a git that stopped, not one writing (git itself then refuses to run). */
const STALE_LOCK_MS = 10_000;

/** Files git keeps while an operation is under way (in the repository's git folder). */
const OPERATIONS = ['rebase-merge', 'rebase-apply', 'MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'BISECT_LOG'];

/** Why saving is paused, for people, or null if it is not. */
export function pausedBecause(st: GitState): string | null {
  if (st.operation) return 'Saving is paused while git is in the middle of an operation in this folder, outside the app. Your edits are kept, and saved when it is done.';
  if (!st.branch) return 'Saving is paused: this folder is showing an earlier version, not a branch. Your edits are kept, and saved when it is back on a branch.';
  return st.format ?? null;
}

/**
 * Where git is, from its files in `gitDir`, and what the workspace requires of a Kuraa: its format file read through
 * `resolvePath`, each requirement known or not (`knowsFormat`).
 */
export async function readGitState(gitDir: string, resolvePath: (path: string) => string, knowsFormat: (name: string) => boolean): Promise<GitState> {
  let head = '';
  try {
    head = (await readFile(join(gitDir, 'HEAD'), 'utf8')).trim();
    // eslint-disable-next-line kuraa/read-not-absent -- treated as detached, so saving pauses
  } catch {
    // No HEAD to read: as if detached, so nothing is written.
  }
  const m = /^ref: refs\/heads\/(.+)$/.exec(head);
  const under = await Promise.all(OPERATIONS.map((f) => exists(join(gitDir, f))));
  const operation = OPERATIONS.find((_, i) => under[i]) ?? null;
  // What a Kuraa must know to change it (0208), as the checkout has it.
  const format = formatPause(await readFormat(resolvePath), knowsFormat);
  // eslint-disable-next-line kuraa/read-not-absent -- git's own lock still guards
  const lock = await stat(join(gitDir, 'index.lock')).catch(() => null);
  return { branch: m ? m[1]! : null, operation, format, writing: !!lock && Date.now() - lock.mtimeMs < STALE_LOCK_MS };
}
