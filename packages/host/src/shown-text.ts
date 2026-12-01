// The text of files shown as they are (0212: a PDF's, which search finds words in), read by their format
// (ShownType.text) and kept on this device. The format reads it; the host bounds it: files no larger than
// MAX_BYTES, each read in at most READ_MS, one at a time (a format's reading may be heavy, and on the host's own
// thread), what it gives cut at MAX_TEXT characters. What was read is kept by the file's content (its bytes'
// hash, the format and its version), in .git/kuraa/text/ (never synced or committed, gone with the workspace's
// folder; the newest kept up to MAX_KEPT bytes), so a search never reads a PDF twice, nor again after a restart,
// a rename, or a branch switched back; which content a path holds is remembered by its size and time, so a file
// unchanged is not even hashed again. A file that could not be read is remembered as such (in memory alone where
// it took too long: tried again another time).
import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { mkdir, open, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ShownText, ShownType } from '@kuraa/kernel';

/** Files larger than this are not read. */
export const MAX_BYTES = 64 * 1024 * 1024;
/** Reading one file stops after this long. */
export const READ_MS = 20_000;
/** A file's text is cut at this many characters (the start kept: offsets in it are the same). */
export const MAX_TEXT = 4 * 1024 * 1024;
/** What is kept on this device is cut back to this many bytes, the oldest gone first. */
export const MAX_KEPT = 256 * 1024 * 1024;
/** How what is kept is written: changed whenever it changes (what was kept before is then read again). */
const KEPT_FORMAT = 1;
/** What is kept is cut back after this many files are written. */
const PRUNE_EVERY = 25;

type Kept = { format: number; text: string; pages?: number[] } | { format: number; none: string };

export interface ShownTextsOptions {
  /** Where what was read is kept. */
  dir: () => Promise<string>;
  log(message: string): void;
  /** For tests: the bounds. */
  maxBytes?: number;
  readMs?: number;
}

export class ShownTexts {
  /** Which content each path held when last asked: by its size and time (and inode). */
  private readonly contentOf = new Map<string, { size: number; mtimeMs: number; ino: number; key: string }>();
  /** What took too long to read, this time the host runs: by content. */
  private readonly slow = new Set<string>();
  /** Reading now, or waiting its turn: by content. */
  private readonly reading = new Map<string, Promise<ShownText | null>>();
  private turn: Promise<unknown> = Promise.resolve();
  private written = 0;
  /** How many files have been read by their format (not taken from what was kept): for tests. */
  reads = 0;

  constructor(private readonly o: ShownTextsOptions) {}

  /** A shown file's text, by its format; null where it has none, or it cannot be read within the bounds. */
  async textOf(abs: string, path: string, type: ShownType): Promise<ShownText | null> {
    const read = type.text;
    if (!read) return null;
    const maxBytes = this.o.maxBytes ?? MAX_BYTES;
    let fh;
    try {
      // Never through a link (the path was checked part by part already; this is its last part, now).
      fh = await open(abs, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    } catch {
      return null;
    }
    let bytes: Buffer | null = null;
    let key: string;
    try {
      const st = await fh.stat();
      if (!st.isFile() || st.size > maxBytes) return null;
      const known = this.contentOf.get(path);
      if (known && known.size === st.size && known.mtimeMs === st.mtimeMs && known.ino === st.ino) key = known.key;
      else {
        bytes = await fh.readFile();
        key = `${type.id}-${type.version}-${createHash('sha256').update(bytes).digest('hex').slice(0, 40)}`;
        this.contentOf.set(path, { size: st.size, mtimeMs: st.mtimeMs, ino: st.ino, key });
      }
      if (this.slow.has(key)) return null;
      const now = this.reading.get(key);
      if (now) return await now;
      const kept = await this.kept(key);
      if (kept !== undefined) return kept;
      bytes ??= await fh.readFile();
    } finally {
      await fh.close();
    }
    let pending = this.reading.get(key);
    if (!pending) {
      const got = bytes;
      pending = this.inTurn(() => this.readNow(key, path, got, (b, signal) => read.call(type, b, { signal })));
      this.reading.set(key, pending);
      void pending.finally(() => this.reading.delete(key)).catch(() => undefined);
    }
    return pending;
  }

  /** One file read at a time. */
  private inTurn<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.turn.then(fn, fn);
    this.turn = run.catch(() => undefined);
    return run;
  }

  private async readNow(key: string, path: string, bytes: Uint8Array, read: (b: Uint8Array, signal: AbortSignal) => Promise<ShownText>): Promise<ShownText | null> {
    // Taken from what was kept, where another asked for it while this waited its turn.
    const kept = await this.kept(key);
    if (kept !== undefined) return kept;
    const ms = this.o.readMs ?? READ_MS;
    const stop = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        const e = new Error(`not read within ${Math.round(ms / 1000)} s`);
        stop.abort(e);
        reject(e);
      }, ms);
    });
    this.reads++;
    try {
      // A format that does not stop when told is not waited for.
      const got = await Promise.race([read(bytes, stop.signal), late]);
      if (typeof got?.text !== 'string') throw new Error('its format gave no text');
      const text = got.text.length > MAX_TEXT ? got.text.slice(0, MAX_TEXT) : got.text;
      const pages = Array.isArray(got.pages) ? got.pages.filter((p) => Number.isInteger(p) && p >= 0 && p <= text.length) : undefined;
      const out: ShownText = pages ? { text, pages } : { text };
      await this.keep(key, { format: KEPT_FORMAT, ...out });
      return out;
    } catch (e) {
      const why = e instanceof Error ? e.message : String(e);
      this.o.log(`the text of ${path} could not be read: ${why}`);
      if (stop.signal.aborted) this.slow.add(key);
      else await this.keep(key, { format: KEPT_FORMAT, none: why });
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  /** What was kept for this content: its text, null for none, or undefined where nothing was kept. */
  private async kept(key: string): Promise<ShownText | null | undefined> {
    let raw: string;
    try {
      raw = await readFile(join(await this.o.dir(), `${key}.json`), 'utf8');
    } catch {
      return undefined;
    }
    try {
      const k = JSON.parse(raw) as Kept;
      if (k.format !== KEPT_FORMAT) return undefined;
      if ('none' in k) return null;
      if (typeof k.text !== 'string') return undefined;
      return k.pages ? { text: k.text, pages: k.pages } : { text: k.text };
    } catch {
      return undefined;
    }
  }

  private async keep(key: string, value: Kept): Promise<void> {
    try {
      const dir = await this.o.dir();
      await mkdir(dir, { recursive: true });
      const file = join(dir, `${key}.json`);
      const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
      await writeFile(tmp, JSON.stringify(value));
      await rename(tmp, file);
      if (this.written++ % PRUNE_EVERY === 0) await this.prune(dir);
    } catch (e) {
      this.o.log(`what was read of a file could not be kept: ${(e as Error).message}`);
    }
  }

  /** What is kept cut back to MAX_KEPT bytes, the oldest gone first. */
  private async prune(dir: string): Promise<void> {
    const files = await Promise.all((await readdir(dir)).map(async (name) => {
      const s = await stat(join(dir, name)).catch(() => null);
      return s ? { name, size: s.size, at: s.mtimeMs } : null;
    }));
    const all = files.filter((f) => f !== null).sort((a, b) => b.at - a.at);
    let total = 0;
    for (const f of all) {
      total += f.size;
      if (total > MAX_KEPT) await rm(join(dir, f.name), { force: true });
    }
  }
}
