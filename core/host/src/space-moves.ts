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
import { limitedTrailer } from './limited.js';
import { besideName, mergeFile, movedTrailer, NotBrought, WaitingForPolicy, type MergeOutcome } from './merging.js';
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
  /** A room's file is for other readers now: the devices that may no longer read it let go of it (peers/rooms.ts). */
  readersChanged(rec: RoomRecord, was: string | null): void;
  checkOutside(turn: Turn, rec: RoomRecord): Promise<void>;
  unmarkWritten(rec: RoomRecord): Promise<void>;
  trailersHere(): Promise<string[]>;
  signRaw(raw: Buffer): Promise<Buffer>;
  commitRemoval(path: string, message: string): Promise<void>;
  /** Files another device's work deletes, linked aside before they go, to be put away, never removed outright (0822). */
  keepAside(paths: readonly string[]): Promise<KeptAside | null>;
}

/** The workspace's own branch moved under files of spaces it has too (makeWayForOwn): what is left once git is done. */
export interface OwnMoved {
  /** The paths git was given the workspace's own version of, to move on from. */
  readonly paths: ReadonlySet<string>;
  /** The spaces' files put back; `moved`: git moved on, what the workspace's own branch had new in them merged in. */
  after(moved: boolean): Promise<void>;
}

/** Spaces' files moved, carried and brought in. */
export class SpaceMoves {
  constructor(private readonly host: Pick<HostPorts, 'git' | 'spaces' | 'peers' | 'features' | 'gate' | 'resolvePath' | 'branchName' | 'requireWritable' | 'commitAll' | 'checkAll' | 'refsChanged' | 'filesChanged' | 'log' | 'serial' | 'merge' | 'typeFor' | 'filesOfDocument' | 'commitPaths' | 'commitIntoSpace' | 'flushNow' | 'commitNow'>, private readonly port: SpaceMovesPort) {}

