// The latest output of each chunk, cached per document in .git/kuraa/work/outputs, never in the document (0024, 0136):
// Runner's output cache (0831 R10b). Each document's file is changed one change at a time and written whole; another
// device's publish reads them all (peers/outputs.ts), each read again only once changed.
import { hashing } from './base/crypto.js';
import { mkdir, readdir, readFile, rm, stat } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import type { ChunkRef, RunRecord } from '@kuraa-writer/run-kit';
import { writeAtomic } from './base/files.js';
import { inState } from './base/stateFolder.js';

export class RunCache {
  constructor(private readonly o: {
    /** The workspace's state folder: the cache is its `outputs`. */
    stateDir: string;
  }) {}

  private cacheFile(path: string): string {
    return inState(this.o.stateDir, 'outputs', hashing('sha1').update(path).digest('hex') + '.json');
  }

  /** The latest run of each chunk, as cached. */
  async outputs(path: string): Promise<RunRecord[]> {
    try {
      return (JSON.parse(await readFile(this.cacheFile(path), 'utf8')) as { runs: RunRecord[] }).runs;
      // eslint-disable-next-line kuraa/read-not-absent -- cache of run outputs
    } catch {
      return [];
    }
  }

  /** Cache files as last read, by name: read again only once changed (another device's publish asks for all of them). */
  private readonly parsed = new Map<string, { mtimeMs: number; size: number; path: string; runs: RunRecord[] }>();

  /** Every document's cached runs (for sharing them with the workspace's other devices: peers/outputs.ts). */
  async cached(): Promise<{ path: string; runs: RunRecord[] }[]> {
    const dir = inState(this.o.stateDir, 'outputs');
    // eslint-disable-next-line kuraa/read-not-absent -- cache of run outputs
    const names = (await readdir(dir).catch(() => [] as string[])).filter((n) => n.endsWith('.json'));
    const out: { path: string; runs: RunRecord[] }[] = [];
    for (const name of names) {
      try {
        const file = join(dir, name);
        const { mtimeMs, size } = await stat(file);
        let c = this.parsed.get(name);
        if (!c || c.mtimeMs !== mtimeMs || c.size !== size) {
          const v = JSON.parse(await readFile(file, 'utf8')) as { path?: unknown; runs?: unknown };
          if (typeof v.path !== 'string' || !Array.isArray(v.runs)) continue;
          c = { mtimeMs, size, path: v.path, runs: v.runs as RunRecord[] };
          this.parsed.set(name, c);
        }
        out.push({ path: c.path, runs: c.runs });
        // eslint-disable-next-line kuraa/read-not-absent -- cache of run outputs
      } catch { /* being written, or not one */ }
    }
    for (const name of this.parsed.keys()) if (!names.includes(name)) this.parsed.delete(name);
    return out;
  }

  private readonly cacheListeners = new Set<(path: string) => void>();

  /** Hear of every change to the cached runs, by document. */
  onCacheChanged(fn: (path: string) => void): () => void {
    this.cacheListeners.add(fn);
    return () => this.cacheListeners.delete(fn);
  }

  private readonly cacheChanges = new Map<string, Promise<unknown>>();

  /**
   * Change a document's cached runs. One change at a time per document (a run
   * finishing and a clear would otherwise each write over the other), each
   * written whole, so a reader never finds half a file and loses every output.
   */
  private changeCache(path: string, change: (runs: RunRecord[]) => RunRecord[]): Promise<void> {
    const next = (this.cacheChanges.get(path) ?? Promise.resolve()).then(async () => {
      const before = await this.outputs(path);
      const runs = change(before);
      if (runs.length === before.length && runs.every((r, i) => r === before[i])) return;
      const file = this.cacheFile(path);
      // Read again next time, whatever its time and size say (a filesystem's times may be coarse).
      this.parsed.delete(basename(file));
      if (!runs.length) await rm(file, { force: true });
      else {
        await mkdir(dirname(file), { recursive: true });
        await writeAtomic(file, JSON.stringify({ path, runs }));
      }
      for (const fn of this.cacheListeners) fn(path);
    });
    const settled = next.catch(() => undefined);
    this.cacheChanges.set(path, settled);
    void settled.then(() => {
      if (this.cacheChanges.get(path) === settled) this.cacheChanges.delete(path);
    });
    return next;
  }

  /**
   * Keep the latest run of each chunk: the same label, or without labels the
   * same position. By its code only where neither says (one has a label, the
   * other none: a chunk given a label where it stands, or one that lost it),
   * and then only at the same position: two chunks that read the same are two
   * chunks, each with its output (0136).
   */
  async remember(record: RunRecord): Promise<void> {
    if (record.state === 'cancelled') return;
    const c = record.chunk;
    const same = (r: RunRecord) =>
      c.label !== null && r.chunk.label !== null ? r.chunk.label === c.label
        : r.chunk.index === c.index && (c.label === r.chunk.label || r.chunk.codeHash === c.codeHash);
    await this.changeCache(record.path, (runs) => [...runs.filter((r) => !same(r)), record]);
  }

  /** Forget one chunk's output, or all of a document's. Returns the runs forgotten, by id. */
  async clear(path: string, chunk?: ChunkRef): Promise<string[]> {
    const gone = (r: RunRecord) => !chunk || (r.chunk.index === chunk.index && r.chunk.label === chunk.label && r.chunk.codeHash === chunk.codeHash);
    const ids: string[] = [];
    await this.changeCache(path, (runs) => runs.filter((r) => {
      if (!gone(r)) return true;
      ids.push(r.id);
      return false;
    }));
    return ids;
  }

  /** Forget these runs, wherever they are cached (another device's person cleared them). */
  async forgetRuns(ids: Set<string>): Promise<{ path: string; ids: string[] }[]> {
    const out: { path: string; ids: string[] }[] = [];
    for (const { path, runs } of await this.cached()) {
      if (!runs.some((r) => ids.has(r.id))) continue;
      const gone: string[] = [];
      await this.changeCache(path, (now) => now.filter((r) => {
        if (!ids.has(r.id)) return true;
        gone.push(r.id);
        return false;
      }));
      if (gone.length) out.push({ path, ids: gone });
    }
    return out;
  }
}
