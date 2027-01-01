// A server's reports inbox, as kept (0936; a component since 1001 §5): reports of what went wrong, sent by people's
// devices sealed to the inbox's key, each kept as it came for 30 days in the component's own folder (ServerContext.kept),
// and read by whoever runs the server (`kuraa server reports`, the core's command over this store: it opens them with the
// key's seed, `seed()`).
//
// Its key is one of two (1108). A reader's own, made on their computer (`newReaderKey`), its public half alone given to the
// server (`useReader`): the server then keeps what it cannot read, and the reports are opened on that computer. Or, none
// given, one made here and kept in the same folder: whoever can read the server's folder can then read its reports, the
// sealing keeping them only from who reaches the copies alone (a backup, a disk).
import { randomBytes } from 'node:crypto';
import { mkdir, open as openFile, readFile, readdir, rename, rm, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { ml_kem768_x25519 as xwing } from '@noble/post-quantum/hybrid.js';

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
/** The most a sealed report may be, as a device sends it (the host's REPORT_MOST). */
export const REPORT_MOST = 16 * 1024 * 1024;
/** The least a sealed report is: what sealing it adds to anything (X-Wing's key and nonce, and the tag). */
export const REPORT_LEAST = 1200;
/**
 * How slowly a report may come (1156): this long for its first bytes, and from then on no slower, on the whole, than this
 * many bytes a second, a poor phone connection's. One sent slower holds one of the few places for reports for nothing.
 */
const SLOWEST = { firstMs: 20_000, bytesPerSecond: 8 * 1024 };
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
  /** The seed, hex, of a key made here: what opens the reports sealed to it. (Before 1001, a `takes` beside it: the component's option now.) */
  secretKey?: string;
  /** A reader's own key (1108), its public half, hex: what reports are sealed to from when it was given. A seed beside it opens those from before. */
  readerKey?: string;
}

/** An X-Wing key's public half, hex, as a reader gives theirs. */
const PUBLIC = /^[0-9a-f]{2432}$/;

/** Why a report was not taken as it came (0969, S-2): what to answer, and to say. */
export class ReportRefused extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

/** A report's bytes as they come, refused (ReportRefused) once they come slower than `slowest`. */
async function* fastEnough(body: AsyncIterable<Uint8Array>, slowest: typeof SLOWEST): AsyncGenerator<Uint8Array> {
  const began = Date.now();
  const parts = body[Symbol.asyncIterator]();
  let size = 0;
  for (;;) {
    const left = began + slowest.firstMs + (size / slowest.bytesPerSecond) * 1000 - Date.now();
    let timer: NodeJS.Timeout | undefined;
    const late = new Promise<never>((_, refuse) => {
      timer = setTimeout(() => refuse(new ReportRefused(408, 'Too slow')), Math.max(0, left));
    });
    const next = await Promise.race([parts.next(), late]).finally(() => clearTimeout(timer));
    if (next.done) return;
    size += next.value.length;
    yield next.value;
  }
}

const absent = (e: unknown) => (e as NodeJS.ErrnoException).code === 'ENOENT';

/** A file's text, or null where there is none: one that cannot be read thrown, never taken for none. */
async function readIfThere(file: string): Promise<string | null> {
  try {
    return await readFile(file, 'utf8');
  } catch (e) {
    if (absent(e)) return null;
    throw e;
  }
}

/** A file written whole, readable by whoever runs the server alone: beside it first, flushed, then put in its place. */
async function writeWhole(file: string, text: string): Promise<void> {
  const tmp = join(dirname(file), `.${randomBytes(6).toString('hex')}.tmp`);
  const h = await openFile(tmp, 'wx', 0o600);
  try {
    await h.writeFile(text);
    await h.sync();
  } finally {
    await h.close();
  }
  await rename(tmp, file);
}

/** An X-Wing key's public half, from its seed. */
const publicOf = (seed: Buffer): Buffer => Buffer.from(xwing.keygen(seed).publicKey);

/** A reader's own key (1108) made on their computer: its seed in `file`, never written over; its public half, hex, to give the server. */
export async function newReaderKey(file: string): Promise<string> {
  const seed = randomBytes(32);
  await mkdir(dirname(file), { recursive: true, mode: 0o700 });
  const h = await openFile(file, 'wx', 0o600).catch((e: NodeJS.ErrnoException) => {
    throw e.code === 'EEXIST' ? new Error(`${file} is there already: it is not written over`) : e;
  });
  try {
    await h.writeFile(`${seed.toString('hex')}\n`);
    await h.sync();
  } finally {
    await h.close();
  }
  return publicOf(seed).toString('hex');
}

/** A reader's own key's seed, from its file. */
export async function readerSeed(file: string): Promise<Buffer> {
  const text = (await readFile(file, 'utf8')).trim();
  if (!/^[0-9a-f]{64}$/.test(text)) throw new Error(`${file} is not a key for reports`);
  return Buffer.from(text, 'hex');
}

