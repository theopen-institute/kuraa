// Rooms closed for good, their file gone (0037, 0066, 0077, 0136): renamed or deleted by the app (its people told where
// it went), its branch deleted or its folder gone outside the app, or read by others now than it was opened for; what
// a room held is never lost, but kept where it went, beside where it was, or in its space.
import { basename, dirname } from 'node:path';
import { isUtf8 } from 'node:buffer';
import { lstat, mkdir, rm } from 'node:fs/promises';
import { mergeLines, type DocumentType, type MergeSide, type ParsedDocument } from '@kuraa-writer/kernel';
import type { FeatureView, PresenceUser, Relay, RoomMessage } from '@kuraa-writer/session/server';
import { isFolder, present, readNoFollow, writeAtomic } from './base/files.js';
import { blobId } from './git.js';
import type { HostPorts } from './host-ports.js';
import { AUTOSAVE_TRAILER, describeEdit, oneLine } from './messages.js';
import { clearTimers, leads, recordKey, roomKey, type RoomRecord, type RoomTable } from './room-records.js';
import type { Turn } from './base/serial.js';
import type { KeptEntry, Unsaved } from './room-cache.js';

/** How often a room whose file is being renamed or deleted is written and committed while more is typed, before its people are moved on (Host.dropRoom). */
const CLOSING_TRIES = 3;

/** What closing rooms is given of the host's own: its rooms and relay, the room cache, and its spaces' and commits' help. */
export interface RoomClosingPort {
  rooms(): RoomTable;
  relay(): Relay;
  current(rec: RoomRecord): ReturnType<RoomRecord['type']['parse']>['doc'];
  broadcast(rec: RoomRecord, message: RoomMessage): void;
  unmarkWritten(rec: RoomRecord): Promise<void>;
  removeUnsaved(key: string): Promise<void>;
  discardUnsaved(key: string): Promise<void>;
  writeUnsaved(entry: Unsaved): Promise<void>;
  /** Every room whose edits a host before this one kept (0823), and those edits, read by the file's type. */
  keptEntries(): Promise<KeptEntry[]>;
  readUnsaved(key: string, type: DocumentType): Promise<Unsaved | null>;
  setAsideInSpace(turn: Turn, path: string, space: string, bytes: Buffer, by: string): Promise<string>;
  addedBy(rev: string, path: string): Promise<string | null>;
  takenByCommit(path: string, space: string | null): Promise<string | null | undefined>;
  featureView(rec: RoomRecord): FeatureView | null;
  parsedOf(rec: RoomRecord, doc: ParsedDocument['doc']): ParsedDocument;
  /** This person's own files beside a room another device leads, written and committed (saving.ts). */
  writeOwn(turn: Turn, rec: RoomRecord): Promise<void>;
  /** A room another device leads led here, where what it reads is not held there (room-sessions.ts, 1125). */
  leadUnheld(rec: RoomRecord): Promise<boolean>;
}

/** How many rooms closed for good are remembered. */
const WENT_KEPT = 200;

/** Rooms closed for good. */
export class RoomClosing {
  constructor(private readonly host: Pick<HostPorts, 'resolvePath' | 'log' | 'git' | 'spaces' | 'peers' | 'peerRooms' | 'flushNow' | 'commitNow' | 'filesChanged' | 'features' | 'commitIntoSpace' | 'commitPaths' | 'serial' | 'textAt' | 'branchName' | 'dropRoom' | 'typeFor' | 'refFor'>, private readonly port: RoomClosingPort) {}

  /** Where the files of rooms closed for good went, by the room's key: for a page on its way to one as it closed (1125). */
  private readonly went = new Map<string, string | null>();

  /** Where a file no longer there went (null: deleted), however many renames on; undefined where no room of it was closed here. */
  whereWent(branch: string, path: string): string | null | undefined {
    let to = this.went.get(recordKey(branch, path));
    for (let i = 0; to && i < WENT_KEPT; i++) {
      const next = this.went.get(recordKey(branch, to));
      if (next === undefined || present(this.host.resolvePath(to, { link: 'self' }))) break;
      to = next;
    }
    return to;
  }

