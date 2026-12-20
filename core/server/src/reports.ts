// A server's reports inbox (0936): reports of what went wrong, sent by people's devices (the host's reports.ts) sealed to
// the inbox's key, kept here as they came for 30 days, and opened by whoever runs the server (`kuraa server reports`).
// Off until they turn it on, which makes its key: its web side then answers `/reports/key` and takes `/reports`.
//
// The key is kept in the inbox's folder, so whoever can read the server's folder can read its reports: the sealing keeps
// them from anyone who reaches the copies alone (a backup, a disk), not from the server's own account.
import { mkdir, open as openFile, readdir, rename, rm, stat } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { absent, openReport, readBytesIfThere, readIfThere, readIfThereSync, writeAtomic, unpackReport, writePrivate, xwingMake, xwingPublicOf, type Report } from '@kuraa-writer/host';

/** How long a report is kept. */
export const REPORTS_KEPT_DAYS = 30;
/** The most reports kept at once: past it, the oldest let go of first. */
export const REPORTS_MOST = 2000;
/**
 * The most all reports kept may take on the disk together, sealed (0969, S-2): past it, the oldest let go of first. A day's
 * reports from a few hundred devices with their logs, as REPORTS_MOST alone (2,000 of up to 16 MiB) let a stranger fill a
 * small server's disk.
 */
export const REPORTS_BYTES_MOST = 1024 ** 3;
/** The least a sealed report is: what sealing it adds to anything (X-Wing's key and nonce, and the tag). */
export const REPORT_LEAST = 1200;
/** A report still coming is written as this, then named as kept: one left by a server stopped meanwhile is let go of after an hour. */
const COMING = /^\.coming-[0-9a-f]{16}$/;
const COMING_LEFT_MS = 60 * 60_000;
/** A report's id: when it came and a few random letters (2026-12-19T15-41-44-k2f9a). */
const ID = /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-[a-z0-9]{5}$/;
const newId = () => `${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}-${randomBytes(4).readUInt32BE(0).toString(36).padStart(5, '0').slice(-5)}`;

/** A report kept: its id, when it came, and its size sealed. */
export interface ReportKept {
  id: string;
  at: string;
  bytes: number;
}

interface KeyFile {
  /** The key's seed, hex: what opens the reports. */
  secretKey: string;
  /** Whether reports are taken now: off keeps the key, so those kept still open. */
  takes: boolean;
}

/** Why a report was not taken as it came (0969, S-2): what to answer, and to say. */
export class ReportRefused extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export class ReportInbox {
  constructor(readonly dir: string, private readonly log?: (m: string) => void, private readonly o: { bytesMost?: number } = {}) {}

  private get keyFile(): string {
    return join(this.dir, 'key.json');
  }

  private async kept(): Promise<KeyFile | null> {
    const text = await readIfThere(this.keyFile);
    if (!text) return null;
    const v = JSON.parse(text) as KeyFile;
    return typeof v.secretKey === 'string' && /^[0-9a-f]{64}$/.test(v.secretKey) ? v : null;
  }

  /** Reports taken from now on: its key made where there is none. The key's public half, hex. */
  async on(): Promise<string> {
    await mkdir(this.dir, { recursive: true, mode: 0o700 });
    const had = await this.kept();
    const secretKey = had?.secretKey ?? xwingMake().secretKey.toString('hex');
    await writePrivate(this.keyFile, `${JSON.stringify({ secretKey, takes: true } satisfies KeyFile)}\n`);
    return xwingPublicOf(Buffer.from(secretKey, 'hex')).toString('hex');
  }

  /** No reports taken from now on; those kept still opened. */
  async off(): Promise<void> {
    const had = await this.kept();
    if (had) await writePrivate(this.keyFile, `${JSON.stringify({ ...had, takes: false } satisfies KeyFile)}\n`);
  }

  /** Whether reports are taken now, read at once (its settings shown to the app). */
  takesSync(): boolean {
    try {
      const v = JSON.parse(readIfThereSync(this.keyFile) ?? '{}') as Partial<KeyFile>;
      return v.takes === true;
    } catch {
      return false;
    }
  }

  /** The key reports are sealed to, hex, while they are taken; else null. */
  async key(): Promise<string | null> {
    const k = await this.kept().catch(() => null);
    return k?.takes ? xwingPublicOf(Buffer.from(k.secretKey, 'hex')).toString('hex') : null;
  }