  /** Files whose move into their space is under way (1000 A17) that the folder has as the space's already (settleLimited). */
  private readonly laidOut = new Set<string>();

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
    const wereLimited = new Map(this.host.spaces.stillInOwn());
    for (const c of await this.host.spaces.changes(readNow || null, outcome.commit)) {
      // A file the workspace's own branch has stays the workspace's (spaces.ts), but one being moved here (1000 A17). One
      // whose move is first seen now is written once the space has it (settleLimited).
      if (!wereLimited.has(c.path) && (await this.host.git.has(`HEAD:${c.path}`))) continue;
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
      // One the workspace's own branch still has, taken out of the space before its removal came (given back to everyone,
      // say): everyone's again, as they have it, never taken for deleted here.
      await this.host.git.checkoutFiles('HEAD', deleting.filter((p) => wereLimited.has(p)));
      const by = mine ? await this.host.git.log({ from: [outcome.commit], not: [mine], merges: 'none', max: 20 }).catch(() => []) : [];
      await aside?.done({ by: [...new Set(by.map((c) => c.author.name).filter(Boolean))], files: deleting.length >= 3 && deleting.length <= 10 ? (await this.host.git.list(outcome.commit, { recursive: true, mayFail: true })).filter((e) => e.type === 'blob').length + deleting.length : 0, from: readNow, space: id })
        .catch((e) => this.host.log(`could not put away what another device deleted of a space: ${(e as Error).message}`));
    }
    await point();
    await this.host.spaces.reread();
    await this.settleLimited(turn);
    await this.host.checkAll(turn);
    this.host.filesChanged(null, { rooms: true });
    this.host.refsChanged();
    return outcome;
  }

  /**
   * Files whose move into a space is under way (1000 A17), first seen so now (not yet `laidOut`): the folder's made the
   * space's, with what was written here while they were everyone's (committed to everyone's history or not yet) merged in,
   * from the version this history and the one it was moved from last had in common; and their rooms for the space's readers. Where that version is not here, or they
   * cannot be merged, the space's as it is: what was committed stays in the workspace's own history, and what was not is
   * kept beside, in the space.
   */
  async settleLimited(turn: Turn): Promise<void> {
    for (const p of this.laidOut) if (!this.host.spaces.stillInOwn().has(p)) this.laidOut.delete(p);
    const branch = (await this.host.branchName()) ?? 'HEAD';
    for (const [path, m] of [...this.host.spaces.stillInOwn()]) {
      if (this.laidOut.has(path)) continue;
      this.laidOut.add(path);
      const space = this.host.spaces.spaceOf(path)!;
      const ref = this.host.spaces.refOf(space)!;
      const [entry] = await this.host.git.list(ref, { paths: [path], mayFail: true });
      if (!entry || (entry.mode !== '100644' && entry.mode !== '100755')) continue;
      const theirs = await this.host.git.read(entry.oid);
      const abs = this.host.resolvePath(path);
      const now = async () => ((await lstat(abs).catch((e) => absent(e, null)))?.isFile() ? await readNoFollow(abs) : null);
      const base = await this.metAt('HEAD', m.from, path);
      const mergedWith = (bytes: Buffer | null) => (bytes ? mergeFile(path, base, bytes, theirs, (p) => this.host.typeFor(p), [{ by: 'Written here' }, { by: 'As it was moved', commit: m.commit }]) : theirs);
      let here = await now();
      let merged = mergedWith(here);
      // Looked at again as it is to be written: what another program saved meanwhile is merged too, never written over.
      for (let n = 0; n < 5; n++) {
        const again = await now();
        if (again === here || (again && here?.equals(again))) break;
        here = again;
        merged = mergedWith(here);
      }
      // Nothing written where the file is as it is to be: a program saving it now has its change taken as any.
      if (!here?.equals(merged ?? theirs)) {
        await mkdir(dirname(abs), { recursive: true });
        await writeAtomic(abs, merged ?? theirs, { executable: entry.mode === '100755' });
      }
      const uncommitted = !merged && here && blobId(here) !== (await this.host.git.objectAt('HEAD', path)) ? here : null;
      const rec = this.port.roomAt(branch, path);
      if (rec) {
        rec.openedFor(space);
        this.port.readersChanged(rec, null);
      }
      this.host.log(`${path} was given to fewer readers, and the workspace's own history has it still: what is written in it here is for them from now`);
      if (merged && !merged.equals(theirs)) await this.host.commitIntoSpace(turn, space, [path], `Take what was written in ${path} before it was moved here`);
      if (uncommitted) await this.keepBesideInSpace(path, space, uncommitted, m.commit);
    }
  }

  /** A file as it was where the workspace's own history here (`own`) and the commit it was moved from last met; null where that is not here. */
  private async metAt(own: string, from: string, path: string): Promise<Buffer | null> {
    const met = await this.host.git.mergeBase(own, from);
    return met ? this.host.git.fileAt(met, path) : null;
  }

  /** Bytes of a space's file that could not be merged into it, kept beside it, in the space. */
  private async keepBesideInSpace(path: string, space: string, bytes: Buffer, by: string): Promise<void> {
    const first = besideName(path, by);
    let aside = first;
    for (let n = 2; present(this.host.resolvePath(aside, { link: 'self' })) || !!this.host.spaces.spaceOf(aside) || (await this.host.git.has(`HEAD:${aside}`)); n++) aside = first.replace(/(\.conflict-[0-9a-z]+)/, `$1-${n}`);
    const abs = this.host.resolvePath(aside);
    // Into the space first, by its bytes: never in the folder in no history, where the next sweep would take it for everyone's.
    const branch = await this.host.branchName();
    if (!branch) throw new Error('No branch is checked out');
    await this.host.spaces.commit(space, branch, [{ path: aside, content: bytes }], withTrailers(`Keep the other version of ${path} as ${aside.slice(aside.lastIndexOf('/') + 1)}`, [], await this.port.trailersHere()), (raw) => this.port.signRaw(raw));
    await writeAtomic(abs, bytes);
  }

  /**
   * As a host starts: a file whose move into a space is under way (1000 A17), in the folder as the workspace's own branch
   * has it where the space has another version, was not laid out before the host stopped (settleLimited, OwnMoved): written
   * as the space has it, never taken for an edit that undoes the space's.
   */
  async layOutLimited(): Promise<void> {
    for (const [path] of this.host.spaces.stillInOwn()) {
      this.laidOut.add(path);
      const ref = this.host.spaces.refOf(this.host.spaces.spaceOf(path)!)!;
      const [[entry], own, [here]] = [await this.host.git.list(ref, { paths: [path], mayFail: true }), await this.host.git.objectAt('HEAD', path), await this.host.git.hashFiles([path])];
      if (!entry || entry.oid === own || here !== own) continue;
      await writeAtomic(this.host.resolvePath(path), await this.host.git.read(entry.oid), { executable: entry.mode === '100755' });
    }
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
    // Being moved here, and the workspace's own still (1000 A17): as its own branch has them, once the space is let go of.
    const limited = [...this.host.spaces.stillInOwn().keys()].filter((p) => !only || only.has(this.host.spaces.spaceOf(p)!));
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
    await this.host.git.checkoutFiles('HEAD', limited);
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
      // A path the workspace's own branch has stays the workspace's, and is not written from the space (bringSpace); but
      // one being moved here, written from it (1000 A17).
      if (!this.host.spaces.stillInOwn().has(path) && (await this.host.git.has(`HEAD:${path}`))) continue;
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
      // In the workspace's own history too: its own file, or one whose move into a space never ended (its mover's device
      // stopped between the two, 1000 A17), which moving it there again ends.
      const own = target && (await this.host.git.has(`HEAD:${path}`)) ? await this.host.git.head() : null;
      if (from === target && !own) return;
      // A plain file: into the space as the working tree has it (its mode too), never through a link (spaces.ts).
      if (!(await lstat(this.host.resolvePath(path))).isFile()) throw new HttpError(409, `${path} is not a plain file`);
      const trailers = await this.port.trailersHere();
      const message = (what: string, more: string[] = []) => withTrailers(what, [], [...more, ...trailers]);
      // Into the space first, then out of where it was: a move that fails half-way leaves the file where it was, or in
      // both (the wider shows, as before the move), never in neither, where its next commit would be everyone's.
      // Where the workspace's own history has it, the commit says which commit it was moved from (limited.ts), so that a
      // device the space reaches first knows the file for the space's (1000 A17): made even where the space has it already.
      if (target && from !== target) await this.host.spaces.commit(target, branch, [{ path }], message(`Move ${path} here`, own ? [limitedTrailer(own, path, branch)] : []), (raw) => this.port.signRaw(raw), { keepIndex: true, ...(own ? { always: true } : {}) });
      const moved = target ? await this.host.git.commitAt(spaceRef(target, branch)) : null;
      if (from && from !== target) await this.host.spaces.commit(from, branch, [{ path, content: null }], message(`Move ${path} to ${target ? 'another audience' : 'everyone in the workspace'}`), (raw) => this.port.signRaw(raw), { keepIndex: true });
      if (own) await this.port.commitRemoval(path, message(`Move ${path} to a narrower audience`));
      await this.host.spaces.reread();
      if (target && moved) this.host.spaces.noteMoved(path, { space: target, branch, commit: moved });
      // Its room, open here, is for its new readers now: this person chose them.
      const rec = this.port.roomAt(branch, path);
      if (rec) {
        rec.openedFor(target);
        this.port.readersChanged(rec, from);
      }
      if (!target) await this.host.commitPaths(turn, [path], message(`Move ${path} to everyone in the workspace`), [], [], { placed: true });
      this.host.refsChanged();
      this.host.filesChanged([path], { rooms: true });
    });
  }

  /**
   * A person's own file beside a document in a space (0082), as the folder has it now, committed into that space: where it
   * was in the workspace's own history (written before the document was moved there by someone else, who leaves others'
   * files theirs to move), moved out of it with this change, which is for the document's readers (1000 A17).
   */
  async commitBeside(turn: Turn, space: string, path: string, message: string): Promise<void> {
    const branch = await this.host.branchName();
    const own = (await this.host.git.has(`HEAD:${path}`)) ? await this.host.git.head() : null;
    if (!own || !branch) return void (await this.host.commitIntoSpace(turn, space, [path], message));
    const trailers = await this.port.trailersHere();
    await this.host.requireWritable();
    const moved = await this.host.spaces.commit(space, branch, [{ path }], withTrailers(message, [], [limitedTrailer(own, path, branch), ...trailers]), (raw) => this.port.signRaw(raw), { keepIndex: true, always: true });
    await this.port.commitRemoval(path, withTrailers(`Move ${path} to a narrower audience`, [], trailers));
    await this.host.spaces.reread();
    if (moved) this.host.spaces.noteMoved(path, { space, branch, commit: moved });
    this.host.refsChanged();
    this.host.filesChanged([path], { rooms: true });
  }

  /**
   * A rename or move of files in spaces (0069): each stays in its space, at its
   * new path (taken away at the old one), as a commit there. Before the
   * workspace's own commit of the move, which then leaves them be. `moves`: each
   * file or folder that goes, a document with what is kept beside it: one commit
   * in a space, as only with their document may others' own files be moved (1139;
   * gate.ts, ownMoves).
   */
  async carrySpaces(_turn: Turn, moves: readonly (readonly [string, string])[]): Promise<void> {
    const entries = this.host.spaces?.entries() ?? [];
    const bySpace = new Map<string, { gone: string[]; put: string[]; said: Map<string, string> }>();
    for (const [from, to] of moves) {
      for (const [p, id] of entries) {
        if (p !== from && !p.startsWith(`${from}/`)) continue;
        const { gone, put, said } = bySpace.get(id) ?? { gone: [], put: [], said: new Map<string, string>() };
        gone.push(p);
        put.push(`${to}${p.slice(from.length)}`);
        // The first is what the commit is called by: the document, where it is in this space.
        said.set(movedTrailer(from, to), p === from ? `Rename ${from} to ${to}` : `Move ${from}/ to ${to}/`);
        bySpace.set(id, { gone, put, said });
      }
    }
    if (!bySpace.size) return;
    const branch = await this.host.branchName();
    if (!branch) throw new Error('No branch is checked out');
    const trailers = await this.port.trailersHere();
    for (const [id, { gone, put, said }] of bySpace) {
      const changes = [...gone.filter((p) => !put.includes(p)).map((path) => ({ path, content: null })), ...put.map((path) => ({ path }))];
      await this.host.spaces.commit(id, branch, changes, withTrailers([...said.values()][0]!, [], [...trailers, ...said.keys()]), (raw) => this.port.signRaw(raw));
    }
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

  /**
   * `makeWayForOwn`, for files whose move into their space is under way (1000 A17): where `next` has the removal, or more
   * written in everyone's, the file stays the space's: kept while git moves on from the workspace's own version, then put
   * back (OwnMoved). Where `next` has the move whole and the path all the same (given back to everyone, or changed by
   * someone who had not the removal), it is everyone's, and the space's is set aside as any.
   */
  async makeWayForOwn(turn: Turn, head: string | null, next: string): Promise<OwnMoved> {
    const kept: { path: string; bytes: Buffer | null; executable: boolean; was: string | null; will: string | null; from: string }[] = [];
    const moved: OwnMoved = { paths: new Set(), after: (did) => this.putBack(turn, kept, did) };
    if (!this.host.spaces?.entries().length) return moved;
    const limited = this.host.spaces.stillInOwn();
    const from = head ? await this.host.git.treeAt(head) : null;
    const to = await this.host.git.treeAt(next);
    const added = to ? await this.host.git.changes(from, to).catch(() => []) : [];
    const coming = new Set(added.filter((c) => !c.old).map((c) => c.path));
    const branch = (await this.host.branchName()) ?? 'HEAD';
    try {
      for (const [path, space] of this.host.spaces.entries()) {
        const under = limited.get(path);
        if (!coming.has(path) && !under) continue;
        const [was, will] = [head ? await this.host.git.objectAt(head, path) : null, await this.host.git.objectAt(next, path)];
        // Nothing of it changes in the workspace's own branch: git leaves it, unless the move is whole there now.
        const still = will ? await this.host.spaces.underWay(space, path, next) : under;
        const rec = this.port.roomAt(branch, path);
        const abs = this.host.resolvePath(path, { link: 'self' });
        // As it is here, where it is (0832): one that could not be looked at stops the change, never taken for none.
        const st = await lstat(abs).catch((e) => absent(e, null));
        if (still) {
          if (was === will) continue;
          kept.push({ path, bytes: st?.isFile() ? await readNoFollow(abs) : null, executable: st?.isFile() ? (st.mode & 0o100) !== 0 : false, was, will, from: still.from });
          (moved.paths as Set<string>).add(path);
          // Written over where the branch has it, never first taken away: a host stopped between the two would find it deleted.
          if (was) await this.host.git.checkoutFiles('HEAD', [path]);
          else if (st?.isFile()) await rm(abs, { force: true });
          continue;
        }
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
        // Where the branch had it all along, as it had it, for git to go on from.
        if (was) await this.host.git.checkoutFiles('HEAD', [path]);
        if (rec) {
          await this.port.unmarkWritten(rec);
          this.port.closeGone(rec, aside);
        }
        this.host.log(`${path} came on the workspace's own branch: the file of that name fewer read kept for them as ${aside}`);
      }
    } catch (e) {
      // Stopped part way: those taken out of git's way so far put back, never left as everyone has them for the space to take.
      await moved.after(false).catch((err) => this.host.log(`could not put files being moved into spaces back: ${(err as Error).message}`));
      throw e;
    }
    return moved;
  }

  /** Files of spaces put back over the workspace's own once git has moved on (OwnMoved), or has not. */
  private async putBack(turn: Turn, kept: { path: string; bytes: Buffer | null; executable: boolean; was: string | null; will: string | null; from: string }[], moved: boolean): Promise<void> {
    if (!kept.length) return;
    const more: string[] = [];
    for (const f of kept) {
      const abs = this.host.resolvePath(f.path);
      if (!f.bytes) {
        await rm(abs, { force: true });
        continue;
      }
      let bytes = f.bytes;
      if (moved && f.will) {
        // Written in everyone's by someone who has not the move yet: into the space's too, or no one here would see it.
        const base = f.was ? await this.host.git.read(f.was) : await this.metAt('HEAD', f.from, f.path);
        const merged = mergeFile(f.path, base, f.bytes, await this.host.git.read(f.will), (p) => this.host.typeFor(p), [{ by: 'As fewer read it' }, { by: 'As everyone reads it' }]);
        if (!merged) this.host.log(`${f.path} was changed for everyone too, and could not be merged: that version stays in the workspace's own history`);
        else if (!merged.equals(f.bytes)) {
          bytes = merged;
          more.push(f.path);
        }
      }
      await mkdir(dirname(abs), { recursive: true });
      await writeAtomic(abs, bytes, { executable: f.executable });
    }
    await this.host.spaces.reread();
    // Those the workspace's own had not until now, the space's since before: laid out as they are.
    for (const f of kept) this.laidOut.add(f.path);
    await this.settleLimited(turn);
    for (const path of more) await this.host.commitPaths(turn, [path], `Take what was written in ${path} for everyone`, [], [], { placed: true });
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
