// Files changed by the app (0096, 0109, 0123, 0177, 0196): a document's title and header fields, a file changed or made as
// this host's person may, and references written again after files moved; open or not, the room taking the change
// where the document is open (takeEdit), never taking back what was typed meanwhile.
import { movedBy, rewriteReferences } from '@kuraa-writer/kernel';
import type { PresenceUser } from '@kuraa-writer/session/server';
import { lstat } from 'node:fs/promises';
import { creditFor } from './committer.js';
import { HttpError, NotAllowed } from './base/errors.js';
import { absent, exists, unportablePath, writeAtomic, writeAtomicOver } from './base/files.js';
import type { HostPorts } from './host-ports.js';
import type { Turn } from './base/serial.js';
import { leads, type RoomRecord } from './room-records.js';

/** What changing files is given of the host's own: its rooms, their documents, and how a room takes a change. */
export interface FileEditsPort {
  roomHere(path: string): Promise<RoomRecord | undefined>;
  roomAt(branch: string, path: string): RoomRecord | undefined;
  current(rec: RoomRecord): ReturnType<RoomRecord['type']['parse']>['doc'];
  applyOutside(turn: Turn, rec: RoomRecord, text: string, quiet?: boolean): Promise<void>;
  applyDoc(rec: RoomRecord, doc: ReturnType<RoomRecord['type']['parse']>['doc'], text: string): void;
}

/** Files changed by the app. */
export class FileEdits {
  constructor(private readonly host: Pick<HostPorts, 'typeFor' | 'resolvePath' | 'readPathText' | 'flushNow' | 'relPath' | 'peers' | 'spaceForNewFile' | 'serial' | 'requireWritable' | 'replaceOwnFiles' | 'changeText' | 'commitPaths' | 'makeFiles' | 'commitIntoSpace' | 'branchName' | 'listFiles' | 'belongsTo' | 'placeNew' | 'workspaceIndex' | 'log'>, private readonly port: FileEditsPort) {}

  /**
   * Check that a document can take this title: it has titles, the title is not
   * empty, and its header can be edited. Throws an HttpError (400) if not. `as`:
   * the path it will have, when a rename makes it another kind of file (a text
   * file becoming a document, given its first title).
   */
  async checkTitle(path: string, title: string, as = path): Promise<void> {
    const type = this.host.typeFor(as);
    const titled = type?.header?.title;
    if (!titled) throw new HttpError(400, `${as} is not a document with a title`);
    try {
      titled.write(await this.host.readPathText(path), title);
    } catch (e) {
      throw new HttpError(400, (e as Error).message, e);
    }
  }

  /**
   * Give a document a new title, on disk and in its open room, if it has one;
   * people editing it see the change, as anyone's edit.
   */
  async setTitle(turn: Turn, path: string, title: string): Promise<void> {
    const type = this.host.typeFor(path);
    const titled = type?.header?.title;
    if (!titled) throw new HttpError(400, `${path} is not a document with a title`);
    await this.editText(turn, path, (text) => {
      try {
        return titled.write(text, title);
      } catch (e) {
        throw new HttpError(400, (e as Error).message, e);
      }
    });
  }

  /**
   * Set fields of a document's header (0096: a corkboard's synopsis, an
   * outline's status), as its type writes them (its `header`, 0123), open or
   * not: written to the file, and where it is open, the room takes it
   * (everyone sees it at once). Not committed here.
   */
  async setHeader(turn: Turn, path: string, fields: Record<string, unknown>): Promise<boolean> {
    const header = this.host.typeFor(path)?.header;
    if (!header) throw new HttpError(400, `${path} is not a document with a header`);
    return this.editText(turn, path, (text) => {
      try {
        return header.write(text, fields);
      } catch (e) {
        throw new HttpError(409, (e as Error).message, e);
      }
    });
  }

  /** The header changes whose commit waits its turn, which others join until it starts (0540). */
  private headerCommit: { paths: Set<string>; keys: Set<string>; by: PresenceUser[]; done: Promise<string | null> } | null = null;

