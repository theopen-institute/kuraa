// Downloads (0625): what components fetch when first needed, a service of the host's own. Renderers' (0135: pandoc,
// Typst), shown types' services' (0428 §6: LibreOffice) and features' (0427 §5, `kuraa.host.downloads`: Kokoro's model)
// are registered into it, each source saying which component it is of; it lists them, says how each stands, fetches,
// removes and serves them (0475), and tells who listens as one changes. The tool routes (tool-routes.ts) and renders
// use it as any other part of the host would; the Runner keeps only its tools (tools.ts), which run in an environment.
//
// Unlike the tools, downloads run in the host and no code of anyone's runs with them, so they are downloadable whether
// or not code runs here. Kept once per computer: one download (or removal) of each at a time, for every host in this
// process, whoever asks for one under way joining it; and every host's listeners told as one changes.
import { readFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { DOWNLOAD_ID, SERVED_FILE, type Download, type DownloadState, type GivenDownload } from '@kuraa-writer/host-kit';
import type { ToolInfo, ToolResult } from './tools.js';

interface Busy {
  state: 'downloading' | 'removing';
  progress: string | null;
  done: Promise<ToolResult>;
}

const busy = new Map<string, Busy>();
const failed = new Map<string, string>();
/** Why none is fetched in this process, if none is (refuseDownloads). */
let refused: string | null = null;

/** Told as a download begins, moves on, ends, fails or is removed: every host in the process, at most a few times a second. */
const listeners = new Set<() => void>();
let telling: ReturnType<typeof setTimeout> | null = null;

function changed(): void {
  if (telling) return;
  telling = setTimeout(() => {
    telling = null;
    for (const fn of [...listeners]) fn();
  }, 250);
  telling.unref?.();
}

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
 * A host's downloads: what the sources registered into it declare, once each by id (components may declare the same
 * one: its id is one download for the computer). The state each is in is the process's (above).
 */
export class Downloads {
  private readonly sources = new Set<() => Downloadable[]>();

  constructor(private readonly log: (m: string) => void) {}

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
    return Promise.all(this.list().map(async (d) => ({ ...(await downloadInfo(d.download)), component: d.component })));
  }

  /** Start fetching one (or join its fetch under way); undefined for an id that is no download here. */
  fetch(id: string): Started | undefined {
    const d = this.get(id);
    return d && startDownload(d, this.log);
  }

  /** Remove what was fetched of one; undefined for an id that is no download here. */
  remove(id: string): Started | undefined {
    const d = this.get(id);
    return d && startRemove(d, this.log);
  }

  /** What to offer people for a download a render needs (0135): offered whether or not code runs here, as it runs none. */
  offer(id: string): { tool: string; label: string; downloadBytes: number } | null {
    const d = this.get(id);
    return d ? { tool: d.id, label: d.label, downloadBytes: d.downloadBytes } : null;
  }

  /** A file of one that pages may load, at `/downloads/<id>/<file>` (serveDownloadFile). */
  serve(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
    return serveDownloadFile((id) => this.get(id), req, res);
  }

  /** Told as any download changes (any host's: they are the computer's). Returns the way to stop. */
  onChanged(fn: () => void): () => void {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }
}

/** One, as the app is told about it (the tools' shape). */
async function downloadInfo(d: Download): Promise<ToolInfo> {
  const b = busy.get(d.id);
  const here = b ? null : await d.present().catch(() => null);
  return {
    id: d.id,
    label: d.label,
    description: d.description,
    version: d.version,
    downloadBytes: d.downloadBytes,
    state: b ? b.state : here ? 'ready' : 'absent',
    progress: b?.progress ?? null,
    error: failed.get(d.id) ?? null,
    size: here?.size || null,
    installedAt: here?.at || null,
    unavailable: here ? null : refusedFor(d),
    note: null,
    parts: null,
    always: true,
  };
}

