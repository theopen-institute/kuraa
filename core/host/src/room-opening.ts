// Rooms opened (0077, 0097, 0158, 0182, 0211): the room for a file on the branch checked out, given at once where it is
// open or kept warm, else read and parsed apart from the host's queue and taken only if nothing changed meanwhile;
// with edits kept from before the host last stopped, and a new document's beginning.
import type { DocumentType } from '@kuraa-writer/kernel';
import type { DraftBy } from '@kuraa-writer/host-kit';
import type { Relay } from '@kuraa-writer/session/server';
import { encodeDoc } from '@kuraa-writer/session-prosemirror/server';
import { FileWent, HttpError } from './base/errors.js';
import { isThereAsync, spelledOnDisk } from './base/files.js';
import { blobId } from './git.js';
import { AWAITING_HISTORY, pausedBecause } from './git-state.js';
import type { Turn } from './base/serial.js';
import type { HostPorts } from './host-ports.js';
import type { RoomCache } from './room-cache.js';
import { newRecord, recordKey, stopTimers, type PreparedRecord, type RoomRecord, type RoomTable } from './room-records.js';

/** What opening rooms is given of the host's own: its relay and rooms, closing an unused room, the room cache, and where rooms are written. */
export interface RoomOpeningPort {
  relay(): Relay;
  rooms(): RoomTable;
  scheduleDrop(rec: RoomRecord): void;
  roomCache(): RoomCache;
  /** Where a file no longer there went, its room closed here as it did (room-closing.ts, 1125). */
  whereWent(branch: string, path: string): string | null | undefined;
  /** The branch rooms are written to (follow-git.ts). */
  onBranch(): string | null;
  applyOutside(turn: Turn, rec: RoomRecord, text: string): Promise<void>;
}

/** Rooms opened. */
export class RoomOpening {
  constructor(private readonly host: Pick<HostPorts, 'relPath' | 'dir' | 'readGitState' | 'branchName' | 'resolvePath' | 'readPathText' | 'serial' | 'typeFor' | 'git' | 'features' | 'spaces' | 'workspace' | 'documentIds'>, private readonly port: RoomOpeningPort) {}

  /** Rooms being opened apart from the queue, by path: two asking at once share one. */
  private readonly opening = new Map<string, Promise<RoomRecord>>();

  /**
   * The current room for a file, creating it if need be. Not behind the host's
   * other work (saving, merging) when it need not be: a room already open is
   * given at once, and a new one is read and parsed apart from the queue, then
   * taken only if nothing changed meanwhile (else it is made in the queue, as
   * ever). Only edits kept from before, whose file changed since, need the
   * queue, to merge that change in.
   */
  async room(path: string, o: { draft?: DraftBy | boolean } = {}): Promise<RoomRecord> {
    // A new document in a copy still waiting for its history (0846): none, as what were typed in it would be kept and
    // written into the workspace once its history came (the trial of 0868: a stray note on a phone that joined).
    if (o.draft && (await this.host.readGitState()).awaiting) throw new HttpError(409, AWAITING_HISTORY);
    const asked = this.host.relPath(path);
    let rec = await this.warmRecord(asked);
    // By the name the disk has for the file (0158): `Notes.md` where the disk takes it for notes.md is notes.md's room. One
    // open already is found by any spelling the disk takes for it (the table's fold, 1000 R4); a new one is the disk's.
    const rel = rec ? asked : spelledOnDisk(this.host.dir, asked);
    if (!rec && rel !== asked) rec = await this.warmRecord(rel);
    if (!rec) {
      let opening = this.opening.get(rel);
      if (!opening) {
        opening = this.openApart(rel, o.draft).finally(() => this.opening.delete(rel));
        this.opening.set(rel, opening);
      }
      rec = await opening;
    }
    // Asked for, and nobody in it yet (they are on their way, or it was asked for ahead): it closes if nobody comes.
    if (!this.port.relay().clients(rec.room)) this.port.scheduleDrop(rec);
    return rec;
  }

