// Spaces: files read only by an audience (docs/decisions/0066-permissions-without-a-centre.md, step 5).
//
// A space is a history of its own in this repository, on refs of its own
// (`refs/spaces/<id>/heads/<branch>`), sharing no commit with the workspace's
// branches or with another space. Its files are at their full workspace paths,
// and lie in the one working folder beside the workspace's own: the folder is
// what the spaces this device holds put together. A device holds only the
// spaces its person may read: devices serve a space's refs only to devices
// whose person may read it (peers/node.ts), so git never sends the rest.
//
// The files of the spaces are listed in this repository's own exclude file
// (.git/info/exclude, never committed or synced), so plain git sees the
// workspace's own files alone and never commits a space's file to a branch.
// Branches span spaces by name: a space without the branch checked out is read
// at its `main`.
import { lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { Entry, Repository } from './repository.js';
import { readNoFollow } from './files.js';

export const SPACES = 'refs/spaces/';
export const spaceRef = (id: string, branch: string) => `${SPACES}${id}/heads/${branch}`;
const BEGIN = '# kuraa: the files of spaces this device holds (written by kuraa; do not edit)';
const END = '# kuraa: end of spaces';

/** A path as an exclude line that matches it alone: anchored, with gitignore's special characters escaped. */
const excludeLine = (path: string) => `/${path.replace(/[\\*?[\]!#]/g, (c) => `\\${c}`).replace(/ $/, '\\ ')}`;

export interface SpaceChange {
  path: string;
  /** The file's bytes; null: taken away; undefined: as the working tree has it now (absent: taken away). */
  content?: Buffer | null;
}

export class Spaces {
  /** File → the space it is in, for the branch checked out. */
  private index = new Map<string, string>();
  /** Space → the ref read for the branch checked out. */
  private readFrom = new Map<string, string>();

  constructor(private readonly git: Repository, private readonly dir: string, private readonly tmpDir: string) {}

  /** The space a file is in (for the branch checked out); null: the workspace's own. */
  spaceOf(path: string): string | null {
    return this.index.get(path) ?? null;
  }

  /** Every file in a space, with its space. */
  entries(): [string, string][] {
    return [...this.index];
  }

  /** The spaces this device holds. */
  ids(): string[] {
    return [...this.readFrom.keys()];
  }

  /** The ref a space is read from, for the branch checked out. */
  refOf(id: string): string | null {
    return this.readFrom.get(id) ?? null;
  }

  /** Read the spaces again (after their refs or the branch changed), and keep plain git off their files. */
  async refresh(branch: string | null): Promise<void> {
    const byId = new Map<string, Set<string>>();
    for (const { name: ref } of await this.git.refs(SPACES)) {
      const m = /^refs\/spaces\/([0-9a-f]{32})\/heads\/(.+)$/.exec(ref);
      if (m) byId.set(m[1]!, (byId.get(m[1]!) ?? new Set()).add(m[2]!));
    }
    // A path the workspace's own branch has stays the workspace's (two with one path: the wider one shows).
    const own = new Set((await this.git.list('HEAD', { recursive: true, mayFail: true })).map((e) => e.path));
    const index = new Map<string, string>();
    const readFrom = new Map<string, string>();
    for (const [id, branches] of [...byId].sort(([a], [b]) => (a < b ? -1 : 1))) {
      const b = branch && branches.has(branch) ? branch : branches.has('main') ? 'main' : [...branches].sort()[0]!;
      const ref = spaceRef(id, b);
      readFrom.set(id, ref);
      const files = (await this.git.list(ref, { recursive: true, mayFail: true })).map((e) => e.path);
      for (const f of files) if (!own.has(f) && !index.has(f)) index.set(f, id);
    }
    this.index = index;
    this.readFrom = readFrom;
    await this.writeExclude();
  }

  private async writeExclude(): Promise<void> {
    const file = join(await this.git.gitDir(), 'info', 'exclude');
    let text = '';
    try {
      text = await readFile(file, 'utf8');
    } catch { /* none yet */ }
    const start = text.indexOf(BEGIN);
    const end = text.indexOf(END);
    const rest = start >= 0 && end > start ? text.slice(0, start) + text.slice(end + END.length).replace(/^\n/, '') : text;
    const lines = [...this.index.keys()].sort().map(excludeLine);
    const block = lines.length ? `${BEGIN}\n${lines.join('\n')}\n${END}\n` : '';
    const next = `${rest}${rest && !rest.endsWith('\n') ? '\n' : ''}${block}`;
    if (next === text) return;
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, next);
  }

  /**
   * Commit changes to a space on a branch: a commit of its own history (the
   * first a root), signed by `sign`, its ref moved only if it is still where it
   * was. A space without the branch starts it from the one it is read from.
   * Null if nothing changed.
   */
  async commit(id: string, branch: string, changes: SpaceChange[], message: string, sign: (raw: Buffer) => Promise<Buffer>): Promise<string | null> {
    const ref = spaceRef(id, branch);
    const own = (await this.git.commitAt(ref)) ?? '';
    const from = this.readFrom.get(id);
    const tip = own || (from ? ((await this.git.commitAt(from)) ?? '') : '');
    const edits = new Map<string, Entry | null>();
    for (const c of changes) {
      let bytes = c.content;
      // A script stays one (as git keeps a file's mode on the workspace's own branch): as the working tree has it,
      // where the system keeps the bit, else as the space had it.
      let executable: boolean | null = null;
      if (bytes === undefined) {
        const abs = join(this.dir, c.path);
        const st = await lstat(abs).catch((e: NodeJS.ErrnoException) => {
          if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return null;
          throw e;
        });
        // A link is never followed (0037): what it points to, anywhere on this computer, would go to the space's readers.
        if (st && !st.isFile()) throw new Error(`${c.path} is not a plain file: not committed into its space`);
        bytes = st ? await readNoFollow(abs) : null;
        if (st && process.platform !== 'win32') executable = (st.mode & 0o100) !== 0;
      }
      if (bytes === null) {
        edits.set(c.path, null);
        continue;
      }
      executable ??= !!tip && (await this.git.list(tip, { paths: [c.path], mayFail: true })).some((e) => e.path === c.path && e.mode === '100755');
      edits.set(c.path, { mode: executable ? '100755' : '100644', oid: await this.git.writeBlob(bytes) });
    }
    const tree = await this.git.writeTree(tip || null, edits, this.tmpDir);
    if (tip && tree === (await this.git.treeAt(tip))) return null;
    if (!tip && tree === (await this.git.emptyTree())) return null;
    const commit = await this.git.writeCommit({ tree, parents: tip ? [tip] : [], message: `${message.trimEnd()}\n`, sign });
    await this.git.setRef(ref, commit, { expect: own || null, reason: `commit: ${message.split('\n')[0]}` });
    return commit;
  }

  /**
   * The files a space's change brings to the working tree (from `before` to
   * `after`: commits, or null for none): each written or taken away by `write`.
   */
  async changes(before: string | null, after: string): Promise<{ path: string; blob: string | null; executable: boolean }[]> {
    const from = before ? await this.git.treeAt(before) : null;
    const to = await this.git.treeAt(after);
    if (!to) throw new Error(`git has no commit ${after}`);
    return (await this.git.changes(from, to)).map((c) => ({ path: c.path, blob: c.new?.oid ?? null, executable: c.new?.mode === '100755' }));
  }
}
