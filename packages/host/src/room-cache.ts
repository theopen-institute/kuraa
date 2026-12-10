// The room cache (in git's folder: kuraa/rooms): what the host keeps of its rooms for when it next starts. Edits not yet
// written to a file (Unsaved), and notes that a room's file was written and not yet committed (markWritten, 0136).
import { hashing } from './crypto.js';
import { readdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { DocumentType } from '@kuraa-writer/kernel';
import { decodeDoc } from '@kuraa-writer/session-prosemirror/server';
import { writeAtomic } from './files.js';
import { blobId } from './git.js';
import type { RoomRecord } from './room-records.js';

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
}

/** Whether a string is a blob id, as blobId makes. */
const isBlobId = (s: unknown): s is string => typeof s === 'string' && /^[0-9a-f]{40}$/.test(s);

/** The room cache of a host: its folder known once the host has started (`dir`). */
export class RoomCache {
  constructor(private readonly dir: () => string) {}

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
  async markWritten(rec: Pick<RoomRecord, 'key' | 'path' | 'branch' | 'marked'>): Promise<void> {
    if (rec.marked) return;
    rec.marked = true;
    // Not worth failing a save for: without it the file waits, as before, for whoever opens it or for work that changes it.
    // Whole or not at all: one cut short is read as none, and the file left uncommitted (0613 L7).
    await writeAtomic(this.writtenFile(rec.key), JSON.stringify({ path: rec.path, branch: rec.branch })).catch(() => undefined);
  }

  async unmarkWritten(rec: Pick<RoomRecord, 'key' | 'marked'>): Promise<void> {
    if (!rec.marked) return;
    rec.marked = false;
    await rm(this.writtenFile(rec.key), { force: true }).catch(() => undefined);
  }

  /** Edits to a file kept from when the host last stopped, for this type version; null if none. Also as an older host kept them (a room's state). */
  async readUnsaved(key: string, type: DocumentType): Promise<Unsaved | null> {
    let raw: Record<string, unknown>;
    try {
      raw = JSON.parse(await readFile(this.unsavedFile(key), 'utf8')) as Record<string, unknown>;
    } catch {
      return null;
    }
    // Removed once written; one of nothing to write (or for another type version), now.
    this.unsaved.add(key);
    const none = async () => {
      await this.removeUnsaved(key);
      return null;
    };
    if (raw.typeId !== type.id || raw.typeVersion !== type.version || typeof raw.text !== 'string') return none();
    let pending: string | null = typeof raw.pending === 'string' ? raw.pending : null;
    // Kept by an older host: its text, not its state (0077).
    if (pending === null && typeof raw.state === 'string') {
      try {
        pending = type.serialize(decodeDoc(Buffer.from(raw.state, 'base64'), type.schema), type.parse(raw.text));
      } catch {
        pending = null;
      }
    }
    const companions = raw.companions && typeof raw.companions === 'object' && !Array.isArray(raw.companions)
      ? Object.fromEntries(Object.entries(raw.companions as Record<string, unknown>).filter(([k, v]) => typeof k === 'string' && (v === null || typeof v === 'string'))) as Record<string, string | null>
      : undefined;
    if (pending === null || (pending === raw.text && !companions)) return none();
    const lastHash = isBlobId(raw.lastHash) ? raw.lastHash : blobId(raw.text);
    return { key, path: String(raw.path), branch: String(raw.branch), typeId: type.id, typeVersion: type.version, lastHash, text: raw.text, pending, baseCommit: typeof raw.baseCommit === 'string' ? raw.baseCommit : null, ...(companions ? { companions } : {}) };
  }

  async removeUnsaved(key: string): Promise<void> {
    if (!this.unsaved.has(key)) return;
    this.unsaved.delete(key);
    await rm(this.unsavedFile(key), { force: true });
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

  /** The notes of files written from rooms and not committed (markWritten), by a host before this one: where each is. */
  async writtenMarks(): Promise<string[]> {
    return (await readdir(this.dir()).catch(() => [] as string[])).filter((f) => f.endsWith(WRITTEN_MARK)).map((f) => join(this.dir(), f));
  }
}
