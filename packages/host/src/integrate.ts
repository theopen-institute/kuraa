// Work brought in (0025, 0066, 0136): merges made as every device makes them, judged by the workspace's write rules;
// a commit brought into the branch checked out through the working tree, or into another by its ref; a backup's
// branches brought in, and Sync; what is in the way committed first, and what follows renamed documents moved.
import { isUtf8 } from 'node:buffer';
import { existsSync, lstatSync } from 'node:fs';
import { mkdir, rm, rmdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { TypeRegistry } from '@kuraa/kernel';
import { COMPANIONS_FILE, FEATURES_FILE } from '@kuraa/feature-kit/host';
import { needed } from './committer.js';
import { readNoFollow, readText, renameOver, TREE_READ_MOST, writeAtomic } from './files.js';
import type { Host } from './host.js';
import { mergeCommits, WaitingForPolicy, type MergeOutcome } from './merging.js';
import { describeEdit } from './messages.js';
import type { GateResult } from './peers/gate.js';
import { TOP_BIBLIOGRAPHY } from './references.js';
import { fileSeen, leads, noteBase, type RoomRecord, type RoomTable } from './room-records.js';
import { FORMAT_FILE } from './workspaceFormat.js';

/** What bringing work in is given of the host's own: the types it merges by, its rooms, and what it does about them. */
export interface IntegratorPort {
  /** Every type the host has, its features' companions' too, on or not: what merges read files by. */
  mergeTypes(): TypeRegistry;
  rooms(): RoomTable;
  checkOutside(rec: RoomRecord): Promise<void>;
  makeWayForOwn(head: string | null, next: string): Promise<void>;
  /** A path the workspace's own branch gave up that a space holds: the space's now (space-moves.ts). */
  showWhatOwnGaveUp(head: string | null, next: string): Promise<void>;
  /** The workspace's bibliography, where it is at the top, moved into .kuraa (0195). */
  moveBibliography(): Promise<void>;
}

/** Work brought in, and merges made. */
export class Integrator {
  constructor(private readonly host: Pick<Host, 'merge' | 'integrate' | 'bringBranch' | 'git' | 'gate' | 'tmpDir' | 'mergeSignature' | 'resolvePath' | 'branchName' | 'flushNow' | 'commitNow' | 'textAt' | 'refFor' | 'typeFor' | 'commitPaths' | 'log' | 'requireWritable' | 'commitAll' | 'commitSoon' | 'checkAll' | 'peers' | 'refsChanged' | 'refreshName' | 'features' | 'seedOpenRooms' | 'checkGit' | 'dir' | 'filesChanged' | 'serial' | 'syncs' | 'filesOfDocument' | 'carrySpaces' | 'rewriteReferences'>, private readonly port: IntegratorPort) {}

  /**
   * Merge commits as every device does (see merging.ts), reading files with
   * this host's document types.
   */
  async merge(x: string, y: string, space: string | null = null): Promise<MergeOutcome> {
    // Who may change what (0066): judged by the workspace's policy, where it has one (peers/gate.ts), in the history it is (a space's: 0082).
    const g = this.host.gate ? await this.judgeBoth(x, y, space) : null;
    if (g?.waitFor.length) throw new WaitingForPolicy(g.waitFor);
    return mergeCommits(this.host.git, x, y, { typeFor: (path, head) => this.port.mergeTypes().resolve(path, head), tmpDir: this.host.tmpDir, keeps: g?.keeps, refused: g?.refused, signature: this.host.mergeSignature });
  }

  /**
   * Judge the new commits on both sides of a merge (gate.ts judges those one
   * side brings the other), whichever side this device is on: every device
   * merging the same two commits keeps out the same changes, and so makes the
   * same merge (0025). A file kept as it was keeps the side whose change was not
   * refused; where both sides' were, it keeps its version where they meet.
   */
  private async judgeBoth(x: string, y: string, space: string | null = null): Promise<GateResult> {
    const [theirs, ours] = await Promise.all([this.host.gate!(x, y, space), this.host.gate!(y, x, space, { ours: true })]);
    const waitFor = [...new Set([...theirs.waitFor, ...ours.waitFor])].sort();
    if (waitFor.length) return { keeps: new Map(), refused: [], waitFor };
    const keeps = new Map([...theirs.keeps, ...ours.keeps]);
    const both = [...theirs.keeps.keys()].filter((p) => ours.keeps.has(p));
    if (both.length) {
      const base = await this.host.git.mergeBase(x, y);
      for (const path of both) keeps.set(path, base ? await this.host.git.objectAt(base, path) : null);
    }
    const refused = [...theirs.refused, ...ours.refused].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : a.commit < b.commit ? -1 : a.commit > b.commit ? 1 : 0));
    return { keeps, refused, waitFor: [] };
  }

  /** The tree of the merge of two commits as this device makes it, plainly (to check another's merge: peers/gate.ts). */
  async remakeMergeTree(a: string, b: string): Promise<string> {
    const outcome = await mergeCommits(this.host.git, a, b, { typeFor: (path, head) => this.port.mergeTypes().resolve(path, head), tmpDir: this.host.tmpDir });
    return needed(await this.host.git.treeAt(outcome.commit), outcome.commit);
  }

  /**
   * Where a commit took a room's file, if one did (it is in no file now, and the
   * commit that took it away is in the history): its new path if renamed, else null.
   * Undefined if no commit did (deleted outside git, say).
   */
  async takenByCommit(path: string): Promise<string | null | undefined> {
    if (await this.host.git.has(`HEAD:${path}`)) return undefined;
    const [deleted] = await this.host.git.log({ from: ['HEAD'], paths: [path], max: 1, deleted: true });
    if (!deleted) return undefined;
    const parent = deleted.parents[0];
    if (!parent) return null;
    const changed = await this.host.git.changes(parent, deleted.oid, { renames: true }).catch(() => []);
    return changed.find((c) => c.from === path)?.path ?? null;
  }

  /**
   * Commit the files of the working tree that are in no commit (changed in another program and never opened
   * here, or written by a host that stopped before committing them; made, and in git not at all) and that
   * the commits `theirs` brings change too (0136). The rest are left as they are: nothing that comes touches
   * them. An edit made outside the app is so never written over (0037): it is committed as it is, and what
   * comes is merged with it. A file with a room open is taken into its room first, as any outside change.
   */
  private async commitInTheWay(head: string, theirs: string): Promise<void> {
    // What comes changes, since the two last met; where they never did, wherever they differ.
    const met = await this.host.git.mergeBase(head, theirs);
    const touched = new Set((await this.host.git.changes(met ?? head, theirs).catch(() => [])).map((c) => c.path));
    if (!touched.size) return;
    const status = await this.host.git.status().catch(() => null);
    if (!status) return;
    const inTheWay: string[] = [];
    for (const { path } of status) {
      if (!path || !touched.has(path)) continue;
      try {
        // A file as it is here: one deleted here is not in git's way, and a link is never read (0037).
        if (lstatSync(this.host.resolvePath(path)).isFile()) inTheWay.push(path);
      } catch { /* gone, or not to be read: left to git */ }
    }
    // Rooms are kept by branch, HEAD for none (where no room is: 0243).
    const branch = (await this.host.branchName()) ?? 'HEAD';
    for (const path of inTheWay) {
      const rec = this.port.rooms().at(branch, path);
      if (rec) {
        // Changed on the disk since its room last looked (the watcher has not said yet): into the room, and committed from it.
        await this.port.checkOutside(rec);
        if (leads(rec)) {
          await this.host.flushNow(rec);
          await this.host.commitNow(rec);
        }
      }
      const abs = this.host.resolvePath(path);
      // Read for what to call the commit, where it is text of a size to read.
      const bytes = existsSync(abs) && lstatSync(abs).size <= TREE_READ_MOST ? await readNoFollow(abs) : null;
      const text = bytes && isUtf8(bytes) ? bytes.toString('utf8') : null;
      const was = await this.host.textAt(this.host.refFor(path), path);
      const message = text !== null ? describeEdit(this.host.typeFor(path), path, was, text, []) : `${was === null ? 'Create' : 'Edit'} ${path.slice(path.lastIndexOf('/') + 1)}`;
      if (await this.host.commitPaths([path], message)) this.host.log(`${path} was changed here and in no commit: committed before the work that changes it too comes in`);
    }
  }

  /**
   * Bring a commit into the current branch: a fast-forward, or a merge made as
   * every device makes it. Open rooms are committed first. Rooms this device
   * leads take the result as an outside change; rooms another device leads
   * (0077) take nothing: their file is git's, as it comes, and the device that
   * leads them brings the change in, once, when it has the commit. Call inside serial().
   */
  async integrate(ref: string): Promise<MergeOutcome> {
    // Not into the middle of someone's rebase or merge: it comes in once that is done.
    await this.host.requireWritable();
    await this.host.commitAll();
    const theirs = needed(await this.host.git.commitAt(ref), ref);
    let head = await this.host.git.head();
    // Files changed or made here that are in no commit, and that what comes changes too: committed first, so they are
    // merged with it as anyone's work is (0136). Git moves no branch over them, and every merge stopped there.
    if (head && head !== theirs) {
      await this.commitInTheWay(head, theirs);
      head = await this.host.git.head();
    }
    const outcome = head ? await this.host.merge(head, theirs) : { commit: theirs, kind: 'fast-forward' as const, conflicts: [], copies: [] };
    if (outcome.commit !== head) {
      // A file the workspace's own branch takes the path of, kept for those who read it where it was (0066).
      await this.port.makeWayForOwn(head, outcome.commit);
      const branch = await this.host.branchName();
      const here = [...this.port.rooms().values()].filter((r) => r.branch === branch);
      const members = here.filter((r) => !leads(r));
      // Rooms with edits not committed (their commit failed): the file put back as committed for the move, and the
      // edits merged with what comes, as an outside change.
      const kept = here.filter((r) => leads(r) && r.uncommitted);
      for (const rec of kept) {
        const before = await this.host.textAt('HEAD', rec.path);
        if (before !== null) await writeAtomic(this.host.resolvePath(rec.path), before);
        else await rm(this.host.resolvePath(rec.path), { force: true });
        const text = before ?? '';
        fileSeen(rec, text);
        rec.dirty = true;
        rec.uncommitted = false;
      }
      const r = await this.host.git.fastForward(outcome.commit);
      if (!r.ok) throw new Error(`Could not update the files to ${outcome.commit.slice(0, 7)}: ${r.said}`);
      // And a path it gave up that a space holds, the space's (a space brought in before the change that moved its file).
      await this.port.showWhatOwnGaveUp(head, outcome.commit);
      for (const rec of members) {
        // Git's change to the file, not an outside edit: seen, and left to the device that leads the room.
        const abs = this.host.resolvePath(rec.path);
        const now = existsSync(abs) ? await readText(abs, rec.path).catch(() => null) : '';
        if (now === null) continue;
        fileSeen(rec, now);
        rec.committedHash = null;
      }
      for (const rec of kept) this.host.commitSoon(rec.room);
      this.host.log(`${outcome.kind === 'merge' ? 'merged' : 'moved to'} ${outcome.commit.slice(0, 7)}${outcome.conflicts.length ? ` (conflicts kept in ${outcome.conflicts.map((c) => c.path).join(', ')})` : ''}`);
      await this.host.checkAll();
      // The rooms this device leads hold the commit now: the others in their sessions build on it.
      for (const rec of here) {
        if (members.includes(rec) || this.port.rooms().get(rec.key) !== rec) continue;
        noteBase(rec, outcome.commit);
        if (rec.session) this.host.peers?.rooms.committed(rec.room);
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
      if (diff?.includes(FORMAT_FILE)) void this.host.checkGit();
      await this.followRenamedDocuments(changed).catch((e) => this.host.log(`could not move what is kept beside renamed documents: ${(e as Error).message}`));
      void this.host.features.emit('merge', { from: head, to: outcome.commit, paths: changed });
      // Again where the bibliography came back to the top (cited on a device of an older version: 0195).
      if (existsSync(join(this.host.dir, TOP_BIBLIOGRAPHY))) void this.port.moveBibliography();
      // The files may have changed: every page reloads the list (and the workspace's name), and redraws a file shown that changed.
      this.host.filesChanged(diff?.length ? diff : null, { rooms: true });
    }
    return outcome;
  }

  /**
   * Bring a commit into a branch, as every device merges: the checked-out one
   * through the working tree (integrate), others by their ref alone, made here
   * if this repository lacks them. Call inside serial().
   */
  async bringBranch(branch: string, ref: string): Promise<MergeOutcome> {
    if (branch === (await this.host.branchName())) return this.host.integrate(ref);
    const oid = needed(await this.host.git.commitAt(ref), ref);
    const mine = await this.host.git.resolve(`refs/heads/${branch}`);
    if (!mine) {
      await this.host.git.setRef(`refs/heads/${branch}`, oid, { expect: null });
      this.host.refsChanged();
      return { commit: oid, kind: 'fast-forward', conflicts: [], copies: [] };
    }
    const outcome = await this.host.merge(mine, oid);
    if (outcome.commit !== mine) {
      await this.host.git.setRef(`refs/heads/${branch}`, outcome.commit, { expect: mine });
      this.host.refsChanged();
    }
    return outcome;
  }

  /**
   * Bring a personal backup's branches in, as fetched (SyncContext.bringIn): what
   * the merge into the open branch kept, to say. A backup is its person's (0115):
   * what it holds is judged as work from one of their devices, this one.
   */
  async bringInFrom(name: string): Promise<string> {
    const prefix = `refs/remotes/${name}/`;
    const refs = (await this.host.git.refs(prefix)).map((r) => r.name).filter((r) => r !== `${prefix}HEAD`);
    return this.host.serial(async () => {
      const current = await this.host.branchName();
      let said = '';
      for (const ref of refs) {
        const branch = ref.slice(prefix.length);
        const outcome = this.host.peers ? await this.host.peers.asOwnDevice(() => this.host.bringBranch(branch, ref)) : await this.host.bringBranch(branch, ref);
        if (branch === current) said = `/${branch}${describeOutcome(outcome)}`;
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
    await this.host.serial(() => this.host.commitAll());
    const before = await this.host.git.head();
    const said: string[] = [];
    let ok = true;
    if (this.host.peers) said.push(await this.host.peers.syncAll());
    for (const { session } of this.host.syncs.values()) {
      if (!(await session.names()).length) continue;
      const r = await session.syncAll();
      ok &&= r.ok;
      said.push(...r.messages);
    }
    if (!said.length) return { ok: false, message: 'There is no online copy, and no other device to sync with.' };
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
   * documents' new names, as a commit of this device's. A companion whose
   * document was deleted is left, and shows in the file list on its own. Call inside serial().
   */
  private async followRenamedDocuments(changed: string[]): Promise<void> {
    const moves: [string, string][] = [];
    for (const p of changed) {
      if (this.host.features.documentOf(p) || existsSync(this.host.resolvePath(p, { link: 'self' }))) continue;
      // Everyone's files go: moved, unchanged, which anyone may (the gate takes a move of someone's own file).
      // And the document's own files (0109) added meanwhile at its old name, which its references then follow.
      const left = [...(await this.host.features.filesOf(p)), ...(await this.host.filesOfDocument(p))];
      if (!left.length) continue;
      const to = await this.takenByCommit(p);
      if (!to) continue;
      for (const c of left) {
        const next = `${to}${c.slice(p.length)}`;
        if (!existsSync(this.host.resolvePath(next))) moves.push([c, next]);
      }
    }
    if (!moves.length) return;
    for (const [from, to] of moves) {
      await mkdir(dirname(this.host.resolvePath(to)), { recursive: true });
      await renameOver(this.host.resolvePath(from), this.host.resolvePath(to));
      await this.host.carrySpaces(from, to, false);
    }
    // The folders they left, where now empty (git keeps no folders: nothing to commit).
    for (const dir of new Set(moves.map(([from]) => dirname(this.host.resolvePath(from))))) await rmdir(dir).catch(() => undefined);
    const { changed: rewritten } = await this.host.rewriteReferences(moves);
    await this.host.commitPaths([...moves.flat(), ...rewritten], moves.length === 1 ? `Move ${moves[0]![0]} with its document` : `Move ${moves.length} files with their documents`);
  }
}

/** What a merge kept, for a message: "; 1 conflict kept in notes.md, …". Empty if it kept none. */
export function describeOutcome(outcome: MergeOutcome): string {
  let kept = '';
  const n = outcome.conflicts.reduce((sum, c) => sum + c.count, 0);
  if (n) kept = `; ${n} conflict${n === 1 ? '' : 's'} kept in ${outcome.conflicts.map((c) => c.path).join(', ')}, to choose between in the document`;
  if (outcome.copies.length) kept += `; the other version of ${outcome.copies.length === 1 ? 'a file' : 'some files'} saved as ${outcome.copies.join(', ')}`;
  return kept;
}
