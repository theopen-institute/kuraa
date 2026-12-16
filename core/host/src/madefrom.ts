// What an output was made from (docs/decisions/0081-what-outputs-were-made-from.md).
//
// A run or a render reads files from several histories at once: the
// workspace's own branch, and each space its code may read (0066). No one
// commit says which versions of them went together, so each output records
// it: the commit of each history, and the files it could read that differed
// from them. From that the files can be put together again, as they were,
// into one tree (never kept on a ref: it holds every space it was made from).
import { join } from 'node:path';
import { MADE_FROM_NAMED as NAMED, type MadeFrom } from '@kuraa-writer/run-kit';
import { exists } from './base/files.js';
import type { Entry, Repository } from './repository.js';

export type { MadeFrom };

/** A space code could read, as this device holds it: the ref it is read from, and the files of it the folder shows. */
export interface ReadableSpace {
  id: string;
  ref: string;
  files: string[];
}

/** What code reading the workspace now reads: the commits, and the files that differ from them. */
export async function madeFrom(git: Repository, dir: string, spaces: ReadableSpace[]): Promise<MadeFrom> {
  const verify = (ref: string) => git.commitAt(ref);
  const commit = await verify('HEAD');
  const changed: string[] = [];
  // The workspace's own files: edited, new (untracked) or taken away. Ignored files are no one's, and spaces'
  // files are kept from plain git (spaces.ts): neither is listed. No lock taken: the host's own git goes on.
  for (const { path } of await git.status({ quiet: true }).catch(() => [])) if (path) changed.push(path);
  const out: MadeFrom['spaces'] = [];
  for (const space of [...spaces].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    const tip = await verify(space.ref);
    if (!tip) continue;
    out.push({ id: space.id, commit: tip });
    if (!space.files.length) continue;
    const blobs = new Map((await git.list(tip, { recursive: true, mayFail: true })).map((e) => [e.path, e.oid]));
    const held = await Promise.all(space.files.map((f) => exists(join(dir, f))));
    const there = space.files.filter((_, i) => held[i]);
    for (const f of space.files) if (!there.includes(f)) changed.push(f);
    if (!there.length) continue;
    const hashes = await git.hashFiles(there);
    there.forEach((f, i) => {
      if (hashes[i] !== blobs.get(f)) changed.push(f);
    });
  }
  const sorted = [...new Set(changed)].sort();
  return { commit, spaces: out, uncommitted: sorted.slice(0, NAMED), ...(sorted.length > NAMED ? { more: sorted.length - NAMED } : {}) };
}

export { checkMadeFrom } from '@kuraa-writer/run-kit';

/** Why the files an output was made from cannot be put together again (a commit no longer here), or null. */
export async function missingFrom(git: Repository, made: MadeFrom): Promise<string | null> {
  for (const c of [made.commit, ...made.spaces.map((s) => s.commit)]) {
    if (c && !(await git.has(`${c}^{commit}`))) return c;
  }
  return null;
}

/**
 * The files an output was made from, put together into one tree: the workspace's at its commit, then each
 * space's at its own (a path the workspace has stays the workspace's, as the folder shows it: spaces.ts).
 * The tree is never put on a ref: it holds every space it was made from.
 */
export async function putTogether(git: Repository, made: MadeFrom, tmpDir: string): Promise<string> {
  const base = made.commit ? await git.treeAt(made.commit) : null;
  if (made.commit && !base) throw new Error(`git has no commit ${made.commit}`);
  const present = new Set(base ? (await git.list(base, { recursive: true })).map((e) => e.path) : []);
  const edits = new Map<string, Entry | null>();
  for (const space of made.spaces) {
    for (const e of await git.list(space.commit, { recursive: true })) {
      if (present.has(e.path)) continue;
      edits.set(e.path, { mode: e.mode, oid: e.oid });
      present.add(e.path);
    }
  }
  return git.writeTree(base, edits, tmpDir);
}

/** A tree as a zip, its files under one folder (`name/`). */
export async function zipOf(git: Repository, tree: string, name: string): Promise<Buffer> {
  return git.zip(tree, name);
}
