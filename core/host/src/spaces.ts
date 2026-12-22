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
import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { Repository } from './repository.js';
import { readIfThere, writeAtomic } from './base/files.js';
import { SPACES, spaceRef } from './base/spaceRefs.js';
import { LimitedMoves, type Limited } from './limited.js';
import { documentOfFiles } from '@kuraa-writer/kernel/references';

/** A space's refs, named in the sync core's leaf (0792 R2). */
export { SPACES, spaceOfRef, spaceRef } from './base/spaceRefs.js';
/** The workspace's own history on a branch (HEAD where none is named). */
const ownRef = (branch: string | null) => (branch ? `refs/heads/${branch}` : 'HEAD');
const BEGIN = '# kuraa: the files of spaces this device holds (written by kuraa; do not edit)';
const END = '# kuraa: end of spaces';
/** The block's line naming the branch the files are laid out for (a comment to git). */
const LAID_OUT = '# kuraa: laid out for the branch ';

/** A path as an exclude line that matches it alone: anchored, with gitignore's special characters escaped. */
const excludeLine = (path: string) => `/${path.replace(/[\\*?[\]!#]/g, (c) => `\\${c}`).replace(/ $/, '\\ ')}`;

/** Which history a path is in on a branch (0613 2A): its space's, or the workspace's own (`refs/heads/<branch>`). */
export interface History {
  /** The ref it is committed on and read from. */
  ref: string;
  /** Its space; null: the workspace's own, as is every path no space holds there. */
  space: string | null;
}

/** A file of a space as a branch has it: its space, its blob, and whether it is a script. */
export interface SpaceFile {
  space: string;
  oid: string;
  executable: boolean;
  /** Its move here, where the workspace's own branch still has the path too (1000 A17: limited.ts). */
  limited?: Limited;
}