  /**
   * Close a file's room and forget its cache (before a rename or delete): saved
   * first, and whoever has it open is told where it went (`to`, null if deleted).
   */
  async dropRoom(turn: Turn, path: string, to: string | null = null): Promise<void> {
    const branch = (await this.host.branchName()) ?? 'HEAD';
    // By any spelling the disk takes for its file (1000 R4); what is kept of it, by the room's own.
    const rec = this.port.rooms().at(branch, path);
    const key = rec?.key ?? recordKey(branch, path);
    if (rec) {
      // Led by another device: what was typed here and that one does not hold is written here (1125); and this person's
      // own beside it, which only their device writes (0082).
      if (!(await this.port.leadUnheld(rec)) && !leads(rec)) await this.port.writeOwn(turn, rec);
      // Written and committed until the file holds all the room does (0136): a commit is several git commands
      // long, and what was typed during the one before the room closed was in neither the file nor any room after.
      // Someone who goes on typing is moved on first (told, and let go of), so that it ends; what the host has of
      // theirs is then written, and what it has not their page carries to the file's new room.
      let told = false;
      for (let tries = 1; ; tries++) {
        await this.host.flushNow(turn, rec);
        await this.host.commitNow(turn, rec);
        // Nothing is waited for between this look and the room's closing.
        if (told || !this.holdsUnwritten(rec)) break;
        if (tries >= CLOSING_TRIES) {
          this.tellGone(rec, to);
          told = true;
          rec.edited();
        }
      }
      this.closeGone(rec, to, told);
    } else if (!(await this.keepUnopened(turn, key, path, to))) return;
    await this.port.discardUnsaved(key);
  }

  /**
   * Edits kept for a file whose room is not open (a host before this one stopped with them, 0823), the file renamed or
   * deleted now: renamed, kept for it under its new name (keptAlong); else written beside where it was, as folderGone
   * keeps a room's, never let go of with the file (0832). Whether they may be let go of now: not where this device no longer reads them as kept (left in the
   * room cache, as keepOrphaned leaves them).
   */
  private async keepUnopened(turn: Turn, key: string, path: string, to: string | null): Promise<boolean> {
    const entry = (await this.port.keptEntries()).find((e) => e.key === key);
    if (!entry) return true;
    const type = this.host.typeFor(path);
    if (!type || type.id !== entry.typeId) {
      this.host.log(`edits kept for ${path} are of a kind of document this device no longer reads as it did (${entry.typeId}): left in the room cache`);
      return false;
    }
    const kept = await this.port.readUnsaved(key, type);
    if (!kept) return true;
    if (to && (await this.keptAlong(kept, to))) return true;
    const aside = await this.keepBeside(turn, this.host.spaces?.spaceOf(path) ?? null, kept.pending, to ?? path, 'unsaved');
    this.host.log(`edits kept for ${path}, ${to ? `renamed to ${to}` : 'deleted'} before its room was opened again: written as ${aside}`);
    return true;
  }

  /**
   * Edits kept for a file renamed to `to` before its room was opened again, kept for it there: taken up as it is next
   * opened, merged with what it says by then, as they would be had it kept its name. Never a second document of it.
   * False where that is not for them: a file of another kind, or with edits of its own kept.
   */
  private async keptAlong(kept: Unsaved, to: string): Promise<boolean> {
    const key = recordKey(kept.branch, to);
    if (this.host.typeFor(to)?.id !== kept.typeId || this.port.rooms().get(key) || (await this.port.keptEntries()).some((e) => e.key === key)) return false;
    // This person's own files beside it (0082), named for the document, go by its new name too.
    const companions = kept.companions && Object.fromEntries(Object.entries(kept.companions).map(([c, text]) => [c.startsWith(kept.path) ? `${to}${c.slice(kept.path.length)}` : c, text]));
    await this.port.writeUnsaved({ ...kept, key, path: to, ...(companions ? { companions } : {}) });
    this.host.log(`edits kept for ${kept.path}, renamed to ${to} before its room was opened again: kept for it there`);
    return true;
  }

