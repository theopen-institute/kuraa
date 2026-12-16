// One commit builder (0613 2B, 0249's "one commit builder"): every commit the host makes is files changed in a base's
// tree (CommitFiles), made here by one set of rules for links and modes, whichever git stands behind the Repository
// (repositoryLibgit.ts; the git program, the tests' measure). The Committer keeps the policy (trailers, the key that
// signs) and tells others once a commit is made (committer.ts).
import type { CommitFiles, Entry, FileChange, Repository } from './repository.js';

/**
 * The files at these paths (a folder's under it), as an index has them once they are staged as `stage` takes them:
 * the repository's own (`own`), else one of its own read from `base` (null: an empty one), where a file named is taken
 * though ignored. A git's own part of commitFiles: hashed once, as staged.
 */
export type Stager = (paths: string[], o: { own: boolean; base: string | null; tmpDir?: string }) => Promise<Map<string, Entry>>;

const LINK = '120000';
const isFile = (mode: string) => mode === '100644' || mode === '100755';
/** A path as the workspace names it: `/`-separated, no `./` before nor `/` after; the whole workspace ''. */
const workspacePath = (p: string): string => p.replace(/\\/g, '/').replace(/^(\.\/)+|\/+$/g, '').replace(/^\.$/, '');
const fromWorkingTree = (c: FileChange) => c.content === undefined && c.entry === undefined;

/** Whether a path is one of these, or under one ('' is the whole workspace): by its folders, not by each of them. */
function within(paths: string[]): (path: string) => boolean {
  const set = new Set(paths);
  if (set.has('')) return () => true;
  return (p) => {
    for (let at = p.length; at > 0; at = p.lastIndexOf('/', at - 1)) if (set.has(p.slice(0, at))) return true;
    return false;
  };
}

/** Whether git takes a file's executable bit from the working tree here (`core.fileMode`; never on Windows, as git there). */
async function trustsMode(repo: Repository): Promise<boolean> {
  if (process.platform === 'win32') return false;
  const said = (await repo.setting('core.filemode'))?.trim().toLowerCase();
  return !(said === 'false' || said === 'no' || said === 'off' || said === '0');
}

/** A commit of files changed in `base`'s tree, by the rules CommitFiles says (repository.ts). */
export async function commitFiles(repo: Repository, stage: Stager, o: CommitFiles): Promise<{ commit: string; tree: string } | null> {
  const base = o.base ? await repo.treeAt(o.base) : null;
  if (o.base && !base) throw new Error(`git has no tree at ${o.base}`);
  let parents = o.parents;
  if (!parents) {
    const commit = o.base ? await repo.commitAt(o.base) : null;
    if (o.base && !commit) throw new Error(`git has no commit at ${o.base}`);
    parents = commit ? [commit] : [];
  }
  const changes = o.changes.map((c) => ({ ...c, path: workspacePath(c.path) }));
  // The base's files at the paths changed from the working tree or as bytes (a folder's under it): what a file's mode
  // is kept from, and what goes where the working tree no longer has it. (An object given needs neither: a merge's
  // thousands are not looked up.) Many paths: the whole tree listed once, not each walked to from its top.
  const paths = [...new Set(changes.filter((c) => c.entry === undefined).map((c) => c.path))];
  const before = new Map<string, Entry>();
  if (base && paths.length) {
    const whole = paths.includes('') || paths.length > 64;
    const wanted = within(paths);
    for (const e of await repo.list(base, { recursive: true, ...(whole ? {} : { paths }) })) {
      if (e.type !== 'tree' && wanted(e.path)) before.set(e.path, { mode: e.mode, oid: e.oid });
    }
  }
  const keptMode = (path: string) => {
    const was = before.get(path)?.mode;
    return was && isFile(was) ? was : '100644';
  };
  const edits = new Map<string, Entry | null>();
  const worktree = [...new Set(changes.filter(fromWorkingTree).map((c) => c.path))];
  if (worktree.length) {
    const staged = await stage(worktree, { own: o.ref === 'HEAD', base, ...(o.tmpDir ? { tmpDir: o.tmpDir } : {}) });
    const fromThere = within(worktree);
    for (const path of before.keys()) if (fromThere(path)) edits.set(path, null);
    const trust = await trustsMode(repo);
    for (const [path, e] of staged) {
      // A link is never committed from the working tree (0037, 0613 M3): every other device refuses a commit that has
      // one. The base's entry stays as it is (taken out only where the working tree has nothing there).
      if (e.mode === LINK) {
        edits.delete(path);
        continue;
      }
      edits.set(path, { mode: isFile(e.mode) && !trust ? keptMode(path) : e.mode, oid: e.oid });
    }
  }
  for (const c of changes) {
    if (fromWorkingTree(c)) continue;
    if (c.entry !== undefined) edits.set(c.path, c.entry);
    else if (c.content === null) edits.set(c.path, null);
    else edits.set(c.path, { mode: keptMode(c.path), oid: await repo.writeBlob(c.content!) });
  }
  const tmpDir = o.tmpDir ?? '';
  const tree = await repo.writeTree(base, edits, tmpDir);
  if (!o.always && tree === (base ?? (await repo.emptyTree()))) return null;
  if (o.accept && !(await o.accept(tree))) return null;
  const commit = await repo.writeCommit({
    tree, parents, message: o.message,
    ...(o.author ? { author: o.author } : {}), ...(o.committer ? { committer: o.committer } : {}),
    ...(o.sign ? { sign: o.sign } : {}), ...(o.gitSigns !== undefined ? { gitSigns: o.gitSigns } : {}),
  });
  if (o.ref) await repo.setRef(o.ref, commit, { ...(o.expect !== undefined ? { expect: o.expect } : {}), reason: o.reason ?? `commit: ${o.message.split('\n')[0]}` });
  return { commit, tree };
}
