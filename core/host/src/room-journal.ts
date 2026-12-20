// Edits a room took in that its file does not hold yet, kept on the disk as they come (0809), so a host that stops
// before writing them (killed, crashed, the power cut) loses none: the page lets go of its own copy once the host has
// an edit (session's acked.ts), and the file is written only once typing has paused a while, or never while saving is
// paused or failing. Beside the room cache's (room-cache.ts), whose restore reads it (readUnsaved).
//
// One file a room, from the first edit after its file was last written: the text it was written with (the base), the
// room as it was then (its state, with that first edit), and each update since, appended and on the disk within
// APPEND_MS. Once the file holds them all, it goes; where more came while it was written, it begins again from there.
// A file cut short by a stop reads as far as its last whole update.
import { open as openFile, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { hashing } from './base/crypto.js';
import { readBytesIfThere, setAsideUnreadable, writeAtomic } from './base/files.js';
import { serialQueue, type SerialQueue } from './base/serial.js';

/** How long an update waits, at most, to be on the disk: the edits of that long are all a stop can take. */
export const APPEND_MS = 100;

/** What a journal says of its room and the file it was begun from. */
export interface JournalHead {
  key: string;
  path: string;
  branch: string;
  typeId: string;
  typeVersion: number;
  /** The file's text as last written, and its blob id: what the room's edits are edits of. */
  text: string;
  lastHash: string;
  baseCommit: string | null;
  /** A new document's, with no file yet (0097): kept as the file it was to become, where it is not opened again (0823). */
  draft?: boolean;
  /**
   * The space whose readers the room was opened for (null: the workspace's own): what it kept goes there, never for more
   * readers, where its file is gone (keepOrphaned). Missing in what an older host kept.
   */
  space?: string | null;
}

/** A journal as read: its head, and the room's state then with every update since, in order. */
export interface JournalRead {
  head: JournalHead;
  updates: Uint8Array[];
}

/** A record: its length (4 bytes, big-endian), then its bytes. */
function record(bytes: Uint8Array): Buffer {
  const head = Buffer.alloc(4);
  head.writeUInt32BE(bytes.length);
  return Buffer.concat([head, bytes]);
}

/** The records of a journal's bytes, as far as the last whole one (a stop may cut the last short). */
export function recordsOf(data: Buffer): Uint8Array[] {
  const out: Uint8Array[] = [];
  let at = 0;
  while (at + 4 <= data.length) {
    const n = data.readUInt32BE(at);
    if (at + 4 + n > data.length) break;
    out.push(new Uint8Array(data.subarray(at + 4, at + 4 + n)));
    at += 4 + n;
  }
  return out;
}

const JOURNAL = '.journal';

/** The journals of a host's rooms, in its room cache's folder (`dir`). */
export class RoomJournal {
  constructor(private readonly dir: () => string, private readonly log: (m: string) => void = () => undefined) {}

  /** Each room's file operations in turn: begun, appended, ended, never out of order. */
  private readonly turns = new Map<string, SerialQueue>();
  /**
   * Rooms whose journal is begun (or being begun), with updates waiting to be appended, and what it was begun from:
   * begun again from the room as it is then where an append fails (0832).
   */
  private readonly open = new Map<string, { waiting: Uint8Array[]; timer: NodeJS.Timeout | null; head: JournalHead; state: () => Uint8Array | null }>();

  file(key: string): string {
    return join(this.dir(), hashing('sha1').update(key).digest('hex') + JOURNAL);
  }

  private turn(key: string): SerialQueue {
    let t = this.turns.get(key);
    if (!t) this.turns.set(key, (t = serialQueue()));
    return t;
  }

  /**
   * An update a room took in. Where its journal is not begun, it is begun from `head` and the room's state now
   * (`state`, which holds this update), where `begins` (an edit, not the host's own: its seeding begins none); else
   * appended, on the disk within APPEND_MS.
   */
  took(head: JournalHead, update: Uint8Array, state: () => Uint8Array | null, begins: boolean): void {
    const open = this.open.get(head.key);
    if (open) {
      open.head = head;
      open.waiting.push(update);
      open.timer ??= setTimeout(() => this.flush(head.key), APPEND_MS);
      return;
    }
    if (!begins) return;
    this.begin(head, state);
  }

  /** Begun from the room as it is now: its head, then its state. */
  private begin(head: JournalHead, state: () => Uint8Array | null): void {
    const now = state();
    if (!now) return;
    this.open.set(head.key, { waiting: [], timer: null, head, state });
    void this.turn(head.key)(async () => {
      await writeAtomic(this.file(head.key), Buffer.concat([record(Buffer.from(JSON.stringify(head), 'utf8')), record(now)]));
    }).catch((e: Error) => {
      // Begun again by the next edit, from the room as it is then (which holds these).
      if (this.open.get(head.key)?.timer) clearTimeout(this.open.get(head.key)!.timer!);
      this.open.delete(head.key);
      this.log(`could not keep the edits to ${head.path} as they come: ${e.message}`);
    });
  }

  /** The updates waiting, appended and on the disk. */
  private flush(key: string): Promise<void> {
    const open = this.open.get(key);
    if (!open) return Promise.resolve();
    if (open.timer) clearTimeout(open.timer);
    open.timer = null;
    const updates = open.waiting.splice(0);
    if (!updates.length) return Promise.resolve();
    const begun = open;
    return this.turn(key)(async () => {
      // Only to a journal begun: one that could not be (its folder gone) is not made by an append.
      const fh = await openFile(this.file(key), 'r+');
      try {
        const bytes = Buffer.concat(updates.map(record));
        const end = (await fh.stat()).size;
        let at = 0;
        while (at < bytes.length) at += (await fh.write(bytes, at, bytes.length - at, end + at)).bytesWritten;
        await fh.sync();
      } finally {
        await fh.close();
      }
    }).catch((e: Error) => {
      // An append cut short, or none made: the journal ends where it went wrong, and an update after it would be read as
      // part of it, or kept with one before it missing. Begun again whole, from the room as it is now, which holds every
      // update this one lost (0832).
      this.log(`could not keep an edit to ${begun.head.path} as it came (${e.message}): its edits kept again from the room as it is`);
      if (this.open.get(key) !== begun) return;
      if (begun.timer) clearTimeout(begun.timer);
      this.open.delete(key);
      this.begin(begun.head, begun.state);
    });
  }

  /**
   * The room's file holds what its journal kept (written, or the room let go of): the journal gone. Where more came
   * while it was written (`again`, with the room as it is now), begun again from there, on the text just written.
   */
  async settled(key: string, again?: { head: JournalHead; state: () => Uint8Array | null }): Promise<void> {
    const open = this.open.get(key);
    if (open?.timer) clearTimeout(open.timer);
    this.open.delete(key);
    await this.turn(key)(() => rm(this.file(key), { force: true, maxRetries: 5 }));
    if (again) this.begin(again.head, again.state);
  }

  /**
   * What a room's journal kept, or null where it has none (or no edit whole enough to read). A journal that cannot be
   * read now (a disk's error, too many files open) is thrown, never taken for none (0832): the next edit would begin a
   * journal over it. One whose head cannot be read is set aside, never written over, and said.
   */
  async read(key: string): Promise<JournalRead | null> {
    await this.flush(key);
    const data = await this.turn(key)(() => readBytesIfThere(this.file(key)));
    if (!data) return null;
    const [head, ...updates] = recordsOf(data);
    if (!head || !updates.length) return null;
    let h: JournalHead | null;
    try {
      h = JSON.parse(Buffer.from(head).toString('utf8')) as JournalHead;
    } catch {
      h = null;
    }
    if (h && typeof h.text === 'string' && typeof h.typeId === 'string') return { head: h, updates };
    const aside = await this.turn(key)(() => setAsideUnreadable(this.file(key)));
    this.log(`the edits kept as they came to a room (${key}) begin with a head that cannot be read: set aside as ${aside}`);
    return null;
  }

  /** Every update waiting appended (as the host stops): nothing taken in is left in memory alone. */
  async close(): Promise<void> {
    await Promise.all([...this.open.keys()].map((k) => this.flush(k)));
    await Promise.all([...this.turns.values()].map((t) => t(async () => undefined)));
  }

  /** The keys' files there are now: journals a host before this one left (for those never opened again). */
  async files(): Promise<string[]> {
    // eslint-disable-next-line kuraa/read-not-absent -- passed over, read at the next start
    return (await readdir(this.dir()).catch(() => [] as string[])).filter((f) => f.endsWith(JOURNAL)).map((f) => join(this.dir(), f));
  }
}