  /** A sealed report kept: its id. Those past their days, or past the most kept, let go of first. */
  async keep(sealed: Buffer): Promise<string> {
    await this.sweep(Date.now(), sealed.length);
    const id = newId();
    await writeAtomic(join(this.dir, `${id}.sealed`), sealed, { mode: 0o600 });
    return id;
  }

  /**
   * A sealed report kept as it comes (a request's body), of at most `most` bytes: written to a file of its own as it
   * arrives, never held whole in memory (0969, S-2), and named as kept once whole. Its id. Refused (ReportRefused) where it
   * is more, or too little to be one, nothing of it kept; a body that ends before it is whole, thrown as its stream throws.
   */
  async keepFrom(body: AsyncIterable<Uint8Array>, most: number): Promise<string> {
    await mkdir(this.dir, { recursive: true, mode: 0o700 });
    const coming = join(this.dir, `.coming-${randomBytes(8).toString('hex')}`);
    const h = await openFile(coming, 'wx', 0o600);
    let size = 0;
    try {
      for await (const chunk of body) {
        size += chunk.length;
        if (size > most) throw new ReportRefused(413, 'Too large');
        await h.write(chunk);
      }
      if (size < REPORT_LEAST) throw new ReportRefused(400, 'Not a report');
      await h.sync();
      await h.close();
      await this.sweep(Date.now(), size);
      const id = newId();
      await rename(coming, join(this.dir, `${id}.sealed`));
      return id;
    } catch (e) {
      await h.close().catch(() => undefined);
      await rm(coming, { force: true });
      throw e;
    }
  }

  /** The reports kept, oldest first. */
  async list(): Promise<ReportKept[]> {
    const names = await readdir(this.dir).catch((e: unknown) => absent(e, [] as string[]));
    const out: ReportKept[] = [];
    for (const n of names.filter((n) => n.endsWith('.sealed')).sort()) {
      const id = n.slice(0, -'.sealed'.length);
      if (!ID.test(id)) continue;
      const s = await stat(join(this.dir, n)).catch((e: unknown) => absent(e, null));
      if (s) out.push({ id, at: s.mtime.toISOString(), bytes: s.size });
    }
    return out;
  }

  /** A report opened, by its id: null where there is none, or it does not open with this inbox's key. */
  async open(id: string): Promise<Report | null> {
    if (!ID.test(id)) return null;
    const k = await this.kept();
    if (!k) return null;
    const sealed = await readBytesIfThere(join(this.dir, `${id}.sealed`));
    const packed = sealed && openReport(Buffer.from(k.secretKey, 'hex'), sealed);
    return packed ? unpackReport(packed) : null;
  }

  /** A report let go of. */
  async remove(id: string): Promise<boolean> {
    if (!ID.test(id)) return false;
    return rm(join(this.dir, `${id}.sealed`)).then(() => true, () => false);
  }

  /**
   * Those past REPORTS_KEPT_DAYS let go of, and the oldest past REPORTS_MOST, or past REPORTS_BYTES_MOST with `coming`
   * bytes more to keep; and what a server stopped while a report came left (COMING_LEFT_MS).
   */
  async sweep(now = Date.now(), coming = 0): Promise<void> {
    const all = await this.list();
    const old = all.filter((r) => now - Date.parse(r.at) > REPORTS_KEPT_DAYS * 24 * 60 * 60_000);
    const left = all.filter((r) => !old.includes(r));
    const over = left.slice(0, Math.max(0, left.length - (REPORTS_MOST - 1)));
    let bytes = left.slice(over.length).reduce((n, r) => n + r.bytes, coming);
    const most = this.o.bytesMost ?? REPORTS_BYTES_MOST;
    for (const r of left.slice(over.length)) {
      if (bytes <= most) break;
      over.push(r);
      bytes -= r.bytes;
    }
    for (const r of [...old, ...over]) await this.remove(r.id);
    if (old.length + over.length) this.log?.(`reports: ${old.length + over.length} let go of`);
    const names = await readdir(this.dir).catch((e: unknown) => absent(e, [] as string[]));
    for (const n of names.filter((x) => COMING.test(x))) {
      const s = await stat(join(this.dir, n)).catch((e: unknown) => absent(e, null));
      if (s && now - s.mtimeMs > COMING_LEFT_MS) await rm(join(this.dir, n), { force: true });
    }
  }
}