/** A file moved into a space, for what only a device that has the move too is told of it live (peers/rooms.ts). */
export interface MovedInto {
  space: string;
  branch: string;
  /** The commit that put it there. */
  commit: string;
}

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
  /** Space → the commit its ref read was at when the index last took it in (refresh, or a commit made here: took). */
  private readAt = new Map<string, string>();
  /** The branch the index is for: the one the folder's files of spaces are laid out for (refresh). */
  private branch: string | null = null;

  /** Files being moved here whose removal from the workspace's own branch has not come (1000 A17): the space's all the same. */
  private limited = new Map<string, Limited>();
  /** Files moved into a space since this host started, or under way as it did: each with the move. */
  private readonly movedHere = new Map<string, MovedInto>();
  private readonly moves: LimitedMoves;

  /** `mayTakeOut`: whether whoever signed a commit may change a file in the workspace's own history (limited.ts). */
  constructor(private readonly git: Repository, private readonly dir: string, mayTakeOut: (commit: string, path: string) => Promise<boolean> = async () => true) {
    this.moves = new LimitedMoves(git, mayTakeOut);
  }

  /** The files of spaces the workspace's own branch still has too, their move under way (1000 A17), each with it. */
  stillInOwn(): ReadonlyMap<string, Limited> {
    return this.limited;
  }

  /** The move that put a file into the space it is in, where it was made or seen since this host started. */
  movedInto(path: string): MovedInto | null {
    const m = this.movedHere.get(path);
    return m && this.index.get(path) === m.space ? m : null;
  }

  /** Every such move, of a file still in the space it was moved into. */
  movedLately(): MovedInto[] {
    return [...this.movedHere.keys()].flatMap((p) => this.movedInto(p) ?? []);
  }

  /** A file moved into a space by this device. */
  noteMoved(path: string, moved: MovedInto): void {
    this.movedHere.set(path, moved);
  }

  /**
   * The move of a file into the space it is read from here, still under way where the workspace's own branch is at `own`
   * (1000 A17); null: complete there, or none (the path in both by collision). Only of the same branch of both.
   */
  async underWay(id: string, path: string, own: string, tip?: string): Promise<Limited | null> {
    const ref = this.branch ? spaceRef(id, this.branch) : null;
    const [at, ownAt] = [tip ?? (ref && this.readFrom.get(id) === ref ? await this.git.commitAt(ref) : null), await this.git.commitAt(own)];
    return at && ownAt && this.branch ? this.moves.underWay(at, ownAt, this.branch, path) : null;
  }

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

  /** The branch the index (spaceOf, entries, refOf) is for: the one the folder's files of spaces are laid out for. */
  readFor(): string | null {
    return this.branch;
  }

  /**
   * Read the spaces for a branch, and keep plain git off their files. Only where the folder's files of spaces are made
   * that branch's too (a branch switched: FollowGit; a host starting); after a history brought in, `reread`. A commit
   * made here (`commit`) brings the index up to date itself, from what it changed.
   */
  async refresh(branch: string | null): Promise<Map<string, SpaceFile>> {
    const { files, readFrom, at } = await this.filesAt(branch);
    this.index = new Map([...files].map(([path, f]) => [path, f.space]));
    this.limited = new Map([...files].flatMap(([path, f]) => (f.limited ? [[path, f.limited] as const] : [])));
    for (const [path, m] of this.limited) this.movedHere.set(path, { space: this.index.get(path)!, branch: m.branch, commit: m.commit });
    this.readFrom = readFrom;
    this.readAt = at;
    this.branch = branch;
    await this.writeExclude();
    // Out of git's index, where the workspace's own branch still has them: plain git, asked to commit everything, never
    // takes what they hold now for everyone.
    if (this.limited.size) await this.git.unstage([...this.limited.keys()]).catch(() => undefined);
    return files;
  }

  /** Read the spaces again after their refs changed (a history brought in), for the branch they are read for. */
  async reread(): Promise<void> {
    await this.refresh(this.branch);
  }

  /** The ref each space is read from for a branch: its own of that name, else its `main`, else its first; by ID. */
  private async readRefs(branch: string | null): Promise<Map<string, string>> {
    const byId = new Map<string, Set<string>>();
    for (const { name: ref } of await this.git.refs(SPACES)) {
      const m = /^refs\/spaces\/([0-9a-f]{32})\/heads\/(.+)$/.exec(ref);
      if (m) byId.set(m[1]!, (byId.get(m[1]!) ?? new Set()).add(m[2]!));
    }
    const readFrom = new Map<string, string>();
    for (const [id, branches] of [...byId].sort(([a], [b]) => (a < b ? -1 : 1))) {
      const b = branch && branches.has(branch) ? branch : branches.has('main') ? 'main' : [...branches].sort()[0]!;
      readFrom.set(id, spaceRef(id, b));
    }
    return readFrom;
  }

  /**
   * The files the spaces hold for a branch, each with its space and blob; the ref each space is read from there, and the
   * commit it was read at.
   */
  async filesAt(branch: string | null): Promise<{ files: Map<string, SpaceFile>; readFrom: Map<string, string>; at: Map<string, string> }> {
    const readFrom = await this.readRefs(branch);
    // A path the workspace's own branch has stays the workspace's (two with one path: the wider one shows), but one whose
    // move here is under way (1000 A17: limited.ts), the space's from the moment the space has it.
    const own = new Set((await this.git.list(ownRef(branch), { recursive: true, mayFail: true })).map((e) => e.path));
    const ownAt = readFrom.size && branch ? await this.git.commitAt(ownRef(branch)) : null;
    const files = new Map<string, SpaceFile>();
    const at = new Map<string, string>();
    for (const [id, ref] of readFrom) {
      const commit = await this.git.commitAt(ref);
      if (!commit) continue;
      at.set(id, commit);
      for (const e of await this.git.list(commit, { recursive: true, mayFail: true })) {
        if (files.has(e.path)) continue;
        const limited = own.has(e.path) && ownAt && branch && ref === spaceRef(id, branch) ? await this.moves.underWay(commit, ownAt, branch, e.path) : null;
        if (own.has(e.path) && !limited) continue;
        files.set(e.path, { space: id, oid: e.oid, executable: e.mode === '100755', ...(limited ? { limited } : {}) });
      }
    }
    return { files, readFrom, at };
  }

  /**
   * The index brought up to date after a commit made here into a space on a branch (0613 2H): from what changed in the
   * space since the index last took it in, as `refresh` would read it, not every space's tree and the branch's listed
   * again. Read again whole where the commit may change which ref a space is read from (a space's first ref, or one read
   * by its name's order alone).
   */
  private async took(id: string, branch: string, commit: string): Promise<void> {
    const read = this.readFrom.get(id);
    const was = this.readAt.get(id);
    if (read !== spaceRef(id, branch)) {
      if (branch !== this.branch) {
        // Read from its own ref for the branch checked out, or its main, which a ref of another branch never displaces.
        if (read === spaceRef(id, 'main') || (this.branch !== null && read === spaceRef(id, this.branch))) return;
        return this.reread();
      }
      if (!read || !was) return this.reread();
      // Its first commit on the branch checked out, made from the ref it was read from: read from its own now.
      this.readFrom.set(id, spaceRef(id, branch));
    }
    const [from, to] = [was ? await this.git.treeAt(was) : null, await this.git.treeAt(commit)];
    if (!was || !from || !to) return this.reread();
    const changes = await this.git.changes(from, to);
    this.readAt.set(id, commit);
    if (!changes.length) return;
    const paths = changes.map((c) => c.path);
    // As refresh reads them: a path the workspace's own branch has is its own; else the first space's by ID.
    const own = new Set((await this.git.list(ownRef(this.branch), { recursive: true, paths, mayFail: true })).map((e) => e.path));
    const gone: string[] = [];
    for (const c of changes) {
      const holder = this.index.get(c.path);
      // One whose move here is under way stays the space's while the space has it (1000 A17).
      if (c.new && holder === id && this.limited.has(c.path)) continue;
      if (c.new && own.has(c.path)) {
        if (holder === id) this.index.delete(c.path);
      } else if (c.new) {
        if (!holder || id < holder) this.index.set(c.path, id);
      } else if (holder === id) {
        this.index.delete(c.path);
        this.limited.delete(c.path);
        gone.push(c.path);
      }
    }
    // A path this space gave up that another holds: that one's now.
    for (const [other, ref] of gone.length ? this.readFrom : []) {
      if (other === id) continue;
      const left = gone.filter((p) => !this.index.has(p) && !own.has(p));
      if (!left.length) break;
      const asked = new Set(left);
      for (const e of await this.git.list(ref, { recursive: true, paths: left, mayFail: true })) {
        if (asked.has(e.path) && !this.index.has(e.path)) this.index.set(e.path, other);
      }
    }
    await this.writeExclude();
  }

  /**
   * Which history a path is in on a branch (0613 2A): the one question each writer asks (a commit, a delete undone,
   * the outside sweep, a room's file committed onto a branch not checked out, a branch switched). As `refresh` reads
   * it: a path the workspace's own branch has is its own; else the first space (by ID) whose ref read for the branch
   * has it; else, in no history there, its document's where it is one of a document's own files in a space (0938, step
   * 1b: nothing made for a private file on the workspace's own branch); else the workspace's own (a new file goes where
   * its folder says: Peers.spaceForNew).
   */
  async historyOf(path: string, branch: string | null): Promise<History> {
    const own = ownRef(branch);
    if (branch === this.branch) {
      const space = this.index.get(path);
      return space ? { ref: this.readFrom.get(space)!, space } : ((await this.besideItsDocument(path, own, branch)) ?? { ref: own, space: null });
    }
    const ownAt = (await this.git.objectAt(own, path)) ? await this.git.commitAt(own) : null;
    for (const [id, ref] of await this.readRefs(branch)) {
      if (!(await this.git.objectAt(ref, path))) continue;
      const tip = ownAt && branch && ref === spaceRef(id, branch) ? await this.git.commitAt(ref) : null;
      if (!ownAt || (tip && (await this.moves.underWay(tip, ownAt, branch!, path)))) return { ref, space: id };
    }
    if (ownAt) return { ref: own, space: null };
    return (await this.besideItsDocument(path, own, branch)) ?? { ref: own, space: null };
  }

  /** A document's own file in no space's history (0109): its document's space's, where that is one and the workspace's own branch has it not. */
  private async besideItsDocument(path: string, own: string, branch: string | null): Promise<History | null> {
    const doc = documentOfFiles(path);
    if (doc === null) return null;
    const of = await this.historyOf(doc, branch);
    if (!of.space || (await this.git.objectAt(own, path))) return null;
    return of;
  }

  /**
   * The files of spaces among `paths` on a branch, and in the folders among them, each with its space (historyOf);
   * and the paths of `paths` that are no space's file (the workspace's own, and folders).
   */
  async spacesOf(paths: readonly string[], branch: string | null): Promise<{ inSpaces: Map<string, string>; rest: string[] }> {
    const inSpaces = new Map<string, string>();
    const rest: string[] = [];
    let all: [string, string][] | null = null;
    for (const p of paths) {
      const { space } = await this.historyOf(p, branch);
      if (space) {
        inSpaces.set(p, space);
        continue;
      }
      all ??= branch === this.branch ? this.entries() : [...(await this.filesAt(branch)).files].map(([f, { space: id }]): [string, string] => [f, id]);
      for (const [f, id] of all) if (f.startsWith(`${p}/`)) inSpaces.set(f, id);
      rest.push(p);
    }
    return { inSpaces, rest };
  }

  /**
   * Those of `paths` that a space keeps on some branch (any of its refs here) though not where it is read now: a file of
   * a space on another branch left in the folder, never to be taken for a new file of the workspace's own (0613 H2).
   */
  async keptElsewhere(paths: readonly string[]): Promise<Set<string>> {
    const out = new Set<string>();
    const asked = paths.filter((p) => !this.index.has(p));
    if (!asked.length) return out;
    for (const { name } of await this.git.refs(SPACES)) {
      for (const e of await this.git.list(name, { recursive: true, paths: asked, mayFail: true })) out.add(e.path);
    }
    return out;
  }

  /**
   * The branch the folder's files of spaces were laid out for when they were last read, as the exclude says it; undefined
   * where it does not say (no spaces then, or written by a Kuraa before 0613).
   */
  async laidOutFor(): Promise<string | undefined> {
    // Not saying only where there is no exclude: one that cannot be read is thrown (0832), never taken for no branch.
    const text = await readIfThere(join(await this.git.gitDir(), 'info', 'exclude'));
    if (text === null) return undefined;
    const start = text.indexOf(BEGIN);
    const end = text.indexOf(END);
    if (start < 0 || end < start) return undefined;
    const line = text.slice(start, end).split('\n').find((l) => l.startsWith(LAID_OUT));
    return line ? line.slice(LAID_OUT.length) : undefined;
  }

  private async writeExclude(): Promise<void> {
    const file = join(await this.git.gitDir(), 'info', 'exclude');
    // Empty only where there is none (0832): one that cannot be read is never written over, losing the person's own lines.
    const text = (await readIfThere(file)) ?? '';
    const start = text.indexOf(BEGIN);
    const end = text.indexOf(END);
    const rest = start >= 0 && end > start ? text.slice(0, start) + text.slice(end + END.length).replace(/^\n/, '') : text;
    const lines = [...this.index.keys()].sort().map(excludeLine);
    // Which branch they are laid out for, where there are spaces: one switched while no host ran is followed (laidOutFor).
    if (this.readFrom.size && this.branch) lines.unshift(`${LAID_OUT}${this.branch}`);
    const block = lines.length ? `${BEGIN}\n${lines.join('\n')}\n${END}\n` : '';
    const next = `${rest}${rest && !rest.endsWith('\n') ? '\n' : ''}${block}`;
    if (next === text) return;
    await mkdir(dirname(file), { recursive: true });
    // Whole or not at all: one cut short would let plain git see the files of spaces (0613 L7).
    await writeAtomic(file, next);
  }

  /**
   * Commit changes to a space on a branch: a commit of its own history (the
   * first a root), signed by `sign`, its ref moved only if it is still where it
   * was. A space without the branch starts it from the one it is read from.
   * Null if nothing changed. By the repository's one builder (commitFiles, 0613 2B): a file from the folder as git
   * takes it (its mode as `core.fileMode` says, a script staying one), and a link never followed (0037), never
   * committed: what it points to, anywhere on this computer, would go to the space's readers. The index brought up to
   * date with it (took), but where its caller reads the spaces again after (`keepIndex`: a branch switched, a file moved
   * between audiences).
   */
  async commit(id: string, branch: string, changes: SpaceChange[], message: string, sign: (raw: Buffer) => Promise<Buffer>, o: { keepIndex?: boolean; always?: boolean } = {}): Promise<string | null> {
    const ref = spaceRef(id, branch);
    const own = (await this.git.commitAt(ref)) ?? '';
    const from = branch === this.branch ? this.readFrom.get(id) : (await this.readRefs(branch)).get(id);
    const tip = own || (from ? ((await this.git.commitAt(from)) ?? '') : '');
    const made = await this.git.commitFiles({
      base: tip || null, changes: changes.map((c) => ({ path: c.path, ...(c.content !== undefined ? { content: c.content } : {}) })),
      message: `${message.trimEnd()}\n`, sign, ref, expect: own || null, ...(o.always ? { always: true } : {}),
    });
    if (made && !o.keepIndex) await this.took(id, branch, made.commit);
    return made?.commit ?? null;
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