  /** Close the rooms of every open file under a folder (before the folder moves to `to`, or is deleted). */
  async dropRoomsUnder(turn: Turn, folder: string, to: string | null = null): Promise<void> {
    // Its rooms by any spelling the disk takes for the folder (1000 R4): what is below it counted by names, not letters.
    const depth = folder.replace(/\/+$/, '').split('/').length;
    const paths = [...new Set(this.port.rooms().under(folder).map((r) => r.path))];
    for (const p of paths) await this.host.dropRoom(turn, p, to === null ? null : `${to.replace(/\/+$/, '')}/${p.split('/').slice(depth).join('/')}`);
  }

  /**
   * Whether a room this device writes holds something its file does not: edits said to the host (`dirty`),
   * or in the room's document a moment before they are said (the relay says so after it has taken them).
   */
  private holdsUnwritten(rec: RoomRecord): boolean {
    if (!leads(rec)) return false;
    return rec.dirty || rec.type.serialize(this.port.current(rec), rec.previous) !== rec.previous.text;
  }

  /** Tell a room's people its file is gone (renamed to `to`, or deleted), and let go of them: nothing more comes from them. */
  private tellGone(rec: RoomRecord, to: string | null): void {
    this.port.broadcast(rec, { type: 'gone', at: new Date().toISOString(), to });
    this.port.relay().closeRoom(rec.room);
  }

  /**
   * A room whose file is gone (renamed to `to`, or deleted): its people told,
   * its session left, and the room closed, never written again. Its file must
   * not come back from it: a room left open would write the old path again on
   * its next save, and a new file given the old name would join its session.
   */
  closeGone(rec: RoomRecord, to: string | null, told = false): void {
    this.went.delete(rec.key);
    this.went.set(rec.key, to);
    if (this.went.size > WENT_KEPT) this.went.delete(this.went.keys().next().value!);
    if (!told) this.port.broadcast(rec, { type: 'gone', at: new Date().toISOString(), to });
    clearTimers(rec);
    // Its session left here: the other devices are told.
    if (rec.session) this.host.peerRooms?.left(roomKey(rec), rec.baseCommit, this.port.relay().stateVector(rec.room));
    if (!told) this.port.relay().closeRoom(rec.room);
    // Whatever was set going for it before (a save on its people leaving) finds it closed, and writes nothing.
    rec.closedForGood();
    this.port.rooms().forget(rec);
    this.port.relay().release(rec.room);
  }

  /**
   * A room's branch deleted outside the app while the room held what is not on it: that text kept on the branch
   * checked out, beside where the file was (`draft.from-feature.md`), the room closed and its people sent there.
   * Nothing is lost, and nothing waits for a branch that will not come back.
   */
  async branchGone(turn: Turn, rec: RoomRecord, text: string): Promise<void> {
    const aside = await this.keepBeside(turn, rec.openedIn, text, rec.path, `from-${rec.branch.replace(/[^\p{L}\p{N}._-]+/gu, '-')}`);
    // This person's own files written from it (0082) are the branch checked out's again: put back as it has them.
    for (const c of rec.companions) {
      if (await this.host.git.has(`HEAD:${c}`)) await this.host.git.checkoutFiles('HEAD', [c]);
      else await this.host.features.removeOwn(c);
    }
    rec.companions.clear();
    // Nothing of it left to keep for the next start (a room let go of keeps what it holds dirty: drop).
    rec.nothingToKeep();
    await this.port.unmarkWritten(rec);
    await this.port.removeUnsaved(rec.key);
    this.host.log(`the branch ${rec.branch} is gone: what ${rec.path}'s room held on it is kept as ${aside}, and the room is closed`);
    this.closeGone(rec, aside);
  }

