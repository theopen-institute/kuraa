// A space's files moved and brought (0066, 0069): a file moved to a space or out of one, a rename carried into the spaces,
// another device's history of a space brought in, and a space's file set aside where the workspace's own takes its path.
import { isUtf8 } from 'node:buffer';
import { lstat, mkdir, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { indexIds, looseIds, packsIn } from './housekeeping.js';

import { needed, withTrailers } from './committer.js';
import { HttpError } from './base/errors.js';
import { absent, present, readNoFollow, TREE_READ_MOST, writeAtomic } from './base/files.js';
import { blobId } from './git.js';
import type { HostPorts } from './host-ports.js';
import { DATA } from './peers/index.js';
import { besideName, movedTrailer, NotBrought, WaitingForPolicy, type MergeOutcome } from './merging.js';
import { describeEdit } from './messages.js';
import { leads, type RoomRecord } from './room-records.js';
import type { Turn } from './base/serial.js';
import { SPACES, spaceRef } from './spaces.js';
import type { KeptAside } from './incoming-deletions.js';

/** The tree with nothing in it, as git names it. */
const EMPTY_TREE = '4b825dc642cb6eb9a060e54bf8d69288fbee4904';

/** What moving spaces' files is given of the host's own: its rooms, and its commits' trailer, signing and removal. */
export interface SpaceMovesPort {
  roomAt(branch: string, path: string): RoomRecord | undefined;
  current(rec: RoomRecord): ReturnType<RoomRecord['type']['parse']>['doc'];
  closeGone(rec: RoomRecord, to: string | null): void;
  checkOutside(turn: Turn, rec: RoomRecord): Promise<void>;
  unmarkWritten(rec: RoomRecord): Promise<void>;
  trailersHere(): Promise<string[]>;
  signRaw(raw: Buffer): Promise<Buffer>;
  commitRemoval(path: string, message: string): Promise<void>;
  /** Files another device's work deletes, linked aside before they go, to be put away, never removed outright (0822). */
  keepAside(paths: readonly string[]): Promise<KeptAside | null>;
}

/** Spaces' files moved, carried and brought in. */
export class SpaceMoves {
  constructor(private readonly host: Pick<HostPorts, 'git' | 'spaces' | 'peers' | 'features' | 'gate' | 'resolvePath' | 'branchName' | 'requireWritable' | 'commitAll' | 'checkAll' | 'refsChanged' | 'filesChanged' | 'log' | 'serial' | 'merge' | 'typeFor' | 'filesOfDocument' | 'commitPaths' | 'commitIntoSpace' | 'flushNow' | 'commitNow'>, private readonly port: SpaceMovesPort) {}

  /**
   * Bring another device's history of a space in (0066): onto this device's
   * history of it on that branch, as branches are (a merge, judged by the write
   * rules), and the space's files that changed into the working tree, if it is
   * the branch checked out.
   */
  async bringSpace(turn: Turn, id: string, branch: string, ref: string): Promise<MergeOutcome> {
    const theirs = needed(await this.host.git.commitAt(ref), ref);
    const own = spaceRef(id, branch);
    const current = (await this.host.branchName()) === branch;
    if (current) {
      await this.host.requireWritable();
      await this.host.commitAll(turn);
      // Its files changed outside the app that what comes changes too: committed into it first, merged with what comes.
      await this.commitSpaceInTheWay(turn, id, branch, theirs);
    }
    const mine = (await this.host.git.commitAt(own)) ?? '';
    // What the working tree has of the space now (its branch, or the one it is read from).
    const readNow = current && this.host.spaces.refOf(id) ? ((await this.host.git.commitAt(this.host.spaces.refOf(id)!)) ?? '') : '';
    const base = mine || readNow;
    if (!base && this.host.gate) {
      // A space's history arriving here for the first time is judged too (0071): taken whole, or not at all.
      const g = await this.host.gate(null, theirs, id);
      if (g.waitFor.length) throw new WaitingForPolicy(g.waitFor);
      if (g.refused.length) throw new NotBrought(`holds changes not its makers’ to make (${[...new Set(g.refused.map((r) => r.path))].join(', ')}): not brought in`);
    }
    const outcome = base ? await this.host.merge(base, theirs, id) : { commit: theirs, kind: 'fast-forward' as const, conflicts: [], copies: [] };
    if (outcome.commit === mine) return outcome;
    const point = () => this.host.git.setRef(own, outcome.commit, { expect: mine || null, reason: `bring in a space's ${branch}` });
    if (!current) {
      await point();
      this.host.refsChanged();
      return outcome;
    }
    // Its files written first, then its ref moved (0832): a stop between the two leaves files of the space that its ref
    // does not have yet, taken for edits made here and merged with what comes again (the same, so nothing), never its
    // ref ahead of the files, whose old bytes the next sweep would commit as edits made here, undoing what came.
    const deleting: string[] = [];
    for (const c of await this.host.spaces.changes(readNow || null, outcome.commit)) {
      // A file the workspace's own branch has stays the workspace's (spaces.ts).
      if (await this.host.git.has(`HEAD:${c.path}`)) continue;
      const abs = this.host.resolvePath(c.path);
      if (c.blob) {
        await mkdir(dirname(abs), { recursive: true });
        await writeAtomic(abs, await this.host.git.read(c.blob), { executable: c.executable });
      } else deleting.push(c.path);
    }
    // Those it deletes put away, never removed outright (0822): linked aside, then taken out of the folder.
    if (deleting.length) {
      const aside = await this.port.keepAside(deleting);
      for (const p of deleting) await rm(this.host.resolvePath(p), { force: true });
      const by = mine ? await this.host.git.log({ from: [outcome.commit], not: [mine], merges: 'none', max: 20 }).catch(() => []) : [];
      await aside?.done({ by: [...new Set(by.map((c) => c.author.name).filter(Boolean))], files: deleting.length >= 3 && deleting.length <= 10 ? (await this.host.git.list(outcome.commit, { recursive: true, mayFail: true })).filter((e) => e.type === 'blob').length + deleting.length : 0, from: readNow, space: id })
        .catch((e) => this.host.log(`could not put away what another device deleted of a space: ${(e as Error).message}`));
    }
    await point();
    await this.host.spaces.reread();
    await this.host.checkAll(turn);
    this.host.filesChanged(null, { rooms: true });
    this.host.refsChanged();
    return outcome;
  }

  /**
   * Every space this copy holds let go of (0073, step 4: a server in a sealed workspace reads none): their branches and
   * what was fetched of them, and their files taken out of the working tree. Their objects stay in the store until it
   * is packed anew. `also`: other prefixes its spaces' refs are kept under (what was fetched of them). How many spaces
   * it held. `only`: those spaces alone (0938: a server of a workspace not sealed, of the spaces sealed on their own).
   */
  async dropSpaces(turn: Turn, also: readonly string[] = [], only?: ReadonlySet<string>): Promise<number> {
    const ofOnly = (name: string) => !only || [...only].some((id) => name.includes(`/${id}/`));
    const own = (await this.host.git.refs(SPACES)).filter((r) => ofOnly(r.name));
    const refs = [...own];
    for (const prefix of also) refs.push(...(await this.host.git.refs(prefix)).filter((r) => ofOnly(r.name)));
    if (!refs.length) return 0;
    const ids = new Set(own.map((r) => r.name.slice(SPACES.length, SPACES.length + 32)));
    for (const id of this.host.spaces.ids()) {
      if (only && !only.has(id)) continue;
      const ref = this.host.spaces.refOf(id);
      const at = ref ? await this.host.git.commitAt(ref) : null;
      if (!at) continue;
      for (const f of await this.host.git.list(at, { recursive: true })) {
        if (f.type !== 'blob' || (await this.host.git.has(`HEAD:${f.path}`))) continue;
        await rm(this.host.resolvePath(f.path), { force: true });
      }
    }
    await this.host.git.setRefs(refs.map((r) => ({ name: r.name, oid: null })));
    await this.host.spaces.reread();
    await this.host.checkAll(turn);
    this.host.filesChanged(null, { rooms: true });
    this.host.refsChanged();
    return ids.size;
  }

  /**
   * The workspace's own history let go of (0757: a server of a sealed workspace reads it no more, and carries it sealed,
   * as the everyone-space's packs): its branches and what was fetched of others', HEAD's files taken out of the
   * working tree and the index, so that nothing here commits them again. Their objects stay in the store until it is
   * packed anew. How many branches it held.
   */
  async dropBranches(turn: Turn): Promise<number> {
    const own = await this.host.git.refs('refs/heads/');
    // And the devices' shelves, theirs and what was fetched of them: carried sealed too (0757).
    const refs = [...own, ...(await this.host.git.refs('refs/remotes/')), ...(await this.host.git.refs(DATA)), ...(await this.host.git.refs('refs/kuraa/fetched/'))];
    if (!refs.length) return 0;
    const head = await this.host.git.commitAt('HEAD');
    const files = head ? (await this.host.git.list(head, { recursive: true })).filter((f) => f.type === 'blob').map((f) => f.path) : [];
    for (const path of files) await rm(this.host.resolvePath(path), { force: true });
    await this.host.git.unstage(files);
    await this.host.git.setRefs(refs.map((r) => ({ name: r.name, oid: null })));
    await this.host.spaces.reread();
    await this.host.checkAll(turn);
    this.host.filesChanged(null, { rooms: true });
    this.host.refsChanged();
    return own.length;
  }

  /**
   * A store no ref is left in emptied (0868, Stage 3's fourth gap): a server of a sealed workspace, having let go of
   * its spaces and branches (dropSpaces, dropBranches), keeps their objects otherwise for good, as it fetches and
   * commits nothing that would pack them anew. Only where not one ref is left, so that nothing here reaches any of
   * them: what the index still lists taken out of the working tree and the index (as dropBranches takes HEAD's), then
   * every object, and the reflogs that name them. How many objects went.
   */
  async dropUnreached(turn: Turn): Promise<number> {
    const git = this.host.git;
    if ((await git.refs()).length) return 0;
    const dir = await git.gitDir();
    const objects = join(dir, 'objects');
    const ids = looseIds(objects);
    for (const p of packsIn(objects)) if (!p.kept) ids.push(...indexIds(join(objects, 'pack', `${p.name}.idx`)));
    // The empty tree left: reading an empty index writes it again (indexTree).
    const gone = ids.filter((id) => id !== EMPTY_TREE);
    if (!gone.length) return 0;
    const files = (await git.list(await git.indexTree(), { recursive: true })).filter((f) => f.type === 'blob').map((f) => f.path);
    for (const path of files) await rm(this.host.resolvePath(path), { force: true });
    await git.unstage(files);
    const n = await git.dropVersions(gone);
    await rm(join(dir, 'logs'), { recursive: true, force: true });
    if (files.length) {
      await this.host.checkAll(turn);
      this.host.filesChanged(null, { rooms: true });
    }
    return n;
  }

  /**
   * A space's files changed in another program (plain git never sees them: they are in no branch, and excluded) that
   * the commits `theirs` brings the space change too: each committed into its space first, as commitInTheWay commits
   * the workspace's own (0037, 0136), so that what comes is merged with it, never written over it. A file with a room
   * open is taken into its room first, as any outside change.
   */
  private async commitSpaceInTheWay(turn: Turn, id: string, branch: string, theirs: string): Promise<void> {
    const read = this.host.spaces.refOf(id);
    // What the working tree has of the space, and what this device has of it on the branch (or, lacking that, the former).
    const readNow = read ? await this.host.git.commitAt(read) : null;
    const base = (await this.host.git.commitAt(spaceRef(id, branch))) ?? readNow;
    // What comes changes, since the two last met; where they never did, wherever they differ; with nothing here, all it has.
    const met = base ? await this.host.git.mergeBase(base, theirs) : null;
    const coming = await this.host.git.changes(met ?? base, theirs).catch(() => null);
    if (!coming) return;
    for (const { path } of coming) {
      // A path the workspace's own branch has stays the workspace's, and is not written from the space (bringSpace).
      if (await this.host.git.has(`HEAD:${path}`)) continue;
      let abs: string;
      try {
        abs = this.host.resolvePath(path);
      } catch {
        continue;
      }
      // A file as it is here: one deleted here is not in the way, and a link is never read (0037). One that could not be
      // looked at stops the bringing in (0832), never written over unkept.
      const here = await lstat(abs).catch((e) => absent(e, null));
      if (!here?.isFile()) continue;
      const rec = this.port.roomAt(branch, path);
      if (rec) {
        // Changed on the disk since its room last looked (the watcher has not said yet): into the room, and committed from it.
        await this.port.checkOutside(turn, rec);
        if (leads(rec)) {
          await this.host.flushNow(turn, rec);
          await this.host.commitNow(turn, rec);
        }
      }
      const bytes = await readNoFollow(abs);
      const was = readNow ? await this.host.git.objectAt(readNow, path) : null;
      if (blobId(bytes) === was) continue;
      const before = was ? await this.host.git.read(was).catch(() => null) : null;
      const text = isUtf8(bytes) && bytes.length <= TREE_READ_MOST ? bytes.toString('utf8') : null;
      const message = text !== null ? describeEdit(this.host.typeFor(path), path, before && isUtf8(before) ? before.toString('utf8') : null, text, []) : `${was ? 'Edit' : 'Create'} ${path.slice(path.lastIndexOf('/') + 1)}`;
      if (await this.host.commitIntoSpace(turn, this.host.spaces.spaceOf(path) ?? id, [path], message)) this.host.log(`${path} was changed here and in no commit of its space: committed there before the work that changes it too comes in`);
    }
  }

  /**
   * Move a file to a space (or, null, to the workspace's own files) (0066): out
   * of where it is, as a commit there (its history stays there, with those who
   * read it then), and into the other, as it is now.
   */
  async moveToSpace(path: string, target: string | null): Promise<void> {
    if (!this.host.peers) throw new Error('Spaces are for a workspace shared with other devices');
    // What is kept beside a document goes where it goes (0082).
    // Only this person's own: others' are theirs to move (0082), and stay where those who read the document could read them.
    // Its own files (0109: `report.md.files/`) all go: they are the document's, read by whoever reads it.
    for (const p of [path, ...(await this.host.features.ownFilesOf(path)), ...(await this.host.filesOfDocument(path))]) await this.moveOneToSpace(p, target);
  }

  private async moveOneToSpace(path: string, target: string | null): Promise<void> {
    await this.host.serial(async (turn) => {
      await this.host.requireWritable();
      await this.host.commitAll(turn);
      const branch = await this.host.branchName();
      if (!branch) throw new Error('No branch is checked out');
      const from = this.host.spaces.spaceOf(path);
      if (from === target) return;
      // A plain file: into the space as the working tree has it (its mode too), never through a link (spaces.ts).
      if (!(await lstat(this.host.resolvePath(path))).isFile()) throw new HttpError(409, `${path} is not a plain file`);
      const trailers = await this.port.trailersHere();
      const message = (what: string) => withTrailers(what, [], trailers);
      // Into the space first, then out of where it was: a move that fails half-way leaves the file where it was, or in
      // both (the wider shows, as before the move), never in neither, where its next commit would be everyone's.
      if (target) await this.host.spaces.commit(target, branch, [{ path }], message(`Move ${path} here`), (raw) => this.port.signRaw(raw), { keepIndex: true });
      if (from) await this.host.spaces.commit(from, branch, [{ path, content: null }], message(`Move ${path} to ${target ? 'another audience' : 'everyone in the workspace'}`), (raw) => this.port.signRaw(raw), { keepIndex: true });
      else await this.port.commitRemoval(path, message(`Move ${path} to a narrower audience`));
      await this.host.spaces.reread();
      // Its room, open here, is for its new readers now: this person chose them.
      const rec = this.port.roomAt(branch, path);
      if (rec) rec.openedFor(target);
      if (!target) await this.host.commitPaths(turn, [path], message(`Move ${path} to everyone in the workspace`));
      this.host.refsChanged();
      this.host.filesChanged([path], { rooms: true });
    });
  }

  /**
   * A rename or move of files in spaces (0069): each stays in its space, at its
   * new path (taken away at the old one), as a commit there. Before the
   * workspace's own commit of the move, which then leaves them be.
   */
  async carrySpaces(_turn: Turn, from: string, to: string, isFolder: boolean): Promise<void> {
    const moved = this.host.spaces?.entries().filter(([p]) => (isFolder ? p.startsWith(`${from}/`) : p === from)) ?? [];
    if (!moved.length) return;
    const branch = await this.host.branchName();
    if (!branch) throw new Error('No branch is checked out');
    const bySpace = new Map<string, { path: string; content?: null }[]>();
    for (const [p, id] of moved) {
      const next = isFolder ? `${to}/${p.slice(from.length + 1)}` : to;
      bySpace.set(id, [...(bySpace.get(id) ?? []), { path: p, content: null }, { path: next }]);
    }
    const message = withTrailers(isFolder ? `Move ${from}/ to ${to}/` : `Rename ${from} to ${to}`, [], [...(await this.port.trailersHere()), movedTrailer(from, to)]);
    for (const [id, changes] of bySpace) await this.host.spaces.commit(id, branch, changes, message, (raw) => this.port.signRaw(raw));
    this.host.refsChanged();
  }

  /**
   * Files of spaces at paths the workspace's own branch is to have (`next` adds them to `head`), made way for before
   * git writes them (integrate): where both have a path the wider shows (spaces.ts), and git writes the branch's file
   * over the space's, which it ignores, unasked. Each is kept in its space beside it first (setAsideInSpace), as this
   * device has it (its room's text where this device writes it, else the file here, else as committed there), its
   * room closed and its people sent there: nothing written for a space's readers is lost, nor ever written into the
   * file everyone reads, nor committed for them (0066).
   */
  /**
   * The other way round (0066): a path the workspace's own branch gives up (taken out of it, as when someone moves a
   * file to fewer readers on another device) that a space holds. Where the space came first, its file stayed the
   * workspace's then (spaces.ts, refresh: the own branch's wins) and was never written; now it is the space's: the
   * index made again, and its file written where the workspace's was. Called once `next` is checked out.
   */
  async showWhatOwnGaveUp(head: string | null, next: string): Promise<void> {
    if (!head || !this.host.spaces) return;
    const from = await this.host.git.treeAt(head);
    const to = await this.host.git.treeAt(next);
    const gone = to ? (await this.host.git.changes(from, to).catch(() => [])).filter((c) => c.old && !c.new).map((c) => c.path) : [];
    if (!gone.length) return;
    await this.host.spaces.reread();
    const held = new Map(this.host.spaces.entries());
    let shown = false;
    for (const path of gone) {
      const space = held.get(path);
      const ref = space ? this.host.spaces.refOf(space) : null;
      if (!ref) continue;
      const [entry] = await this.host.git.list(ref, { paths: [path], mayFail: true });
      // A plain file only, as bringSpace writes them (a link or a submodule is never written from a space).
      if (!entry || (entry.mode !== '100644' && entry.mode !== '100755')) continue;
      const abs = this.host.resolvePath(path);
      if (present(abs)) continue;
      await mkdir(dirname(abs), { recursive: true });
      await writeAtomic(abs, await this.host.git.read(entry.oid), { executable: entry.mode === '100755' });
      shown = true;
    }
    if (shown) this.host.filesChanged(null, { rooms: true });
  }

  async makeWayForOwn(turn: Turn, head: string | null, next: string): Promise<void> {
    if (!this.host.spaces?.entries().length) return;
    const from = head ? await this.host.git.treeAt(head) : null;
    const to = await this.host.git.treeAt(next);
    const added = to ? await this.host.git.changes(from, to).catch(() => []) : [];
    const coming = new Set(added.filter((c) => !c.old).map((c) => c.path));
    const branch = (await this.host.branchName()) ?? 'HEAD';
    for (const [path, space] of this.host.spaces.entries()) {
      if (!coming.has(path)) continue;
      const rec = this.port.roomAt(branch, path);
      const abs = this.host.resolvePath(path, { link: 'self' });
      // As it is here, where it is (0832): one that could not be looked at stops the change, never taken for none.
      const st = await lstat(abs).catch((e) => absent(e, null));
      let bytes: Buffer;
      if (rec && leads(rec)) bytes = Buffer.from(rec.type.serialize(this.port.current(rec), rec.previous), 'utf8');
      else if (st?.isFile()) bytes = await readNoFollow(abs);
      else {
        const ref = this.host.spaces.refOf(space);
        const was = ref ? await this.host.git.fileAt(ref, path) : null;
        if (!was) throw new Error(`git has no ${path} in its space ${space}`);
        bytes = was;
      }
      const by = (await this.addedBy(next, path)) ?? next;
      const aside = await this.setAsideInSpace(turn, path, space, bytes, by, { executable: st?.isFile() ? (st.mode & 0o100) !== 0 : undefined, next });
      // Where the workspace's file goes, nothing of the space's is left for git to write over.
      if (st && !st.isDirectory()) await rm(abs, { force: true });
      if (rec) {
        await this.port.unmarkWritten(rec);
        this.port.closeGone(rec, aside);
      }
      this.host.log(`${path} came on the workspace's own branch: the file of that name fewer read kept for them as ${aside}`);
    }
  }

  /**
   * Keep a space's file in its space at a name of its own beside it, as a merge keeps the other version of a file
   * (`name.conflict-<commit>.md`, `by` the commit that put the workspace's own file at its path): `bytes` there, in
   * the working tree and the space's history, and taken away at its path in that history. Every device that does so
   * names it alike, so their commits meet as one. Its name, free in the working tree, the spaces, the branch checked
   * out and `next` (what is coming).
   */
  async setAsideInSpace(_turn: Turn, path: string, space: string, bytes: Buffer, by: string, o: { executable?: boolean; next?: string } = {}): Promise<string> {
    const branch = await this.host.branchName();
    if (!branch) throw new Error('No branch is checked out');
    const inGit = async (ref: string, p: string) => (await this.host.git.objectAt(ref, p)) !== null;
    const taken = async (p: string) => present(this.host.resolvePath(p, { link: 'self' })) || !!this.host.spaces.spaceOf(p) || (await inGit('HEAD', p)) || (!!o.next && (await inGit(o.next, p)));
    const first = besideName(path, by);
    let aside = first;
    for (let n = 2; await taken(aside); n++) aside = first.replace(/(\.conflict-[0-9a-z]+)/, `$1-${n}`);
    const abs = this.host.resolvePath(aside);
    await mkdir(dirname(abs), { recursive: true });
    await writeAtomic(abs, bytes, { executable: o.executable });
    try {
      const message = withTrailers(`Keep ${path} for those who read it as ${aside.slice(aside.lastIndexOf('/') + 1)}: others read the file at its path now`, [], await this.port.trailersHere());
      await this.host.spaces.commit(space, branch, [{ path, content: null }, { path: aside }], message, (raw) => this.port.signRaw(raw));
    } catch (e) {
      await rm(abs, { force: true });
      throw e;
    }
    this.host.refsChanged();
    this.host.filesChanged([aside], { rooms: true });
    return aside;
  }

  /** The last commit from `rev` that added `path`, or null. */
  async addedBy(rev: string, path: string): Promise<string | null> {
    const [c] = await this.host.git.log({ from: [rev], paths: [path], max: 1, added: true }).catch(() => []);
    return c?.oid ?? null;
  }
}
