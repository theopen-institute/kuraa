// What renderers fetch when first needed (decision 0135: pandoc, Typst; feature-kit's
// Download), as the host offers them: listed with the tools (tools.ts),
// downloaded and removed through the same routes, and offered to people when a
// render needs one. Unlike the tools, they run in the host and no code of
// anyone's runs with them, so they are downloadable whether or not code runs
// here. Kept once per computer: one download (or removal) of each at a time, for
// every host in this process, whoever asks for one under way joining it.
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

/**
 * None fetched in this process, each saying why: a phone's (0221's step 8), as the App Store takes no app that fetches
 * code to run (its rule 2.5.2), and pandoc's, Typst's and LibreOffice's WebAssembly and ONNX Runtime are code.
 */
export function refuseDownloads(why: string): void {
  refused = why;
}

/** One, as the app is told about it (the tools' shape). */
export async function downloadInfo(d: Download): Promise<ToolInfo> {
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
    unavailable: here ? null : refused,
    note: null,
    parts: null,
    always: true,
  };
}

/** Start downloading one (or join its download). */
export function startDownload(d: Download, log: (m: string) => void): { ok: boolean; message: string; done: Promise<ToolResult> } {
  if (refused) return { ok: false, message: refused, done: Promise.resolve({ ok: false, message: refused, log: '' }) };
  const under = busy.get(d.id);
  if (under?.state === 'downloading') return { ok: true, message: `Downloading ${d.label}…`, done: under.done };
  if (under) return { ok: false, message: `${d.label} is being removed.`, done: under.done };
  failed.delete(d.id);
  const entry: Busy = { state: 'downloading', progress: `Downloading ${d.label}…`, done: Promise.resolve({ ok: false, message: '', log: '' }) };
  entry.done = d.fetch({ progress: (m) => (entry.progress = m) }).then(
    () => {
      log(`downloads: ${d.label} ${d.version} is on this computer`);
      return { ok: true, message: `${d.label} is on this computer.`, log: '' };
    },
    (e: Error) => {
      failed.set(d.id, e.message);
      log(`downloads: ${d.label}: ${e.message}`);
      return { ok: false, message: e.message, log: '' };
    },
  ).finally(() => busy.delete(d.id));
  busy.set(d.id, entry);
  return { ok: true, message: `Downloading ${d.label}…`, done: entry.done };
}

/** Remove what was fetched of one. */
export function startRemove(d: Download, log: (m: string) => void): { ok: boolean; message: string; done: Promise<ToolResult> } {
  const under = busy.get(d.id);
  if (under) return { ok: false, message: `${d.label} is being ${under.state === 'downloading' ? 'downloaded' : 'removed'}.`, done: under.done };
  const entry: Busy = { state: 'removing', progress: null, done: Promise.resolve({ ok: false, message: '', log: '' }) };
  entry.done = d.remove().then(
    () => {
      log(`downloads: ${d.label} removed from this computer`);
      return { ok: true, message: `${d.label} is removed.`, log: '' };
    },
    (e: Error) => ({ ok: false, message: e.message, log: '' }),
  ).finally(() => busy.delete(d.id));
  busy.set(d.id, entry);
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
  } catch {
    return notFound();
  }
  res.writeHead(200, { 'content-type': SERVED_TYPES[file.slice(file.lastIndexOf('.') + 1)]!, 'content-length': body.length, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' });
  res.end(req.method === 'HEAD' ? undefined : body);
  return true;
}