  /**
   * Fields of a document's header set, as setHeader sets them, and committed, credited to `by` (0096); the commit
   * shared (0540) with the header changes asked for while it waited its turn, so that a list's boxes ticked one after
   * another are one commit, not one each, each waiting for the one before. Its commit (null: nothing changed). Not
   * inside serial().
   */
  async setHeaderCommitted(path: string, fields: Record<string, unknown>, by: PresenceUser | null): Promise<string | null> {
    const changed = await this.host.serial(async (turn) => {
      await this.host.requireWritable();
      return this.setHeader(turn, path, fields);
    });
    if (!changed) return null;
    let joined = this.headerCommit;
    if (!joined) {
      const made: NonNullable<FileEdits['headerCommit']> = { paths: new Set(), keys: new Set(), by: [], done: Promise.resolve(null) };
      made.done = this.host.serial((turn) => {
        // Started: those asked for from now on, in the next.
        if (this.headerCommit === made) this.headerCommit = null;
        const paths = [...made.paths];
        const message = `Change ${[...made.keys].join(', ')} of ${paths.length === 1 ? paths[0] : `${paths.length} documents`}`;
        return this.host.commitPaths(turn, paths, message, made.by);
      });
      this.headerCommit = joined = made;
    }
    joined.paths.add(path);
    for (const k of Object.keys(fields)) joined.keys.add(k);
    for (const p of creditFor(by)) if (!joined.by.some((q) => q.name === p.name && q.email === p.email)) joined.by.push(p);
    return joined.done;
  }

  /**
   * Change a file that is there, as setHeader changes a header (0177: the bibliography a citation is put in):
   * where it is open, its room's edits written first and the room told after. `change` gets the text and
   * returns the new text, or the same to change nothing. Not committed here.
   */
  async changeText(turn: Turn, path: string, change: (text: string) => string): Promise<boolean> {
    return this.editText(turn, path, change);
  }

  /**
   * A workspace file changed as this host's person may change it (0196, step 10: WorkspaceContext.edit). Where it is
   * there, through changeText (its room's edits first, the room told); where it is not and `change` makes it, made in
   * the space of who reads its folder (0069). Committed with `message`, credited to `by`. Whether it changed.
   */
  async editFile(path: string, change: (text: string | null) => string | null, o: { message: string; by: PresenceUser | null; files?: { name: string; data: Uint8Array }[] }): Promise<boolean> {
    const rel = this.host.relPath(path);
    const why = unportablePath(rel);
    if (why) throw new HttpError(400, why);
    if (this.host.peers && !(await this.host.peers.access(rel)).canWrite) throw new NotAllowed(`You may not change ${rel}`);
    const abs = this.host.resolvePath(rel);
    const coAuthors = creditFor(o.by);
    if (await exists(abs)) {
      return this.host.serial(async (turn) => {
        await this.host.requireWritable();
        // Its own files first (a linked notebook's drawings), the text after, one commit for both.
        const files = o.files ? await this.host.replaceOwnFiles(turn, rel, o.files) : [];
        const changed = await this.host.changeText(turn, rel, (text) => change(text) ?? text);
        if (changed || files.length) await this.host.commitPaths(turn, [rel, ...files], o.message, coAuthors);
        return changed || files.length > 0;
      });
    }
    const text = change(null);
    if (text === null) return false;
    // Made in a folder fewer read: into their space, never onto the workspace's own branch (0069).
    const space = await this.host.spaceForNewFile(rel);
    await this.host.serial(async (turn) => {
      await this.host.requireWritable();
      if (await exists(abs)) throw new HttpError(409, `${rel} was made meanwhile: try again`);
      await this.host.makeFiles(turn, [{ path: rel, abs, data: text }], () => (space ? this.host.commitIntoSpace(turn, space, [rel], o.message, coAuthors) : this.host.commitPaths(turn, [rel], o.message, coAuthors)));
    });
    // At the top of an arranged folder (0306).
    await this.host.placeNew([rel]);
    return true;
  }

  /**
   * Change a document's file as the app does (a header's fields, its title, a citation's bibliography), open or not:
   * where it is open, its room's edits written first (by the device that writes them), then the file, and the room
   * takes the change after (takeEdit). `change` gets the text and returns the new text, or the same to change
   * nothing. Whether it changed. Not committed here.
   */
  private async editText(turn: Turn, path: string, change: (text: string) => string): Promise<boolean> {
    const rec = await this.port.roomHere(path);
    if (rec) await this.host.flushNow(turn, rec);
    const abs = this.host.resolvePath(path);
    const text = await this.host.readPathText(path);
    const next = change(text);
    if (next === text) return false;
    await writeAtomic(abs, next);
    if (rec) await this.takeEdit(turn, rec, next, change);
    return true;
  }