/** Start downloading one (or join its download). */
function startDownload(d: Download, log: (m: string) => void): Started {
  const refusal = refusedFor(d);
  if (refusal) return { ok: false, message: refusal, done: Promise.resolve({ ok: false, message: refusal, log: '' }) };
  const under = busy.get(d.id);
  if (under?.state === 'downloading') return { ok: true, message: `Downloading ${d.label}…`, done: under.done };
  if (under) return { ok: false, message: `${d.label} is being removed.`, done: under.done };
  failed.delete(d.id);
  const entry: Busy = { state: 'downloading', progress: `Downloading ${d.label}…`, done: Promise.resolve({ ok: false, message: '', log: '' }) };
  entry.done = d.fetch({
    progress: (m) => {
      entry.progress = m;
      changed();
    },
  }).then(
    () => {
      log(`downloads: ${d.label} ${d.version} is on this computer`);
      return { ok: true, message: `${d.label} is on this computer.`, log: '' };
    },
    (e: Error) => {
      failed.set(d.id, e.message);
      log(`downloads: ${d.label}: ${e.message}`);
      return { ok: false, message: e.message, log: '' };
    },
  ).finally(() => {
    busy.delete(d.id);
    changed();
  });
  busy.set(d.id, entry);
  changed();
  return { ok: true, message: `Downloading ${d.label}…`, done: entry.done };
}

/** Remove what was fetched of one. */
function startRemove(d: Download, log: (m: string) => void): Started {
  const under = busy.get(d.id);
  if (under) return { ok: false, message: `${d.label} is being ${under.state === 'downloading' ? 'downloaded' : 'removed'}.`, done: under.done };
  const entry: Busy = { state: 'removing', progress: null, done: Promise.resolve({ ok: false, message: '', log: '' }) };
  entry.done = d.remove().then(
    () => {
      log(`downloads: ${d.label} removed from this computer`);
      return { ok: true, message: `${d.label} is removed.`, log: '' };
    },
    (e: Error) => ({ ok: false, message: e.message, log: '' }),
  ).finally(() => {
    busy.delete(d.id);
    changed();
  });
  busy.set(d.id, entry);
  changed();
  return { ok: true, message: `Removing ${d.label}…`, done: entry.done };
}

/**
 * One of a feature's downloads as its part has it (0427 §5, `ctx.download(id)`): how it stands, as the tools' list says,
 * and fetching it, joining one under way. Throws for an id the feature does not declare.
 */
export function givenDownload(f: { id: string; downloads?: Download[] }, id: string, log: (m: string) => void): GivenDownload {
  const d = f.downloads?.find((x) => x.id === id);
  if (!d) throw new Error(`The feature ${f.id} asks for a download "${id}" it does not declare (downloads: [{ id: "${id}", … }]).`);
  return {
    id,
    state: async () => {
      const i = await downloadInfo(d);
      // A download is never 'adding' (a tool's, in an environment).
      return { state: i.state as DownloadState['state'], progress: i.progress, error: i.error, unavailable: i.unavailable, bytes: d.downloadBytes };
    },
    fetch: async () => {
      const r = await startDownload(d, log).done;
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

/**
 * A file of a download that pages may load (0475: `Download.served`, kuraa.host.downloads 1.1), at
 * `/downloads/<id>/<file>`: answered where the request is for one, false where it is not (another path). Without the
 * workspace's token, as a component's page files are: only what a download says pages may load, public code. Not kept
 * by the browser without asking again: a newer version takes its place at the same address.
 */
export async function serveDownloadFile(downloads: (id: string) => Download | undefined, req: IncomingMessage, res: ServerResponse): Promise<boolean> {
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
  // Not while it is being fetched or removed: half there.
  if (!d?.served || busy.has(d.id)) return notFound();
  const path = await d.served(file).catch(() => null);
  if (!path) return notFound();
  let body: Buffer;
  try {
    body = await readFile(path);
    // eslint-disable-next-line kuraa/read-not-absent -- 404
  } catch {
    return notFound();
  }
  res.writeHead(200, { 'content-type': SERVED_TYPES[file.slice(file.lastIndexOf('.') + 1)]!, 'content-length': body.length, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' });
  res.end(req.method === 'HEAD' ? undefined : body);
  return true;
}
