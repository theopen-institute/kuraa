// Runs waiting for a device that is offline (0368, step 5): a chunk run where no device that would run it for this one
// is online waits here, kept on disk, and is sent to the first such device that comes back. Shown meanwhile as a run
// queued on that device and waiting (its record's `waiting`), under the id it keeps once taken there (the doer runs it
// under that id), so the chunk shows it as one run throughout. Stopped as the document's other runs are; nothing waits
// for ever: a day, then it is dropped, saying so.
import { readFile } from 'node:fs/promises';
import type { RunRecord } from '@kuraa-writer/run-kit';
import { writeAtomic } from './base/files.js';
import type { WorkRun } from './run-work.js';

/** How long a run waits for a device, at most. */
export const WAIT_MS = 24 * 3600_000;
/** The most runs waiting on a device at once: a chunk pressed again and again does not pile up. */
const MOST_WAITING = 200;

interface Waiting {
  run: WorkRun & { id: string };
  record: RunRecord;
  until: number;
}

export interface WaitingContext {
  /** Ask the devices online that would run it: the run as it was queued there; or why one refused; or none online (null); `stopped`: by a person here meanwhile. */
  send(run: WorkRun): Promise<{ record: RunRecord } | { why: string | null; stopped?: true }>;
  /** Tell the document's open pages how a run stands. */
  tell(path: string, record: RunRecord): void;
  log(m: string): void;
  now?(): number;
}

export class WaitingRuns {
  private list: Waiting[] = [];
  private trying: Promise<void> | null = null;
  private loaded: Promise<void> | null = null;

  constructor(private readonly file: string, private readonly ctx: WaitingContext) {}

  private now(): number {
    return this.ctx.now?.() ?? Date.now();
  }

  /** What waited before this host last stopped, read back (bounded; what has waited its day, dropped). */
  load(): Promise<void> {
    this.loaded ??= (async () => {
      // eslint-disable-next-line kuraa/read-not-absent -- queue of runs waiting for another device, low value
      const text = await readFile(this.file, 'utf8').catch(() => null);
      if (!text) return;
      try {
        const v = JSON.parse(text) as Waiting[];
        if (Array.isArray(v)) this.list = v.filter((w) => w && typeof w.until === 'number' && w.run && typeof w.run.id === 'string' && w.record?.id === w.run.id).slice(0, MOST_WAITING);
      } catch {
        this.ctx.log(`peers: could not read the runs waiting for a device (${this.file}); left`);
      }
    })();
    return this.loaded;
  }

  private save(): Promise<void> {
    return writeAtomic(this.file, JSON.stringify(this.list)).catch((e: Error) => this.ctx.log(`peers: could not keep the runs waiting for a device: ${e.message}`));
  }

  /** A run to wait for `device` (a name, to show), as the page is to show it now. */
  async add(run: WorkRun & { id: string }, by: { name: string; color: string }, engine: string, device: string): Promise<RunRecord> {
    await this.load();
    if (this.list.length >= MOST_WAITING) throw new Error(`${this.list.length} runs are already waiting for another device: stop some first.`);
    const record: RunRecord = {
      id: run.id, path: run.path, chunk: run.chunk, engine, state: 'queued', outputs: [], by,
      device, waiting: true, queuedAt: new Date(this.now()).toISOString(), finishedAt: null, ms: null,
    };
    this.list.push({ run, record, until: this.now() + WAIT_MS });
    await this.save();
    this.ctx.tell(run.path, record);
    return record;
  }

  /** The document's runs waiting, as the page shows them. */
  async of(path: string): Promise<RunRecord[]> {
    await this.load();
    return this.list.filter((w) => w.run.path === path).map((w) => w.record);
  }

  /** Stop the document's runs waiting: dropped, and the page told. */
  async drop(path: string): Promise<void> {
    await this.load();
    const gone = this.list.filter((w) => w.run.path === path);
    if (!gone.length) return;
    this.list = this.list.filter((w) => w.run.path !== path);
    await this.save();
    for (const w of gone) this.ctx.tell(path, { ...w.record, state: 'cancelled' });
  }

  /**
   * Send what waits, in order, to the devices now online (one came, or said what it offers): each taken there goes
   * (its record comes from that device, under the same id); each refused fails, saying why; the rest wait on, until
   * their day is up.
   */
  tryAll(): Promise<void> {
    // Asked again while trying (a device said what it offers meanwhile): tried once more after.
    if (this.trying) {
      this.again = true;
      return this.trying;
    }
    this.trying = (async () => {
      do {
        this.again = false;
        await this.sendAll();
      } while (this.again);
    })().finally(() => (this.trying = null));
    return this.trying;
  }
  private again = false;

  private async sendAll(): Promise<void> {
    await this.load();
    let changed = false;
    for (const w of [...this.list]) {
      // Stopped (drop) while one before it was sent.
      if (!this.list.includes(w)) continue;
      if (this.now() > w.until) {
        this.fail(w, `Waited a day for ${w.record.device} to be online, and was not run.`);
        changed = true;
        continue;
      }
      const sent = await this.ctx.send(w.run).catch((e: Error): Awaited<ReturnType<WaitingContext['send']>> => ({ why: e.message }));
      // Stopped as it was sent (drop, which says so): not failed too.
      if ('stopped' in sent || !this.list.includes(w)) continue;
      if ('record' in sent) {
        this.list = this.list.filter((x) => x !== w);
        changed = true;
        this.ctx.log(`peers: a run of ${w.run.path} that waited was taken by ${sent.record.device ?? 'another device'}`);
      } else if (sent.why) {
        this.fail(w, sent.why);
        changed = true;
      }
    }
    if (changed) await this.save();
  }

  private fail(w: Waiting, why: string): void {
    this.list = this.list.filter((x) => x !== w);
    const at = new Date(this.now()).toISOString();
    this.ctx.tell(w.run.path, { ...w.record, waiting: false, state: 'failed', outputs: [{ type: 'error', text: why }], finishedAt: at, ms: 0 });
  }
}
