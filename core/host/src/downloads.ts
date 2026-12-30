// Downloads (0625): what components fetch when first needed, a service of the host's own. Renderers' (0135: pandoc,
// Typst), shown types' services' (0428 §6: LibreOffice) and features' (0427 §5, `kuraa.host.downloads`: Kokoro's model)
// are registered into it, each source saying which component it is of; it lists them, says how each stands, fetches,
// removes and serves them (0475), and tells who listens as one changes. The tool routes (tool-routes.ts) and renders
// use it as any other part of the host would; the Runner keeps only its tools (tools.ts), which run in an environment.
//
// Unlike the tools, downloads run in the host and no code of anyone's runs with them, so they are downloadable whether
// or not code runs here. Kept once per device (DeviceDownloads, the Device's: 0831 R7): one download (or removal) of
// each at a time, for every host on it, whoever asks for one under way joining it; and every host's listeners told as
// one changes.
import { readFile, stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { DOWNLOAD_ID, SERVED_FILE, type Download, type DownloadState, type GivenDownload } from '@kuraa-writer/host-kit';
import type { ToolInfo, ToolResult } from './tools.js';

interface Busy {
  state: 'downloading' | 'removing';
  progress: string | null;
  done: Promise<ToolResult>;
}

/**
 * Why none is fetched in this process, if none is (refuseDownloads): set once, as a phone's host starts (configuration,
 * not the device's state).
 */
let refused: string | null = null;

/**
 * None fetched in this process, each saying why: a phone's (0221's step 8), as the App Store takes no app that fetches
 * code to run (its rule 2.5.2), and pandoc's, Typst's and LibreOffice's WebAssembly and ONNX Runtime are code.
 */
export function refuseDownloads(why: string): void {
  refused = why;
}

/** Why this one is not fetched here, if it is not: a device that downloads no code still fetches data alone (0812). */
const refusedFor = (d: Download): string | null => (d.data ? null : refused);

/** One download and the component it is of (a feature's id, a format's), which Settings lists it under. */
export interface Downloadable {
  component: string | null;
  download: Download;
}

type Started = { ok: boolean; message: string; done: Promise<ToolResult> };

/**
 * The device's downloads as they stand (Device.downloads, 0831 R7): which are being fetched or removed, why the last
 * fetch of each failed, and who is told as one changes. Every host on the device shares it, as the downloads are the
 * computer's.
 */
export class DeviceDownloads {
  private readonly busy = new Map<string, Busy>();
  private readonly failed = new Map<string, string>();
  /** Told as a download begins, moves on, ends, fails or is removed: every host on the device, at most a few times a second. */
  private readonly listeners = new Set<() => void>();
  private telling: ReturnType<typeof setTimeout> | null = null;
  private closed = false;

  private changed(): void {
    if (this.telling || this.closed) return;
    this.telling = setTimeout(() => {
      this.telling = null;
      for (const fn of [...this.listeners]) fn();
    }, 250);
    this.telling.unref?.();
  }

  /** Told as any download changes (any host's: they are the computer's). Returns the way to stop. */
  onChanged(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Whether one is being fetched or removed now: half there. */
  isBusy(id: string): boolean {
    return this.busy.has(id);
  }

  /** No one told any more: as the device closes. A download under way ends as it would, telling no one. */
  close(): void {
    this.closed = true;
    if (this.telling) clearTimeout(this.telling);
    this.telling = null;
    this.listeners.clear();
  }

  /** One, as the app is told about it (the tools' shape). */
  async info(d: Download): Promise<ToolInfo> {
    const b = this.busy.get(d.id);
    const here = b ? null : await d.present().catch(() => null);
    return {
      id: d.id,
      label: d.label,
      description: d.description,
      version: d.version,
      downloadBytes: d.downloadBytes,
      state: b ? b.state : here ? 'ready' : 'absent',
      progress: b?.progress ?? null,
      error: this.failed.get(d.id) ?? null,
      size: here?.size || null,
      installedAt: here?.at || null,
      unavailable: here ? null : refusedFor(d),
      note: null,
      parts: null,
      always: true,
    };
  }

  /** Start downloading one (or join its download). */
  start(d: Download, log: (m: string) => void): Started {
    const refusal = refusedFor(d);
    if (refusal) return { ok: false, message: refusal, done: Promise.resolve({ ok: false, message: refusal, log: '' }) };
    const under = this.busy.get(d.id);
    if (under?.state === 'downloading') return { ok: true, message: `Downloading ${d.label}…`, done: under.done };
    if (under) return { ok: false, message: `${d.label} is being removed.`, done: under.done };
    this.failed.delete(d.id);
    const entry: Busy = { state: 'downloading', progress: `Downloading ${d.label}…`, done: Promise.resolve({ ok: false, message: '', log: '' }) };
    entry.done = d.fetch({
      progress: (m) => {
        entry.progress = m;
        this.changed();
      },
    }).then(
      () => {
        log(`downloads: ${d.label} ${d.version} is on this computer`);
        return { ok: true, message: `${d.label} is on this computer.`, log: '' };
      },
      (e: Error) => {
        this.failed.set(d.id, e.message);
        log(`downloads: ${d.label}: ${e.message}`);
        return { ok: false, message: e.message, log: '' };
      },
    ).finally(() => {
      this.busy.delete(d.id);
      this.changed();
    });
    this.busy.set(d.id, entry);
    this.changed();
    return { ok: true, message: `Downloading ${d.label}…`, done: entry.done };
  }

  /** Remove what was fetched of one. */
  remove(d: Download, log: (m: string) => void): Started {
    const under = this.busy.get(d.id);
    if (under) return { ok: false, message: `${d.label} is being ${under.state === 'downloading' ? 'downloaded' : 'removed'}.`, done: under.done };
    const entry: Busy = { state: 'removing', progress: null, done: Promise.resolve({ ok: false, message: '', log: '' }) };
    entry.done = d.remove().then(
      () => {
        log(`downloads: ${d.label} removed from this computer`);
        return { ok: true, message: `${d.label} is removed.`, log: '' };
      },
      (e: Error) => ({ ok: false, message: e.message, log: '' }),
    ).finally(() => {
      this.busy.delete(d.id);
      this.changed();
    });
    this.busy.set(d.id, entry);
    this.changed();
    return { ok: true, message: `Removing ${d.label}…`, done: entry.done };
  }
}

/**
 * A host's downloads: what the sources registered into it declare, once each by id (components may declare the same
 * one: its id is one download for the computer). The state each is in is the device's (DeviceDownloads).
 */
export class Downloads {
  private readonly sources = new Set<() => Downloadable[]>();

  constructor(
    private readonly log: (m: string) => void,
    private readonly device: DeviceDownloads,
  ) {}

  /** A source of downloads, read each time they are listed (what is loaded may change). Returns its removal. */
  register(source: () => Downloadable[]): () => void {
    this.sources.add(source);
    return () => this.sources.delete(source);
  }

  /** Every download, in the order the sources were registered, once each. */
  list(): Downloadable[] {
    const all = [...this.sources].flatMap((s) => s());
    return all.filter((d, i) => all.findIndex((x) => x.download.id === d.download.id) === i);
  }

  get(id: string): Download | undefined {
    return this.list().find((d) => d.download.id === id)?.download;
  }

  /** How each stands on this computer, in the tools' shape (the list `/api/tools` gives), with its component. */
  states(): Promise<ToolInfo[]> {
    return Promise.all(this.list().map(async (d) => ({ ...(await this.device.info(d.download)), component: d.component })));
  }

  /** Start fetching one (or join its fetch under way); undefined for an id that is no download here. */
  fetch(id: string): Started | undefined {
    const d = this.get(id);
    return d && this.device.start(d, this.log);
  }

  /** Remove what was fetched of one; undefined for an id that is no download here. */
  remove(id: string): Started | undefined {
    const d = this.get(id);
    return d && this.device.remove(d, this.log);
  }

  /** What to offer people for a download a render needs (0135): offered whether or not code runs here, as it runs none. */
  offer(id: string): { tool: string; label: string; downloadBytes: number } | null {
    const d = this.get(id);
    return d ? { tool: d.id, label: d.label, downloadBytes: d.downloadBytes } : null;
  }

  /** A file of one that pages may load, at `/downloads/<id>/<file>` (serveDownloadFile). */
  serve(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
    return serveDownloadFile((id) => this.get(id), req, res, (id) => this.device.isBusy(id));
  }

  /** Told as any download changes (any host's: they are the computer's). Returns the way to stop. */
  onChanged(fn: () => void): () => void {
    return this.device.onChanged(fn);
  }

  /** One of a feature's downloads as its part has it (givenDownload), on the device's state. */
  given(f: { id: string; downloads?: Download[] }, id: string): GivenDownload {
    return givenDownload(f, id, this.log, this.device);
  }
}

/**
 * One of a feature's downloads as its part has it (0427 §5, `ctx.download(id)`): how it stands, as the tools' list says,
 * and fetching it, joining one under way. Throws for an id the feature does not declare.
 */
export function givenDownload(f: { id: string; downloads?: Download[] }, id: string, log: (m: string) => void, device: DeviceDownloads): GivenDownload {
  const d = f.downloads?.find((x) => x.id === id);
  if (!d) throw new Error(`The feature ${f.id} asks for a download "${id}" it does not declare (downloads: [{ id: "${id}", … }]).`);
  return {
    id,
    state: async () => {
      const i = await device.info(d);
      // A download is never 'adding' (a tool's, in an environment).
      return { state: i.state as DownloadState['state'], progress: i.progress, error: i.error, unavailable: i.unavailable, bytes: d.downloadBytes };
    },
    fetch: async () => {
      // Refused at once, where it is (1000 A16): while it is being removed, `done` is the removal's, whose success is
      // no download's.
      const started = device.start(d, log);
      if (!started.ok) throw new Error(started.message);
      const r = await started.done;
      if (!r.ok) throw new Error(r.message);
    },
  };
}

const SERVED_TYPES: { [ext: string]: string } = {
  js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  wasm: 'application/wasm',
  json: 'application/json; charset=utf-8',
};

/** A served file's name that is code: never served from a download that is `data` (1000 K10). */
const SERVED_CODE = /\.(?:js|mjs|wasm)$/;

/**
 * A file of a download that pages may load (0475: `Download.served`, kuraa.host.downloads 1.1), at
 * `/downloads/<id>/<file>`: answered where the request is for one, false where it is not (another path). Without the
 * workspace's token, as a component's page files are: only what a download says pages may load, public code. Not kept
 * by the browser without asking again: a newer version takes its place at the same address.
 */
export async function serveDownloadFile(downloads: (id: string) => Download | undefined, req: IncomingMessage, res: ServerResponse, busy: (id: string) => boolean): Promise<boolean> {
  const m = /^\/downloads\/([^/]+)\/([^/]+)$/.exec(new URL(req.url ?? '/', 'http://x').pathname);
  if (!m) return false;
  const notFound = () => {
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('Not found');
    return true;
  };
  if (req.method !== 'GET' && req.method !== 'HEAD') return notFound();
  let id: string, file: string;
  try {
    [id, file] = [decodeURIComponent(m[1]!), decodeURIComponent(m[2]!)];
  } catch {
    return notFound();
  }
  const d = DOWNLOAD_ID.test(id) && SERVED_FILE.test(file) ? downloads(id) : undefined;
  // Not while it is being fetched or removed: half there. No code from one that says it is data alone (1000 K10): it
  // was fetched where code may not be.
  if (!d?.served || busy(d.id) || (d.data === true && SERVED_CODE.test(file))) return notFound();
  const path = await d.served(file).catch(() => null);
  if (!path) return notFound();
  let body: Buffer;
  let etag: string;
  try {
    const { size, mtimeMs } = await stat(path);
    etag = `W/"${size.toString(36)}-${Math.floor(mtimeMs).toString(36)}"`;
    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304, { etag, 'cache-control': 'no-cache' }).end();
      return true;
    }
    body = await readFile(path);
    // eslint-disable-next-line kuraa/read-not-absent -- 404
  } catch {
    return notFound();
  }
  res.writeHead(200, { 'content-type': SERVED_TYPES[file.slice(file.lastIndexOf('.') + 1)]!, 'content-length': body.length, 'cache-control': 'no-cache', etag, 'x-content-type-options': 'nosniff' });
  res.end(req.method === 'HEAD' ? undefined : body);
  return true;
}
