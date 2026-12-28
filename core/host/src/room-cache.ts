// The room cache (in git's folder: kuraa/work/rooms): what the host keeps of its rooms for when it next starts. Edits not yet
// written to a file (Unsaved, and as they come: the rooms' journals, 0809), and notes that a room's file was written
// and not yet committed (markWritten, 0136).
import { hashing } from './base/crypto.js';
import { readdir, readFile, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { DocumentType } from '@kuraa-writer/kernel';
import { readIfThere, setAsideUnreadable, writeAtomic } from './base/files.js';
import { blobId } from './git.js';
import type { RoomRecord } from './room-records.js';
import { recordsOf, RoomJournal, type JournalHead } from './room-journal.js';
import { combineStates } from '@kuraa-writer/session/server';
import { decodeDoc } from '@kuraa-writer/session-prosemirror/server';

/** What ends the name of a note, in the room cache, that a room's file was written and is not yet committed (Host.markWritten). */
const WRITTEN_MARK = '.written';

/**
 * Edits not yet written to a file when the host stopped (saving paused, or
 * failing): their text, kept in the rooms folder beside git's, and the file's
 * as last seen. Never a room's state: a session is not used again once it ends (0077).
 */
export interface Unsaved {
  key: string;
  path: string;
  branch: string;
  typeId: string;
  typeVersion: number;
  lastHash: string;
  /** The file's text as last seen. */
  text: string;
  /** The edits' text. */
  pending: string;
  baseCommit: string | null;
  /** What features kept beside it, as their companions' text then (0082). */
  companions?: Record<string, string | null>;
  /** A new document's, with no file yet (0097): kept as the file it was to become, where it is not opened again (0823). */
  draft?: boolean;
  /** The space whose readers the room was opened for (null: the workspace's own; missing: not said, by an older host). */
  space?: string | null;
}

/** An entry of the room cache: whose edits are kept, as its journal or its kept edits say (0823). */
export interface KeptEntry {
  key: string;
  path: string;
  branch: string;
  typeId: string;
  draft: boolean;
  /** The space whose readers its room was opened for (null: the workspace's own; undefined: not said, by an older host). */
  space?: string | null;
}

/** A space as kept in the room cache: a string, or null for the workspace's own; undefined where it is not said. */
const spaceKept = (v: unknown): string | null | undefined => (typeof v === 'string' && v ? v : v === null ? null : undefined);

/** A space kept, as a field: none where it is not said. */
const withSpace = (space: string | null | undefined): { space?: string | null } => (space === undefined ? {} : { space });

/** Whether a string is a blob id, as blobId makes. */
const isBlobId = (s: unknown): s is string => typeof s === 'string' && /^[0-9a-f]{40}$/.test(s);

/** The room cache of a host: its folder known once the host has started (`dir`). */
export class RoomCache {
  /** Each room's edits as they come, until its file holds them (0809). */
  readonly journal: RoomJournal;

  constructor(private readonly dir: () => string, private readonly log: (m: string) => void = () => undefined) {
    this.journal = new RoomJournal(dir, log);
  }

  /** Files whose edits were kept (saveUnsaved), or may have been by a host before: removed once written. */
  private readonly unsaved = new Set<string>();

  /** Where a file's edits not yet written are kept while the host is stopped (Unsaved). */
  private unsavedFile(key: string): string {
    return join(this.dir(), hashing('sha1').update(key).digest('hex') + '.json');
  }

  /** Where it is noted that a room's file was written and is not yet committed (markWritten). */
  private writtenFile(key: string): string {
    return join(this.dir(), hashing('sha1').update(key).digest('hex') + WRITTEN_MARK);
  }

  /**
   * Note, before a room's file is written, that it is to be committed (0136): a host that stops before the
   * commit (killed, or the commit failing as it stops) left the file changed and nobody's to commit, until
   * someone opened it again. The next to start commits it (commitWrittenBefore). Taken away by the commit.
   */
  async markWritten(rec: Pick<RoomRecord, 'key' | 'path' | 'branch' | 'marked' | 'noteMarked'>): Promise<void> {
    if (rec.marked) return;
    rec.noteMarked(true);
    // Not worth failing a save for: without it the file waits, as before, for whoever opens it or for work that changes it.
    // Whole or not at all: one cut short is read as none, and the file left uncommitted (0613 L7).
    await writeAtomic(this.writtenFile(rec.key), JSON.stringify({ path: rec.path, branch: rec.branch })).catch(() => undefined);
  }

  async unmarkWritten(rec: Pick<RoomRecord, 'key' | 'marked' | 'noteMarked'>): Promise<void> {
    if (!rec.marked) return;
    rec.noteMarked(false);
    await rm(this.writtenFile(rec.key), { force: true }).catch(() => undefined);
  }

  /** Edits to a file kept from when the host last stopped, for this type version; null if none. */
  async readUnsaved(key: string, type: DocumentType): Promise<Unsaved | null> {
    // What the room's journal kept as its edits came (0809): everything taken in, where the host stopped before its
    // file held it. Over what was kept as it stopped (which it holds too), but for what features kept beside.
    const journaled = await this.fromJournal(key, type);
    // None only where there is no file: one that cannot be read now is thrown (the room is not opened this time), never
    // taken for none and left to be kept again over it later (0832); one that is not JSON set aside, and said.
    const text = await readIfThere(this.unsavedFile(key));
    if (text === null) return journaled;
    let raw: Record<string, unknown>;
    try {
      raw = JSON.parse(text) as Record<string, unknown>;
      if (!raw || typeof raw !== 'object') throw new Error('not an object');
    } catch (e) {
      const aside = await setAsideUnreadable(this.unsavedFile(key));
      this.log(`the edits kept for a room (${key}) could not be read (${(e as Error).message}): set aside as ${aside}`);
      return journaled;
    }
    const companions = raw.companions && typeof raw.companions === 'object' && !Array.isArray(raw.companions)
      ? Object.fromEntries(Object.entries(raw.companions as Record<string, unknown>).filter(([k, v]) => typeof k === 'string' && (v === null || typeof v === 'string'))) as Record<string, string | null>
      : undefined;
    if (journaled) {
      this.unsaved.add(key);
      return { ...journaled, ...(companions ? { companions } : {}) };
    }
    // Removed once written; one of nothing to write (or for another type version), now.
    this.unsaved.add(key);
    const none = async () => {
      await this.removeUnsaved(key);
      return null;
    };
    // By the type alone, not its version (0809): what is kept is text, read again by the type as it is now; matched by
    // version too, an update of Kuraa took every edit kept across it away.
    if (raw.typeId !== type.id || typeof raw.text !== 'string') return none();
    const pending: string | null = typeof raw.pending === 'string' ? raw.pending : null;
    if (pending === null || (pending === raw.text && !companions)) return none();
    const lastHash = isBlobId(raw.lastHash) ? raw.lastHash : blobId(raw.text);
    return { key, path: String(raw.path), branch: String(raw.branch), typeId: type.id, typeVersion: type.version, lastHash, text: raw.text, pending, baseCommit: typeof raw.baseCommit === 'string' ? raw.baseCommit : null, ...(companions ? { companions } : {}), ...(raw.draft === true ? { draft: true } : {}), ...withSpace(spaceKept(raw.space)) };
  }

  /**
   * The room's file holds its edits (written, or the room let go of): nothing kept for it, nor its journal; begun
   * again where edits came while it was written (`again`, 0809).
   */
  async removeUnsaved(key: string, again?: { head: JournalHead; state: () => Uint8Array | null }): Promise<void> {
    await this.journal.settled(key, again);
    if (!this.unsaved.has(key)) return;
    this.unsaved.delete(key);
    await rm(this.unsavedFile(key), { force: true });
  }

  /**
   * A room's journal read as edits kept (Unsaved): its state and updates combined, read by the type, written as its
   * text. Null where it has none, or nothing that differs from the text it began on. One the type cannot read is set
   * aside, never removed, and said.
   */
  private async fromJournal(key: string, type: DocumentType): Promise<Unsaved | null> {
    const read = await this.journal.read(key);
    if (!read || read.head.typeId !== type.id) return null;
    const { head, updates } = read;
    let pending: string;
    try {
      pending = type.serialize(decodeDoc(combineStates(...updates), type.schema), type.parse(head.text));
    } catch (e) {
      const aside = `${this.journal.file(key)}.unread-${Date.now()}`;
      await rename(this.journal.file(key), aside).catch(() => undefined);
      this.log(`the edits kept as they came to ${head.path} could not be read (${(e as Error).message}): set aside as ${aside}`);
      return null;
    }
    if (pending === head.text) return null;
    this.unsaved.add(key);
    return { key, path: head.path, branch: head.branch, typeId: type.id, typeVersion: type.version, lastHash: head.lastHash, text: head.text, pending, baseCommit: head.baseCommit, ...(head.draft ? { draft: true } : {}), ...withSpace(spaceKept(head.space)) };
  }

  /** Keep a room's edits not yet written (Host.saveUnsaved), for the next time the host starts. */
  async writeUnsaved(entry: Unsaved): Promise<void> {
    await writeAtomic(this.unsavedFile(entry.key), JSON.stringify(entry));
    this.unsaved.add(entry.key);
  }

  /** Edits kept for a file taken away, whether this host kept them or a host before it may have (Host.dropRoom). */
  async discardUnsaved(key: string): Promise<void> {
    this.unsaved.add(key);
    await this.removeUnsaved(key);
  }

  /**
   * Every room whose edits are kept, by a host before this one: from its journal's head, or its kept edits (0823), each
   * once. Those that cannot be read are passed over (readUnsaved sets a journal aside).
   */
  async keptEntries(): Promise<KeptEntry[]> {
    const out = new Map<string, KeptEntry>();
    const take = (v: Record<string, unknown>) => {
      if (typeof v.key !== 'string' || typeof v.path !== 'string' || typeof v.branch !== 'string' || typeof v.typeId !== 'string' || out.has(v.key)) return;
      out.set(v.key, { key: v.key, path: v.path, branch: v.branch, typeId: v.typeId, draft: v.draft === true, ...withSpace(spaceKept(v.space)) });
    };
    for (const f of await this.journal.files()) {
      // eslint-disable-next-line kuraa/read-not-absent -- entries passed over, not discarded
      const [head] = recordsOf(await readFile(f).catch(() => Buffer.alloc(0)));
      if (!head) continue;
      try {
        take(JSON.parse(Buffer.from(head).toString('utf8')) as Record<string, unknown>);
      } catch { /* not read: passed over */ }
    }
    // eslint-disable-next-line kuraa/read-not-absent -- entries passed over, not discarded
    for (const f of await readdir(this.dir()).catch(() => [] as string[])) {
      if (!/^[0-9a-f]{40}\.json$/.test(f)) continue;
      try {
        take(JSON.parse(await readFile(join(this.dir(), f), 'utf8')) as Record<string, unknown>);
        // eslint-disable-next-line kuraa/read-not-absent -- entries passed over, not discarded
      } catch { /* not read: passed over */ }
    }
    return [...out.values()];
  }

  /** The notes of files written from rooms and not committed (markWritten), by a host before this one: where each is. */
  async writtenMarks(): Promise<string[]> {
    // eslint-disable-next-line kuraa/read-not-absent -- committed at the next start
    return (await readdir(this.dir()).catch(() => [] as string[])).filter((f) => f.endsWith(WRITTEN_MARK)).map((f) => join(this.dir(), f));
  }
}