  /**
   * A change the app made to an open document's file (`next`, made by `change` from the file's text) taken into its
   * room, made to the room's text as it is now. Where that is not the file's (a room another device leads (0077),
   * holding others' edits not yet committed, which this device's file has not; anywhere, edits a moment before they
   * are said to the host), the room told the file's new text would take them back, for everyone. Merged as a change
   * from outside where `change` cannot be made to the room's text.
   */
  private async takeEdit(turn: Turn, rec: RoomRecord, next: string, change: (text: string) => string): Promise<void> {
    const live = rec.type.serialize(this.port.current(rec), rec.previous);
    if (!rec.dirty && live === rec.previous.text) return this.port.applyOutside(turn, rec, next, true);
    let ours: string;
    try {
      ours = change(live);
    } catch {
      return this.port.applyOutside(turn, rec, next, true);
    }
    rec.fileSeen(next);
    if (ours !== live) this.port.applyDoc(rec, rec.type.parse(ours).doc, ours);
    // The room holds more than the file: written from it by the device that leads it.
    rec.edited();
    if (leads(rec)) await this.host.flushNow(turn, rec);
  }

  /**
   * References written again after files moved (0109): in each document that
   * names a file or folder that moved (`moves`, as moved already), and in each
   * document that moved itself, whose relative references are written from its
   * new place. A document open in a room takes the change there too (everyone
   * sees it at once); a document this person may not change (`mayChange`, asked of
   * where it was) is left as it is. Not committed here: the caller commits the documents
   * changed with the move.
   */
  async rewriteReferences(turn: Turn, moves: readonly (readonly [string, string])[], mayChange: (path: string) => Promise<boolean> = async () => true): Promise<{ changed: string[]; left: string[] }> {
    const moved = movedBy(moves);
    // Where a document was before the move, if it moved itself.
    const before = (path: string) => movedBy(moves.map(([from, to]) => [to, from] as const))(path) ?? path;
    const names = moves.map(([from]) => from.slice(from.lastIndexOf('/') + 1));
    const branch = (await this.host.branchName()) ?? 'HEAD';
    const changed: string[] = [];
    const left: string[] = [];
    // What each document refers to, as the workspace's index knows it (0613 2H): one naming nothing that moved is not read.
    const known = await this.host.workspaceIndex.references().catch(() => new Map<string, string[] | null>());
    for (const path of await this.host.listFiles()) {
      const type = this.host.typeFor(path);
      if (!type?.references || this.host.belongsTo(path)) continue;
      const was = before(path);
      const refs = known.get(path);
      if (was === path && refs && !refs.some((r) => moved(r) !== null)) continue;
      const abs = this.host.resolvePath(path, { link: 'self' });
      const st = await lstat(abs).catch((e) => absent(e, null));
      if (!st || st.isSymbolicLink()) continue;
      const rec = this.port.roomAt(branch, path);
      let text: string;
      try {
        if (rec) await this.host.flushNow(turn, rec);
        text = await this.host.readPathText(path);
      } catch {
        continue;
      }
      // Only documents that moved, or whose text names something that did, are read through.
      if (was === path && !names.some((n) => text.includes(n) || text.includes(encodeURI(n)))) continue;
      const next = rewriteReferences(text, type.references(text), was, path, moved);
      if (next === null) continue;
      if (!(await mayChange(was))) {
        left.push(path);
        continue;
      }
      // What it wrote over, where something wrote the file since it was read (as the write rules were asked): kept
      // beside it, as an outside version is, never lost (0809).
      const over = await writeAtomicOver(abs, next);
      if (over && !over.equals(Buffer.from(text, 'utf8'))) {
        const savedAs = `${path}.outside-${new Date().toISOString().replace(/[:.]/g, '-')}`;
        await writeAtomic(this.host.resolvePath(savedAs), over);
        this.host.log(`${path} was written outside the app as its references were changed: what was written there is kept as ${savedAs}`);
      }
      if (rec) await this.takeEdit(turn, rec, next, (t) => rewriteReferences(t, type.references!(t), was, path, moved) ?? t);
      changed.push(path);
    }
    return { changed, left };
  }
}