  /**
   * A room's file gone with its folder (renamed or deleted in another program, or by a commit), which the watcher may
   * not have said of the file, or deleted alone (outside.ts, fileGone): as a file renamed or deleted (closeGone), never a save failing again and again, nor its
   * folder made again. Where it went, where that is known (a commit's rename, or the file as last written under its name
   * in a folder no commit has: movedOutside), its people go, and what the room held is written there, merged with what
   * the file says there since (writeThere); else what it held is kept in the nearest folder of it still there
   * (keepBeside). What is typed meanwhile is kept with it.
   */
  async folderGone(turn: Turn, rec: RoomRecord): Promise<void> {
    const now = () => rec.type.serialize(this.port.current(rec), rec.previous);
    const taken = await this.port.takenByCommit(rec.path, rec.openedIn);
    let to = taken ?? (await this.movedOutside(rec));
    let text = now();
    const people = [...rec.contributors.values()];
    // The file's text the room's is a change of, at each write; and whether it was written where the file went.
    let was = rec.previous.text;
    let there = false;
    const keeps = rec.dirty || rec.uncommitted || text !== was;
    if (keeps) {
      there = !!to && (await this.writeThere(rec, to, was, text));
      if (!there) to = await this.keepBeside(turn, rec.openedIn, text, to ?? rec.path, 'unsaved');
      was = text;
    }
    const own = taken ? await this.ownThere(turn, rec, taken) : [];
    // Nothing of it left to keep for the next start: it is where it went, or beside.
    await this.port.unmarkWritten(rec);
    await this.port.removeUnsaved(rec.key);
    // Typed while it was kept: kept too, nothing waited for between the last look and the room's closing. Its people
    // are let go of first where they go on typing, so that it ends (as dropRoom does).
    let told = false;
    for (let tries = 1; !told && now() !== text; tries++) {
      if (tries >= CLOSING_TRIES) {
        this.tellGone(rec, to);
        told = true;
      }
      text = now();
      if (to && (there || !keeps) && (await this.writeThere(rec, to, was, text))) there = true;
      else if (!keeps && tries === 1) to = await this.keepBeside(turn, rec.openedIn, text, to ?? rec.path, 'unsaved');
      else {
        const abs = this.host.resolvePath(to!);
        await writeAtomic(abs, text);
        if (rec.openedIn) await this.host.commitIntoSpace(turn, rec.openedIn, [to!], `Keep what was being written in ${basename(rec.path)}`);
      }
      was = text;
    }
    rec.nothingToKeep();
    this.host.log(`${rec.path} is gone (deleted, moved, or with its folder): its room is closed${to ? `, what it held at ${to}` : ''}`);
    this.closeGone(rec, to, told);
    // Where a commit took it: committed there as its people's, once what brought that commit in is done with.
    if (taken && (there || own.length)) this.commitThere(rec, taken, there ? people : [], own);
  }

  /**
   * What a room holds (`text`, a change of `was`) written to where its file went, `to` (1125): over the file as it was,
   * else merged with what it says there (as commits are, 0222: what met is kept, to choose from). False where that is not for this
   * room to write: no text there, or read by others than the room was opened for.
   */
  private async writeThere(rec: RoomRecord, to: string, was: string, text: string): Promise<boolean> {
    if ((this.host.spaces?.spaceOf(to) ?? null) !== (rec.openedIn ?? null)) return false;
    const abs = this.host.resolvePath(to);
    const bytes = await readNoFollow(abs).catch(() => null);
    if (!bytes || !isUtf8(bytes)) return false;
    const now = bytes.toString('utf8');
    if (text === was || text === now) return true;
    let next = text;
    if (now !== was) {
      const [last] = await this.host.git.log({ from: [this.host.refFor(to)], paths: [to], max: 1 });
      const names = [...rec.contributors.values()].map((u) => oneLine(u.name)).filter(Boolean);
      const sides: [MergeSide, MergeSide] = [{ by: names.join(', ') || 'Not yet committed' }, { by: (last && oneLine(last.author.name)) || 'A commit', ...(last ? { commit: last.oid } : {}) }];
      next = (rec.type.merge ? rec.type.merge(was, text, now, sides) : mergeLines(was, text, now, sides)).text;
    }
    await writeAtomic(abs, next);
    this.host.filesChanged([to], { rooms: true });
    return true;
  }

  /** This person's own files beside a room's document (0082), written beside where a commit took it: those written. */
  async ownThere(turn: Turn, rec: RoomRecord, to: string): Promise<string[]> {
    const view = this.port.featureView(rec);
    if (!view) return [];
    const doc = this.port.current(rec);
    return this.host.features.writeRoom(turn, to, rec.type, doc, this.port.parsedOf(rec, doc), view, rec.mine);
  }

  /**
   * A room another device leads, its file renamed to `to` by a commit: closed, this person's own beside it (which only
   * their device writes) written there first; the text is the leading device's to write there.
   */
  async followedTo(turn: Turn, rec: RoomRecord, to: string): Promise<void> {
    const own = await this.ownThere(turn, rec, to);
    this.closeGone(rec, to);
    if (own.length) this.commitThere(rec, to, [], own);
  }