  /** The room for a file on the branch checked out, if it is open (or kept warm): nothing to read or write. */
  private async warmRecord(path: string): Promise<RoomRecord | null> {
    const st = await this.host.readGitState();
    if (!st.branch) return null;
    const rec = this.port.rooms().at(st.branch, path);
    if (!rec) return null;
    this.keepRecord(rec);
    return rec;
  }

  /** The room for a file on the branch checked out (none where no branch is: rooms are only on branches), if it has one here. */
  async roomHere(path: string): Promise<RoomRecord | undefined> {
    return this.port.rooms().at((await this.host.branchName()) ?? 'HEAD', path);
  }

  /** A room asked for again: not dropped. */
  keepRecord(rec: RoomRecord): void {
    stopTimers(rec, ['drop']);
    rec.keptOpen();
  }

  private async openApart(path: string, draft: DraftBy | boolean = false): Promise<RoomRecord> {
    const st = await this.host.readGitState();
    const prep = st.branch ? await this.prepareRecord(path, st.branch, draft).catch(() => null) : null;
    if (prep && !prep.needsOutsideCheck) {
      const now = await this.host.readGitState();
      const existing = this.port.rooms().get(prep.key);
      if (existing) return existing;
      // Taken only if the branch and the file are as they were read: else made in the queue, read again.
      const text = prep.draft ? ((await isThereAsync(this.host.resolvePath(path))) ? null : '') : now.branch === prep.branch ? await this.host.readPathText(path).catch(() => null) : null;
      if (text !== null && text === prep.text && !this.port.rooms().has(prep.key)) {
        const rec = this.installRecord(prep);
        this.noteCommitted(rec, prep.text);
        return rec;
      }
    }
    // Errors (no such file, a link, no branch) are said from here, as they always were.
    return this.host.serial((turn) => this.ensureRecord(turn, path, draft));
  }

  async ensureRecord(turn: Turn, path: string, draft: DraftBy | boolean = false): Promise<RoomRecord> {
    const st = await this.host.readGitState();
    // No branch to save to (an earlier version is checked out, or a rebase is under way): nothing new opens.
    if (!st.branch) throw new HttpError(409, pausedBecause(st)!);
    const branch = st.branch;
    const existing = this.port.rooms().at(branch, path);
    if (existing) {
      this.keepRecord(existing);
      return existing;
    }
    const prep = await this.prepareRecord(path, branch, draft);
    // One opened apart from the queue while this read the file (openApart, 1000 A16): that one, never a second over it.
    const opened = this.port.rooms().get(prep.key);
    if (opened) {
      this.keepRecord(opened);
      return opened;
    }
    const rec = this.installRecord(prep);
    if (rec.needsOutsideCheck) await this.port.applyOutside(turn, rec, prep.text);
    else this.noteCommitted(rec, prep.text);
    return rec;
  }

