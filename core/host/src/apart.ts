// A copy that began a history of its own beside the workspace's (0846): one joined while none of the workspace's
// history came, and written in before it did. Its work is carried onto the workspace's history by a commit that has
// both for parents, so the two are one history again and nothing of either is lost: the workspace's files as they are,
// and each file the copy made beside them; where the copy has a file of the same name that differs, its version beside
// it, as a merge keeps a version it could not merge (besideName). The workspace's settings (`.kuraa/`) stay the
// workspace's, and so do its folders' own files (a set's, an order's: dot files) where it has them.
import type { Entry, Repository } from './repository.js';
import { besideName } from './merging.js';

/** What carrying a copy's own history onto the workspace's makes: the tree, and what of the copy's it holds where. */
export interface Carried {
  tree: string;
  /** The copy's files at their own names. */
  carried: string[];
  /** The copy's files kept beside the workspace's of the same name, at these names. */
  beside: string[];
}

/** The workspace's settings, never a copy's to say (0846). */
const settings = (path: string) => path.startsWith('.kuraa/');

/** A folder's own file (a set's, an order's), which a folder the workspace has keeps as it has it (0846). */
const folderOwn = (path: string) => (path.split('/').pop() ?? '').startsWith('.');

/**
 * The tree of the workspace's history (`theirs`) with a copy's own work (`own`, a history none of whose commits it
 * shares) carried onto it. Depends on the two commits alone, so it is the same wherever it is made.
 */
export async function carriedTree(git: Repository, own: string, theirs: string, tmpDir: string): Promise<Carried> {
  const [mine, workspace] = await Promise.all([git.list(own, { recursive: true }), git.list(theirs, { recursive: true })]);
  const there = new Map(workspace.filter((e) => e.type === 'blob').map((e) => [e.path, e] as const));
  // Every folder the workspace has, by the files in it: a file of the copy's at such a path goes beside it.
  const folders = new Set<string>();
  for (const p of there.keys()) for (let i = p.indexOf('/'); i > 0; i = p.indexOf('/', i + 1)) folders.add(p.slice(0, i));
  const taken = (path: string) => there.has(path) || folders.has(path) || prefixes(path).some((q) => there.has(q));
  const edits = new Map<string, Entry | null>();
  const carried: string[] = [];
  const beside: string[] = [];
  for (const e of [...mine].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))) {
    if (e.type !== 'blob' || settings(e.path)) continue;
    const t = there.get(e.path);
    if (t && t.oid === e.oid && t.mode === e.mode) continue;
    if (!taken(e.path)) {
      edits.set(e.path, { mode: e.mode, oid: e.oid });
      carried.push(e.path);
      continue;
    }
    if (folderOwn(e.path)) continue;
    // A name the workspace has (a file, or a folder): the copy's beside it, where that name is free. A file under a
    // name that is a file in the workspace has no place in its tree, and stays in the copy's history alone, which the
    // commit holds as its parent.
    const other = besideName(e.path, own);
    if (taken(other) || edits.has(other) || prefixes(e.path).some((q) => there.has(q))) continue;
    edits.set(other, { mode: e.mode, oid: e.oid });
    beside.push(other);
  }
  const base = await git.treeAt(theirs);
  if (!base) throw new Error(`git has no ${theirs}`);
  const tree = await git.writeTree(base, edits, tmpDir);
  return { tree, carried, beside };
}

/** The folders a path is in: a/b/c → a, a/b. */
function prefixes(path: string): string[] {
  const out: string[] = [];
  for (let i = path.indexOf('/'); i > 0; i = path.indexOf('/', i + 1)) out.push(path.slice(0, i));
  return out;
}
