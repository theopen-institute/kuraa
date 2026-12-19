// A server's reports inbox (0936): reports of what went wrong, sent by people's devices (the host's reports.ts) sealed to
// the inbox's key, kept here as they came for 30 days, and opened by whoever runs the server (`kuraa server reports`).
// Off until they turn it on, which makes its key: its web side then answers `/reports/key` and takes `/reports`.
//
// The key is kept in the inbox's folder, so whoever can read the server's folder can read its reports: the sealing keeps
// them from anyone who reaches the copies alone (a backup, a disk), not from the server's own account.
import { mkdir, readdir, rm, stat } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { absent, openReport, readBytesIfThere, readIfThere, readIfThereSync, writeAtomic, unpackReport, writePrivate, xwingMake, xwingPublicOf, type Report } from '@kuraa-writer/host';

/** How long a report is kept. */
export const REPORTS_KEPT_DAYS = 30;
/** The most reports kept at once: past it, the oldest let go of first. */
export const REPORTS_MOST = 2000;
/** A report's id: when it came and a few random letters (2026-12-19T15-41-44-k2f9a). */
const ID = /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-[a-z0-9]{5}$/;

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

export class ReportInbox {
  constructor(readonly dir: string, private readonly log?: (m: string) => void) {}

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
    await this.sweep();
    const id = `${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}-${randomBytes(4).readUInt32BE(0).toString(36).padStart(5, '0').slice(-5)}`;
    await writeAtomic(join(this.dir, `${id}.sealed`), sealed, { mode: 0o600 });
    return id;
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

  /** Those past REPORTS_KEPT_DAYS let go of, and the oldest past REPORTS_MOST. */
  async sweep(now = Date.now()): Promise<void> {
    const all = await this.list();
    const old = all.filter((r) => now - Date.parse(r.at) > REPORTS_KEPT_DAYS * 24 * 60 * 60_000);
    const over = all.filter((r) => !old.includes(r)).slice(0, Math.max(0, all.length - old.length - (REPORTS_MOST - 1)));
    for (const r of [...old, ...over]) await this.remove(r.id);
    if (old.length + over.length) this.log?.(`reports: ${old.length + over.length} let go of`);
  }
}