  /**
   * What a new room for a file starts from: the file read and parsed, and edits
   * to it not yet written when the host last stopped, if any (for the same type
   * version). Only reads: safe apart from the queue.
   */
  private async prepareRecord(path: string, branch: string, draft: DraftBy | boolean = false): Promise<PreparedRecord> {
    const key = recordKey(branch, path);
    const type = this.host.typeFor(path);
    if (!type) throw new HttpError(415, `No document type for ${path}`);
    const abs = this.host.resolvePath(path);
    if (!(await isThereAsync(abs))) {
      if (!draft) {
        const to = this.port.whereWent(branch, path);
        throw to === undefined ? new HttpError(404, `No such file: ${path}`) : new FileWent(path, to);
      }
      // A new document with no file yet (0097): empty, its file made when there is first something in it
      // (flushNow writes only what differs from what it started with). Edits kept from before a restart, if any.
      const head = await this.host.git.head();
      const kept = await this.port.roomCache().readUnsaved(key, type);
      const empty = type.parse('');
      // Begun with what features give a new document (0182: its id; 0211: its folder's template), before anything is
      // typed in it: in its first version, and never changed under the cursor while its title is typed. Nothing is
      // written until something is. Its header (and a template's text), then, for a header alone, what an empty
      // document has (an empty paragraph, where the cursor goes from the title).
      // The files that text names are asked for with kept edits too (1142): not copied yet, as the document has no file.
      const asked = await this.host.features.draftText(path, typeof draft === 'object' ? draft : null);
      const given = kept ? null : (asked?.text ?? '');
      const begun = given === null ? null : await this.draftText(path, type, given);
      const begunDoc = begun ? type.parse(begun.text).doc : null;
      const start = begunDoc ? (begun!.body ? begunDoc : begunDoc.copy(begunDoc.content.append(empty.doc.content))) : null;
      return {
        key, path, branch, type, text: '', previous: empty, state: kept ? encodeDoc(type.parse(kept.pending).doc) : start ? encodeDoc(start) : null,
        baseCommit: head, lastHash: blobId(''), dirty: !!kept, needsOutsideCheck: false, keptCompanions: null, draft: true, begun: given, begunFiles: asked?.files,
      };
    }
    const text = await this.host.readPathText(path);
    const head = await this.host.git.head();
    const kept = await this.port.roomCache().readUnsaved(key, type);
    if (kept) {
      return {
        key, path, branch, type, text, previous: type.parse(kept.text), state: encodeDoc(type.parse(kept.pending).doc),
        baseCommit: kept.baseCommit ?? head, lastHash: kept.lastHash, dirty: true,
        // The file changed while the host was away: an outside change against those edits.
        needsOutsideCheck: blobId(text) !== kept.lastHash,
        keptCompanions: kept.companions ?? null,
      };
    }
    return { key, path, branch, type, text, previous: type.parse(text), state: null, baseCommit: head, lastHash: blobId(text), dirty: false, needsOutsideCheck: false, keptCompanions: null };
  }

  /** A prepared room, taken as the file's room. */
  private installRecord(p: PreparedRecord): RoomRecord {
    // (Spaces are read for the branch checked out: a room for another is held to nothing here.)
    const openedIn = p.branch === this.port.onBranch() ? this.host.spaces?.spaceOf(p.path) ?? null : null;
    const rec = newRecord({ key: p.key, path: p.path, branch: p.branch, type: p.type, baseCommit: p.baseCommit, previous: p.previous, lastHash: p.lastHash, state: p.state, dirty: p.dirty, needsOutsideCheck: p.needsOutsideCheck, keptCompanions: p.keptCompanions, draft: p.draft, begun: p.begun, begunFiles: p.begunFiles }, this.host.workspace, openedIn);
    this.port.rooms().add(rec);
    return rec;
  }

  /**
   * Find out, apart from the queue (it only reads), whether the file as opened is
   * the branch's committed version: then closing it, or saving it with nothing
   * changed, needs no git at all (commitNow).
   */
  private noteCommitted(rec: RoomRecord, text: string): void {
    const hash = blobId(text);
    void this.host.git.objectAt(`refs/heads/${rec.branch}`, rec.path).then((oid) => {
      if (oid === hash && rec.lastHash === hash && !rec.uncommitted) rec.knownCommitted();
    }, () => undefined);
  }

  /**
   * What a draft (0097) begins with: the text a feature gives it (`given`; 0211: its folder's template), with a header of the
   * fields a new document is given (0182: its id, the core's, and the features'); or nothing. It is the start of a document being made in Kuraa, whose
   * title goes into that header as it is typed. `body`: whether it has text of its own besides the header.
   */
  private async draftText(path: string, type: DocumentType, given: string): Promise<{ text: string; body: boolean } | null> {
    const body = given.trim() !== '' && this.hasBody(type, given);
    if (!type.header) return given ? { text: given, body } : null;
    const fields = await this.host.documentIds.newDocumentFields(path, given);
    if (!Object.keys(fields).length) return given ? { text: given, body } : null;
    try {
      return { text: type.header.write(given, fields), body };
    } catch {
      return given ? { text: given, body } : null;
    }
  }

  /** Whether a document's text has more than its header: what is left differs from its header alone. */
  private hasBody(type: DocumentType, text: string): boolean {
    if (!type.header) return true;
    try {
      return !type.parse(text).doc.eq(type.parse(type.header.write('', type.header.read(text) ?? {})).doc);
    } catch {
      return true;
    }
  }
}