  /** What was written where a room's file went, committed as its people's edit (a host stopped before leaves it to the next). */
  private commitThere(rec: RoomRecord, to: string, people: PresenceUser[], own: string[]): void {
    void this.host.serial(async (turn) => {
      const read = (p: string) => readNoFollow(this.host.resolvePath(p)).then((b) => b.toString('utf8'), () => null);
      const [before, after] = [await this.host.textAt(this.host.refFor(to), to), await read(to)];
      if (after === null) return;
      const beside = this.host.features.describe(await Promise.all(own.map(async (path) => ({ path, before: await this.host.textAt(this.host.refFor(to), path), after: await read(path) }))));
      await this.host.commitPaths(turn, [to, ...own], describeEdit(rec.type, to, before, after, people.map((u) => u.name), beside), people, [AUTOSAVE_TRAILER]);
    }).catch((e: Error) => this.host.log(`could not commit what was written in ${rec.path} at ${to}: ${e.message}`));
  }

  /**
   * Edits a host before this one kept for a file no room opens again (0823): its file renamed or deleted while no host
   * ran, or its branch gone. Written where they can be found, then forgotten:
   * - a draft's (a new document's, 0097) as the file it was to become, where nothing is there;
   * - a file's renamed by a commit, for its room where it is now (keptAlong), where its readers are the same;
   * - any other's beside where the file was (`name.unsaved.md`, as folderGone keeps them), never as the file itself,
   *   which someone took away; those of a branch gone, beside where the file is on the branch checked out;
   * each for the readers its room was opened for: into its space, where that was one, never for more readers (a
   * private file's edits never on the workspace's own branch), or left in the room cache where that cannot be.
   * Those of a file still there, or of a branch still there and not checked out, are left to their room.
   */
  async keepOrphaned(turn: Turn): Promise<void> {
    const branch = (await this.host.branchName()) ?? 'HEAD';
    for (const e of await this.port.keptEntries()) {
      try {
        if (this.port.rooms().get(e.key)) continue;
        const here = e.branch === branch;
        if (!here && (await this.host.git.commitAt(`refs/heads/${e.branch}`))) continue;
        if (here && present(this.host.resolvePath(e.path, { link: 'self' }))) continue;
        const type = this.host.typeFor(e.path);
        if (!type || type.id !== e.typeId) {
          this.host.log(`edits kept for ${e.path} are of a kind of document this device no longer reads as it did (${e.typeId}): left in the room cache`);
          continue;
        }
        const kept = await this.port.readUnsaved(e.key, type);
        if (!kept) {
          await this.port.discardUnsaved(e.key);
          continue;
        }
        // For the readers its room was opened for, as the room cache says (or, kept by an older host, as the spaces say
        // while the file's going is not committed there): never written where plain git commits it for everyone. Where
        // that space cannot be written now, left in the room cache (the catch below) and tried again at the next start.
        const space = e.space || kept.space || this.host.spaces?.spaceOf(e.path) || null;
        const went = here && !e.draft ? await this.port.takenByCommit(e.path, space) : null;
        if (went && (this.host.spaces?.spaceOf(went) ?? null) === space && present(this.host.resolvePath(went, { link: 'self' })) && (await this.keptAlong(kept, went))) {
          await this.port.discardUnsaved(e.key);
          continue;
        }
        let to: string;
        if (here && e.draft) {
          const abs = this.host.resolvePath(e.path);
          await mkdir(dirname(abs), { recursive: true });
          await writeAtomic(abs, kept.pending);
          if (space) await this.intoSpace(turn, space, abs, e.path, `Keep what was being written in ${basename(e.path)}`);
          this.host.filesChanged([e.path], { rooms: true });
          to = e.path;
        } else to = await this.keepBeside(turn, space, kept.pending, e.path, here ? 'unsaved' : `from-${e.branch.replace(/[^\p{L}\p{N}._-]+/gu, '-')}`);
        await this.port.discardUnsaved(e.key);
        this.host.log(`edits kept for ${e.path}${here ? (e.draft ? ', a new document' : ', which is no longer there') : `, on ${e.branch}, a branch no longer there`}, written as ${to}`);
      } catch (err) {
        this.host.log(`could not keep the edits kept for ${e.path} (left in the room cache, for the next start): ${(err as Error).message}`);
      }
    }
  }