/** A sealed report as a line, to go from the server to its reader's computer; and one read back, null for any other line. */
export const reportLine = (id: string, sealed: Buffer) => `${id} ${sealed.toString('base64')}\n`;
export function lineReport(line: string): { id: string; sealed: Buffer } | null {
  const [id, sealed, more] = line.trim().split(' ');
  return id && sealed && !more && ID.test(id) && /^[A-Za-z0-9+/]+=*$/.test(sealed) ? { id, sealed: Buffer.from(sealed, 'base64') } : null;
}

export class ReportInbox {
  constructor(readonly dir: string, private readonly log?: (m: string) => void, private readonly o: { bytesMost?: number } = {}) {}

  private get keyFile(): string {
    return join(this.dir, 'key.json');
  }

  private async kept(): Promise<KeyFile> {
    const text = await readIfThere(this.keyFile);
    return text ? (JSON.parse(text) as KeyFile) : {};
  }

  /** The seed of the key made here, as kept; null where there is none. What opens a report here (the core's `kuraa server reports`). */
  async seed(): Promise<Buffer | null> {
    const { secretKey } = await this.kept();
    return typeof secretKey === 'string' && /^[0-9a-f]{64}$/.test(secretKey) ? Buffer.from(secretKey, 'hex') : null;
  }

  /** The reader's own key, its public half, where they gave one (1108); null where reports open here. */
  async reader(): Promise<string | null> {
    const { readerKey } = await this.kept();
    return typeof readerKey === 'string' && PUBLIC.test(readerKey) ? readerKey : null;
  }

  /** Reports sealed from now on to a reader's own key (1108), its public half: those before still open here. */
  async useReader(readerKey: string): Promise<void> {
    if (!PUBLIC.test(readerKey)) throw new Error('Not a key for reports');
    await mkdir(this.dir, { recursive: true, mode: 0o700 });
    await writeWhole(this.keyFile, `${JSON.stringify({ ...(await this.kept()), readerKey } satisfies KeyFile)}\n`);
  }

  /** The key reports are sealed to, hex: the reader's own, or one made here where there is none yet. */
  async key(): Promise<string> {
    const reader = await this.reader();
    if (reader) return reader;
    const had = await this.seed();
    if (had) return publicOf(had).toString('hex');
    await mkdir(this.dir, { recursive: true, mode: 0o700 });
    const seed = randomBytes(32);
    await writeWhole(this.keyFile, `${JSON.stringify({ secretKey: seed.toString('hex') } satisfies KeyFile)}\n`);
    this.log?.('reports: a key made for them');
    return publicOf(seed).toString('hex');
  }

  /**
   * A sealed report kept as it comes (a request's body), of at most `most` bytes: written to a file of its own as it
   * arrives, never held whole in memory (0969, S-2), and named as kept once whole. Its id. Refused (ReportRefused) where it
   * is more, too little to be one, or too slow (`slowest`), nothing of it kept; a body that ends before it is whole, thrown as its stream throws.
   */
  async keepFrom(body: AsyncIterable<Uint8Array>, most: number, slowest = SLOWEST): Promise<string> {
    await mkdir(this.dir, { recursive: true, mode: 0o700 });
    const coming = join(this.dir, `.coming-${randomBytes(8).toString('hex')}`);
    const h = await openFile(coming, 'wx', 0o600);
    let size = 0;
    try {
      for await (const chunk of fastEnough(body, slowest)) {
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

  /** A sealed report kept whole, as keepFrom keeps one as it comes: its id. */
  keep(sealed: Uint8Array): Promise<string> {
    return this.keepFrom((async function* () {
      yield sealed;
    })(), Infinity);
  }

  /** The reports kept, oldest first. */
  async list(): Promise<ReportKept[]> {
    let names: string[];
    try {
      names = await readdir(this.dir);
    } catch (e) {
      if (absent(e)) return [];
      throw e;
    }
    const out: ReportKept[] = [];
    for (const n of names.filter((x) => x.endsWith('.sealed')).sort()) {
      const id = n.slice(0, -'.sealed'.length);
      if (!ID.test(id)) continue;
      const s = await stat(join(this.dir, n)).catch((e: unknown) => {
        if (absent(e)) return null;
        throw e;
      });
      if (s) out.push({ id, at: s.mtime.toISOString(), bytes: s.size });
    }
    return out;
  }

  /** A report as it was sealed, by its id: null where there is none. */
  async sealed(id: string): Promise<Buffer | null> {
    if (!ID.test(id)) return null;
    try {
      return await readFile(join(this.dir, `${id}.sealed`));
    } catch (e) {
      if (absent(e)) return null;
      throw e;
    }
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
    const names = await readdir(this.dir).catch((e: unknown) => {
      if (absent(e)) return [] as string[];
      throw e;
    });
    for (const n of names.filter((x) => COMING.test(x))) {
      const s = await stat(join(this.dir, n)).catch((e: unknown) => {
        if (absent(e)) return null;
        throw e;
      });
      if (s && now - s.mtimeMs > COMING_LEFT_MS) await rm(join(this.dir, n), { force: true });
    }
  }
}
