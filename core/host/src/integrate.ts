// Work brought in (0025, 0066, 0136): merges made as every device makes them, judged by the workspace's write rules;
// a commit brought into the branch checked out through the working tree, or into another by its ref; a backup's
// branches brought in, and Sync; what is in the way committed first, and what follows renamed documents moved.
import { lstat, mkdir, rm, rmdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { TypeRegistry } from '@kuraa-writer/kernel';
import { COMPANIONS_FILE, FEATURES_FILE } from '@kuraa-writer/host-kit';
import { bringByRef, commitInTheWay } from './bring-in.js';
import { needed, withTrailers } from './committer.js';
import { carriedTree } from './apart.js';
import { absent, exists, readText, renameOver, writeAtomic } from './base/files.js';
import type { HostPorts } from './host-ports.js';
import { BACKUP_SPACES } from './backups.js';
import { describeOutcome, mergeCommits, mergeJudged, remakeMergeTree, type JudgedMerge, type MergeOutcome } from './merging.js';
import type { Entry } from './repository.js';
import { leads, type RoomRecord, type RoomTable } from './room-records.js';
import { blobId } from './git.js';
import { FORMAT_FILE } from './workspaceFormat.js';
import type { KeptAside } from './incoming-deletions.js';
import type { OwnMoved } from './space-moves.js';
import type { Turn } from './base/serial.js';
import { encodeDoc } from '@kuraa-writer/session-prosemirror/server';

/** How many renames of one file, one after another, are followed to where it is now (takenByCommit). */
const RENAMES_MOST = 20;

/** What bringing work in is given of the host's own: the types it merges by, its rooms, and what it does about them. */
export interface IntegratorPort {
  /** Every type the host has, its features' companions' too, on or not: what merges read files by. */
  mergeTypes(): TypeRegistry;
  rooms(): RoomTable;
  checkOutside(turn: Turn, rec: RoomRecord): Promise<void>;
  makeWayForOwn(turn: Turn, head: string | null, next: string): Promise<OwnMoved>;
  /** A path the workspace's own branch gave up that a space holds: the space's now (space-moves.ts). */
  showWhatOwnGaveUp(head: string | null, next: string): Promise<void>;
  /** Files another device's work deletes, linked aside before they go, to be put away, never removed outright (0822). */
  keepAside(paths: readonly string[], o?: { why?: string }): Promise<KeptAside | null>;
  /** A room's edits not in its file kept for the next start (Saving.saveUnsaved). */
  saveUnsaved(rec: RoomRecord): Promise<void>;
  /** The trailers a commit signed here carries: the policy it is made under, and the workspace (Committer.trailersHere). */
  trailersHere(): Promise<string[]>;
  /** A commit object signed with this device's key (Committer.signRaw). */
  signRaw(raw: Buffer): Promise<Buffer>;
  /** The first of a copy's history come (0846): said before its name is read again, which tells the pages. */
  historyCame(): void;
}

/** Work brought in, and merges made. */
export class Integrator {
  constructor(private readonly host: Pick<HostPorts, 'merge' | 'integrate' | 'bringBranch' | 'bringSpace' | 'git' | 'readGitState' | 'gate' | 'mergeSignature' | 'resolvePath' | 'branchName' | 'flushNow' | 'commitNow' | 'textAt' | 'refFor' | 'typeFor' | 'commitPaths' | 'log' | 'requireWritable' | 'commitAll' | 'commitSoon' | 'checkAll' | 'peers' | 'peerRooms' | 'refsChanged' | 'refreshName' | 'features' | 'seedOpenRooms' | 'checkGit' | 'dir' | 'filesChanged' | 'serial' | 'backups' | 'filesOfDocument' | 'carrySpaces' | 'rewriteReferences' | 'spaces'>, private readonly port: IntegratorPort) {}

  /** How this host merges as every device does (merging.ts: mergeJudged), reading files with its document types. */
  private judged(): JudgedMerge {
    return { git: this.host.git, gate: this.host.gate, typeFor: (path, head) => this.port.mergeTypes().resolve(path, head), signature: this.host.mergeSignature };
  }

  /** Merge commits as every device does (see merging.ts), reading files with this host's document types. */
  merge(x: string, y: string, space: string | null = null): Promise<MergeOutcome> {
    return mergeJudged(this.judged(), x, y, space);
  }

  /** Files another device deleted, linked aside, put away: who deleted them, and of how many the workspace had (0822). */
  private async putAside(aside: KeptAside, head: string, next: string): Promise<void> {
    const n = aside.paths.length;
    const files = n >= 3 && n <= 10 ? (await this.host.git.list(head, { recursive: true, mayFail: true })).filter((e) => e.type === 'blob').length : 0;
    const by = await this.host.git.log({ from: [next], not: [head], paths: aside.paths.slice(0, 50), merges: 'none', max: 20 }).catch(() => []);
    await aside.done({ by: [...new Set(by.map((c) => c.author.name).filter(Boolean))], files, from: head });
  }

  /** The tree of the merge of two commits as this device makes it, plainly (to check another's merge: peers/gate.ts). */
  remakeMergeTree(a: string, b: string): Promise<string> {
    return remakeMergeTree(this.judged(), a, b);
  }

  /**
   * Put back changes a merge of a branch's kept out by what was here then (its maker out of the workspace, a commit
   * their cutoff names not held), which count now that it has come (1039, the gate's 2; peers/bringing.ts judges
   * which). A commit on that merge, signed here as this device's work, with each file as the plain merge of the
   * merge's two sides has it, brought into the branch (a space's, where one is said) as any work is: merged with what
   * was written since, and judged by the others as no one's change (peers/gate.ts, putBack), by one that does not
   * know to as this person's. Whether it made one (none where the merge holds the files so already).
   */
  async restoreRefused(turn: Turn, branch: string, merge: string, changes: { commit: string; path: string }[], space: string | null = null): Promise<boolean> {
    const git = this.host.git;
    const made = await git.commit(merge);
    const tree = await git.treeAt(merge);
    if (!made || made.parents.length !== 2 || !tree) return false;
    const plain = (await mergeCommits(git, made.parents[0]!, made.parents[1]!, { typeFor: this.judged().typeFor })).commit;
    const edits = new Map<string, Entry | null>();
    for (const { path } of changes) {
      const [now, then] = await Promise.all([plain, merge].map(async (c) => (await git.list(c, { paths: [path], mayFail: true })).find((e) => e.path === path) ?? null));
      if ((now?.oid ?? null) !== (then?.oid ?? null)) edits.set(path, now ? { mode: now.mode, oid: now.oid } : null);
    }
    if (!edits.size) return false;
    const paths = [...edits.keys()].sort();
    const message = withTrailers(
      `Put back ${paths.join(', ')}\n\nKept out when work was brought in, its maker out of the workspace and what their removal named as still counting not here yet. That has come, and the change counts: put back (1039).`,
      [],
      [...changes.filter((c) => edits.has(c.path)).map((c) => `Kuraa-Restored: ${c.commit} ${c.path}`), ...(await this.port.trailersHere())],
    );
    const commit = await git.writeCommit({ tree: await git.writeTree(tree, edits), parents: [merge], message: `${message}\n`, sign: (raw) => this.port.signRaw(raw) });
    await (space ? this.host.bringSpace(turn, space, branch, commit) : this.host.bringBranch(turn, branch, commit));
    this.host.log(`put back ${paths.join(', ')}: kept out before what a removal named as still counting had come, and it counts`);
    return true;
  }

  /**
   * Where a commit took a room's file, if one did (it is in no file now, and the
   * commit that took it away is in the history): its new path if renamed (and where later ones took it from there), else null.
   * Undefined if no commit did (deleted outside git, say). Looked for in the history the room's file was in: the
   * space's it was opened for (1139), or the workspace's own.
   */
  async takenByCommit(path: string, space: string | null = null, times = 0): Promise<string | null | undefined> {
    const ref = space ? this.host.spaces?.refOf(space) : 'HEAD';
    if (!ref || (await this.host.git.has(`${ref}:${path}`))) return undefined;
    const [deleted] = await this.host.git.log({ from: [ref], paths: [path], max: 1, deleted: true });
    if (!deleted) return undefined;
    const parent = deleted.parents[0];
    if (!parent) return null;
    const changed = await this.host.git.changes(parent, deleted.oid, { renames: true }).catch(() => []);
    const next = changed.find((c) => c.from === path)?.path ?? null;
    if (next === null || times >= RENAMES_MOST) return next;
    const further = await this.takenByCommit(next, space, times + 1);
    return further === undefined ? next : further;
  }

  /**
   * Bring a commit into the current branch: a fast-forward, or a merge made as
   * every device makes it. Open rooms are committed first. Rooms this device
   * leads take the result as an outside change; rooms another device leads
   * (0077) take nothing: their file is git's, as it comes, and the device that
   * leads them brings the change in, once, when it has the commit.
   */
  async integrate(turn: Turn, ref: string, made?: MergeOutcome): Promise<MergeOutcome> {
    // Not into the middle of someone's rebase or merge: it comes in once that is done. A copy waiting for its history
    // (0846) waits for this: what comes is that history.
    const at = await this.host.readGitState();
    await this.host.requireWritable({ ...at, awaiting: false });
    await this.host.commitAll(turn);
    const theirs = needed(await this.host.git.commitAt(ref), ref);
    let head = await this.host.git.head();
    // Files changed or made here that are in no commit, and that what comes changes too: committed first, so they are
    // merged with it as anyone's work is (0136). Git moves no branch over them, and every merge stopped there.
    if (head && head !== theirs) {
      // Rooms are kept by branch, HEAD for none (where no room is: 0243).
      const branch = (await this.host.branchName()) ?? 'HEAD';
      const here = head;
      await commitInTheWay(turn, this.host, head, theirs, {
        first: async (path) => {
          const rec = this.port.rooms().at(branch, path);
          if (!rec) return;
          // What this device wrote of a session it then handed on, unable to commit it (0851: its git busy), and the
          // file as it wrote it: the session's, which its next holder commits, and which what comes may hold already.
          // Put back as committed rather than committed again here, beside that commit, as a change of this device's
          // own (the same words twice, once each side of a merge). The room holds it still.
          // (Its history's: a file being moved into a space is that space's, 1000 A17.)
          if (!leads(rec) && rec.handedOnUncommitted && this.host.refFor(path) === 'HEAD') {
            const committed = await this.host.textAt(here, path);
            const abs = this.host.resolvePath(path);
            if (committed !== null && (await exists(abs)) && blobId(await readText(abs, path)) === rec.lastHash) {
              await writeAtomic(abs, committed);
              rec.fileSeen(committed);
              rec.allCommitted();
              this.host.log(`${path}: what this device wrote of its session before handing it on, its next holder's to commit, put back as committed`);
              return;
            }
          }
          // Changed on the disk since its room last looked (the watcher has not said yet): into the room, and committed from it.
          await this.port.checkOutside(turn, rec);
          if (leads(rec)) {
            await this.host.flushNow(turn, rec);
            await this.host.commitNow(turn, rec);
          }
        },
      });
      head = await this.host.git.head();
    }
    // Made already (0846, carryOnto): the commit that holds both, which this branch moves to as it would by a merge.
    const outcome = made ?? (head ? await this.host.merge(head, theirs) : { commit: theirs, kind: 'fast-forward' as const, conflicts: [], copies: [] });
    if (outcome.commit !== head) {
      // A file the workspace's own branch takes the path of, kept for those who read it where it was (0066).
      const ownMoved = await this.port.makeWayForOwn(turn, head, outcome.commit);
      const branch = await this.host.branchName();
      const here = [...this.port.rooms().values()].filter((r) => r.branch === branch);
      const members = here.filter((r) => !leads(r));
      const { kept, aside, ignoredAside, putIgnoredAway, r } = await this.moveOn(head, outcome, here, ownMoved.paths).catch(async (e: unknown) => {
        // Whatever stopped it, the files of spaces taken out of git's way go back first.
        await ownMoved.after(false).catch((err) => this.host.log(`could not put files being moved into spaces back: ${(err as Error).message}`));
        throw e;
      });
      await ownMoved.after(r.ok);
      await putIgnoredAway();
      if (ignoredAside) this.host.log(`${ignoredAside.paths.join(', ')}, ignored here, had the name of a file that came: put away, the file that came in its place`);
      if (!r.ok) {
        await aside?.drop();
        throw new Error(`Could not update the files to ${outcome.commit.slice(0, 7)}: ${r.said}`);
      }
      if (aside && head) await this.putAside(aside, head, outcome.commit).catch((e) => this.host.log(`could not put away what another device deleted: ${(e as Error).message}`));
      if (!head) this.port.historyCame();
      // And a path it gave up that a space holds, the space's (a space brought in before the change that moved its file).
      await this.port.showWhatOwnGaveUp(head, outcome.commit);
      for (const rec of members) {
        // Git's change to the file, not an outside edit: seen, and left to the device that leads the room.
        const abs = this.host.resolvePath(rec.path);
        const now = (await exists(abs)) ? await readText(abs, rec.path).catch(() => null) : '';
        if (now === null) continue;
        rec.fileSeen(now);
        rec.notKnownCommitted();
      }
      for (const rec of kept) this.host.commitSoon(rec.room);
      this.host.log(`${outcome.kind === 'merge' ? 'merged' : 'moved to'} ${outcome.commit.slice(0, 7)}${outcome.conflicts.length ? ` (conflicts kept in ${outcome.conflicts.map((c) => c.path).join(', ')})` : ''}`);
      await this.host.checkAll(turn);
      // The rooms this device leads hold the commit now: the others in their sessions build on it.
      for (const rec of here) {
        if (members.includes(rec) || this.port.rooms().get(rec.key) !== rec) continue;
        // Only once its change came into the room (0865): with git busy since the merge, checkAll took nothing in, and
        // the commit said held would be built on by the session's next holder, the room's text written over what it
        // changed. Said once it is taken in, when git is done (FollowGit) and the room committed.
        if (!(await this.fileTakenIn(rec))) continue;
        rec.noteBase(outcome.commit);
        if (rec.session) this.host.peerRooms?.committed(rec.room);
      }
      this.host.refsChanged();
      // The workspace may have been renamed on another device.
      await this.host.refreshName();
      // Features (0082): their choices may have changed, and companions follow documents renamed elsewhere.
      // Which files the merge changed: for the features, and for the pages (0204: a PDF shown is drawn again).
      const diff = head ? (await this.host.git.changes(head, outcome.commit).catch(() => [])).map((c) => c.path) : null;
      const changed = diff && this.host.features.inUse() ? diff : [];
      if (changed.includes(FEATURES_FILE) || changed.includes(COMPANIONS_FILE)) {
        await this.host.features.refresh();
        await this.host.seedOpenRooms();
      }
      // What a Kuraa must know to change it (0208), as it came: saving may pause.
      // Its first history come (0846): no longer waiting for it, saving goes on.
      if (diff?.includes(FORMAT_FILE) || !head) void this.host.checkGit();
      await this.followRenamedDocuments(turn, changed).catch((e) => this.host.log(`could not move what is kept beside renamed documents: ${(e as Error).message}`));
      void this.host.features.emit('merge', { from: head, to: outcome.commit, paths: changed });
      // The files may have changed: every page reloads the list (and the workspace's name), and redraws a file shown that changed.
      this.host.filesChanged(diff?.length ? diff : null, { rooms: true });
    }
    return outcome;
  }

  /**
   * The files made ready for the branch to move on to a merge's outcome, and moved (`r`, git's answer): rooms with edits
   * not committed (`kept`) put back as committed, and what goes, or is in the way, linked aside. `ownMoved`: files of
   * spaces taken out of the way already (1000 A17), which the caller puts back, also where this throws.
   */
  private async moveOn(head: string | null, outcome: MergeOutcome, here: RoomRecord[], ownMoved: ReadonlySet<string>) {
    // Rooms with edits not committed (their commit failed): the file put back as committed for the move, and the
    // edits merged with what comes, as an outside change.
    // (Not those of a file kept for its space over the workspace's own: put back with them, ownMoved.)
    const kept = here.filter((r) => leads(r) && r.uncommitted && !ownMoved.has(r.path));
    for (const rec of kept) {
      // Its edits are in its file, and in nothing else where it is out of its session (its state let go of once
      // written): kept as its state before the file is put back, so they are merged with what comes, not lost (0809).
      if (!rec.session && !rec.state) rec.stateKept(encodeDoc(rec.previous.doc));
      const before = await this.host.textAt('HEAD', rec.path);
      // And on the disk, before the file that holds them is put back (0832): a stop before they are written again
      // finds them kept for the room, merged with what came when it opens; never only in the memory of a host gone.
      // Where they cannot be kept, nothing comes in now: tried again.
      rec.fileRestored(before ?? '');
      await this.port.saveUnsaved(rec);
      if (before !== null) await writeAtomic(this.host.resolvePath(rec.path), before);
      else await rm(this.host.resolvePath(rec.path), { force: true });
    }
    // What it deletes, linked aside first (0822): put away once the files are updated, never removed outright; as
    // they were where they could not be. A file moved is not deleted (renames).
    const deleting = head ? (await this.host.git.changes(head, outcome.commit, { renames: true }).catch(() => [])).filter((c) => c.old && !c.new && !ownMoved.has(c.path)).map((c) => c.path) : [];
    const aside = deleting.length ? await this.port.keepAside(deleting) : null;
    // Files git ignores here, at a name what comes adds (0832): put away as what another device deletes is, never
    // written over (git's checkout writes over them, and fastForward now refuses to). Put away whether or not the
    // files are updated: taken out of the folder, they are kept so.
    const ignored = head ? await this.ignoredInTheWay(head, outcome.commit) : [];
    const ignoredAside = ignored.length ? await this.port.keepAside(ignored, { why: 'ignored here, in the way of a file of that name' }) : null;
    for (const p of ignoredAside?.paths ?? []) await rm(this.host.resolvePath(p), { force: true });
    const putIgnoredAway = () => ignoredAside?.done({ by: [], files: 0, from: head ?? '' }).catch((e) => this.host.log(`could not put away files ignored here: ${(e as Error).message}`));
    const r = await this.host.git.fastForward(outcome.commit);
    return { kept, aside, ignoredAside, putIgnoredAway, r };
  }

  /** Files here that git ignores at names `next` adds to `head` (each a plain file: what git's checkout would write over). */
  /** Whether a room's file is as the room last took it in (its change, if any, in the room). */
  private async fileTakenIn(rec: RoomRecord): Promise<boolean> {
    const abs = this.host.resolvePath(rec.path);
    // A draft with no file yet (0097) has nothing to take in: as the room took it, the empty text (0865).
    if (!(await exists(abs))) return !!rec.draft && rec.lastHash === blobId('');
    const now = await readText(abs, rec.path).catch(() => null);
    return now !== null && blobId(now) === rec.lastHash;
  }

  private async ignoredInTheWay(head: string, next: string): Promise<string[]> {
    const adding = (await this.host.git.changes(head, next).catch(() => [])).filter((c) => c.new && !c.old).map((c) => c.path);
    const there: string[] = [];
    for (const p of adding) {
      // Not there only where there is no such file (0832): one that could not be looked at stops the change.
      const st = await lstat(this.host.resolvePath(p, { link: 'self' })).catch((e) => absent(e, null));
      if (st?.isFile()) there.push(p);
    }
    return this.host.git.ignoredOf(there);
  }

  /**
   * A copy's own history carried onto the workspace's (0846, apart.ts): the checked-out branch, a history none of whose
   * commits `theirs` shares, moved to a commit that has both for parents, the workspace's files and the copy's beside
   * them, signed as this device's work. Taken as a first copy is, unjudged: the workspace's history is what the link
   * this device joined by vouches for, and the rest this device's own. Says what of the copy's it holds where.
   */
  async carryOnto(turn: Turn, theirs: string): Promise<{ outcome: MergeOutcome; carried: string[]; beside: string[] }> {
    const own = needed(await this.host.git.head(), 'HEAD');
    const { tree, carried, beside } = await carriedTree(this.host.git, own, theirs);
    const message = withTrailers(
      `Carry the work written here before the workspace's history came onto it\n\nThis copy began with none of the workspace's history, and what was written in it began a history of its own: carried onto the workspace's, its files beside the workspace's (0846).${beside.length ? `\n\nKept beside the workspace's files of the same name: ${beside.join(', ')}.` : ''}`,
      [],
      await this.port.trailersHere(),
    );
    const commit = await this.host.git.writeCommit({ tree, parents: [theirs, own], message, sign: (raw) => this.port.signRaw(raw) });
    const outcome = await this.integrate(turn, commit, { commit, kind: 'fast-forward', conflicts: [], copies: [] });
    return { outcome, carried, beside };
  }

  /**
   * Bring a commit into a branch, as every device merges: the checked-out one
   * through the working tree (integrate), others by their ref alone, made here
   * if this repository lacks them.
   */
  async bringBranch(turn: Turn, branch: string, ref: string): Promise<MergeOutcome> {
    if (branch === (await this.host.branchName())) return this.host.integrate(turn, ref);
    const oid = needed(await this.host.git.commitAt(ref), ref);
    return bringByRef(this.host.git, branch, oid, (mine, theirs) => this.host.merge(mine, theirs), () => this.host.refsChanged());
  }

  /**
   * Bring a personal backup's branches in, as fetched (backups.ts, `bringIn`): what
   * the merge into the open branch kept, to say. A backup is its person's (0115):
   * what it holds is judged as work from one of their devices, this one.
   */
  async bringInFrom(name: string): Promise<string> {
    const prefix = `refs/remotes/${name}/`;
    const refs = (await this.host.git.refs(prefix)).map((r) => r.name).filter((r) => r !== `${prefix}HEAD`);
    return this.host.serial(async (turn) => {
      const current = await this.host.branchName();
      let said = '';
      for (const ref of refs) {
        const branch = ref.slice(prefix.length);
        const outcome = this.host.peers ? await this.host.peers.asOwnDevice(() => this.host.bringBranch(turn, branch, ref)) : await this.host.bringBranch(turn, branch, ref);
        if (branch === current) said = `/${branch}${describeOutcome(outcome)}`;
      }
      // Its spaces (0757: a backup holds those its person reads, plain): each this device's person reads, brought in as
      // a device's of theirs is, judged as one of their own devices' work. One that fails holds up none of the others.
      const node = this.host.peers?.node;
      if (node) {
        const at = BACKUP_SPACES(name);
        for (const { name: ref } of await this.host.git.refs(at)) {
          const m = /^([0-9a-f]{32})\/heads\/(.+)$/.exec(ref.slice(at.length));
          if (!m || node.spaceAccess(node.myKey, m[1]!) !== 'read') continue;
          try {
            await this.host.peers!.asOwnDevice(() => this.host.bringSpace(turn, m[1]!, m[2]!, ref));
          } catch (e) {
            this.host.log(`backup ${name}: a space's ${m[2]} not brought in: ${(e as Error).message}`);
          }
        }
      }
      return said;
    });
  }

  /**
   * Sync: commit, then bring in the work of connected devices, and sync with the
   * online copies. Says how many commits came in (`brought`, merges left out)
   * and how many conflicts their merges kept, for the app to say in words.
   */
  async syncNow(): Promise<{ ok: boolean; message: string; head?: string | null; brought?: number; conflicts?: number }> {
    await this.host.serial((turn) => this.host.commitAll(turn));
    const before = await this.host.git.head();
    const said: string[] = [];
    let ok = true;
    if (this.host.peers) said.push(await this.host.peers.syncAll());
    const backups = this.host.backups;
    if (backups && (await backups.names()).length) {
      const r = await backups.syncAll();
      ok &&= r.ok;
      said.push(...r.messages);
    }
    if (!said.length) return { ok: false, message: 'There is no personal backup, and no other device to sync with.' };
    const head = await this.host.git.head();
    let brought = 0;
    if (head && head !== before) {
      brought = await this.host.git.count({ from: [head], not: before ? [before] : [], merges: 'none' });
    }
    const conflicts = said.reduce((n, m) => n + [...m.matchAll(/(\d+) conflicts? kept/g)].reduce((k, x) => k + Number(x[1]), 0), 0);
    return { ok, message: said.join('. '), head, brought, conflicts };
  }

  /**
   * Companions whose documents a merge renamed (0082), made where the feature
   * was not there to move them (another app, an older host): moved to their
   * documents' new names, as a commit of this device's: those this person may
   * move, others' own files being theirs to (1139), whose devices do. A companion whose
   * document was deleted is left, and shows in the file list on its own.
   */
  private async followRenamedDocuments(turn: Turn, changed: string[]): Promise<void> {
    const moves: [string, string][] = [];
    for (const p of changed) {
      if (this.host.features.documentOf(p) || (await exists(this.host.resolvePath(p, { link: 'self' })))) continue;
      // And the document's own files (0109) added meanwhile at its old name, which its references then follow.
      const left = [...(await this.host.features.filesOf(p)), ...(await this.host.filesOfDocument(p))];
      if (!left.length) continue;
      const to = await this.takenByCommit(p);
      if (!to) continue;
      for (const c of left) {
        const next = `${to}${c.slice(p.length)}`;
        if (await exists(this.host.resolvePath(next))) continue;
        // Its document moved in a commit of its own, so not a move with it (gate.ts, ownMoves): judged as put there by this person.
        if (this.host.peers && !(await this.host.peers.mayChangeHere(next))) continue;
        moves.push([c, next]);
      }
    }
    if (!moves.length) return;
    for (const [from, to] of moves) {
      await mkdir(dirname(this.host.resolvePath(to)), { recursive: true });
      await renameOver(this.host.resolvePath(from), this.host.resolvePath(to));
    }
    await this.host.carrySpaces(turn, moves);
    // The folders they left, where now empty (git keeps no folders: nothing to commit).
    for (const dir of new Set(moves.map(([from]) => dirname(this.host.resolvePath(from))))) await rmdir(dir).catch(() => undefined);
    const { changed: rewritten } = await this.host.rewriteReferences(turn, moves);
    await this.host.commitPaths(turn, [...moves.flat(), ...rewritten], moves.length === 1 ? `Move ${moves[0]![0]} with its document` : `Move ${moves.length} files with their documents`, [], [], { moved: moves });
  }
}