  /**
   * Where a room's file went in another program, if that can be told: a file in no commit, as the room last wrote it,
   * of its name; else (renamed in the file browser, 0800) the one such file of another name. Only files of its size are read.
   */
  async movedOutside(rec: RoomRecord): Promise<string | null> {
    const name = basename(rec.path);
    const size = Buffer.byteLength(rec.previous.text);
    const others: string[] = [];
    for (const p of new Set(await this.host.git.files({ others: true }))) {
      if (!p || p === rec.path) continue;
      const abs = this.host.resolvePath(p, { link: 'self' });
      // eslint-disable-next-line kuraa/read-not-absent -- not followed: what it held kept beside
      if ((await lstat(abs).catch(() => null))?.size !== size) continue;
      if (await this.host.git.has(`HEAD:${p}`)) continue;
      try {
        if (blobId(await readNoFollow(abs)) !== rec.lastHash) continue;
      } catch {
        continue; // gone, or not to be read
      }
      if (basename(p) === name) return p;
      others.push(p);
    }
    return others.length === 1 ? others[0]! : null;
  }

  /**
   * Keep text a room holds that cannot go to its file (its branch deleted, its folder gone) as a file of its own,
   * beside where the file was (`notes.<tag>.md`, `notes.<tag>-2.md` where that is taken), in the nearest folder of it
   * still there, on the branch checked out: into the space the room was opened for, where it was one (0066), never
   * for more readers; else left for whoever keeps it to commit, as an outside version kept beside is (0037). Its
   * path.
   */
  private async keepBeside(turn: Turn, openedIn: string | null | undefined, text: string, near: string, tag: string): Promise<string> {
    let folder = dirname(near);
    while (folder !== '.' && !isFolder(this.host.resolvePath(folder, { link: 'self' }))) folder = dirname(folder);
    const name = basename(near);
    const dot = name.lastIndexOf('.');
    const [stem, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
    const named = (n: number) => `${folder === '.' ? '' : `${folder}/`}${stem}.${tag}${n > 1 ? `-${n}` : ''}${ext}`;
    const taken = async (p: string) => present(this.host.resolvePath(p, { link: 'self' })) || !!this.host.spaces?.spaceOf(p) || (await this.host.git.has(`HEAD:${p}`));
    let aside = named(1);
    for (let n = 2; await taken(aside); n++) aside = named(n);
    const abs = this.host.resolvePath(aside);
    await writeAtomic(abs, text);
    if (openedIn) await this.intoSpace(turn, openedIn, abs, aside, `Keep what was being written in ${name} as ${basename(aside)}`);
    this.host.filesChanged([aside], { rooms: true });
    return aside;
  }

  /**
   * A file just written for a space's readers committed into that space. Never left where plain git would commit it
   * for everyone: where it cannot be (no spaces here now, the commit failing), taken away again and thrown, so what it
   * holds stays where it was kept (the room, the room cache) and is tried again.
   */
  private async intoSpace(turn: Turn, space: string, abs: string, path: string, message: string): Promise<void> {
    try {
      if (!this.host.spaces) throw new Error(`the space it was written for (${space}) is not read here now`);
      await this.host.commitIntoSpace(turn, space, [path], message);
    } catch (e) {
      await rm(abs, { force: true });
      throw e;
    }
  }

  /**
   * What a room opened for a space's readers holds, its file now read by others (widened): kept in that space beside
   * the file (setAsideInSpace), never written to the file or committed for others; the room closed, and its people
   * sent there (they carry what they had not sent yet).
   */
  async keepAside(turn: Turn, rec: RoomRecord, space: string): Promise<void> {
    const text = rec.type.serialize(this.port.current(rec), rec.previous);
    const own = await this.port.addedBy('HEAD', rec.path);
    const aside = await this.port.setAsideInSpace(turn, rec.path, space, Buffer.from(text, 'utf8'), own ?? space);
    await this.port.unmarkWritten(rec);
    this.host.log(`${rec.path} is read by others now than when its room was opened: what the room held kept for its readers as ${aside}`);
    this.closeGone(rec, aside);
  }
}
