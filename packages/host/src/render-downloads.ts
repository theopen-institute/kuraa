// What renderers fetch when first needed (decision 0135: pandoc, Typst; run-kit's
// RendererDownload), as the host offers them: listed with the tools (tools.ts),
// downloaded and removed through the same routes, and offered to people when a
// render needs one. Unlike the tools, they run in the host and no code of
// anyone's runs with them, so they are downloadable whether or not code runs
// here. Kept once per computer: one download (or removal) of each at a time, for
// every host in this process, whoever asks for one under way joining it.
import type { DownloadState, GivenDownload } from '@kuraa-writer/feature-kit';
import type { RendererDownload } from '@kuraa-writer/run-kit';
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
export async function downloadInfo(d: RendererDownload): Promise<ToolInfo> {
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
export function startDownload(d: RendererDownload, log: (m: string) => void): { ok: boolean; message: string; done: Promise<ToolResult> } {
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
export function startRemove(d: RendererDownload, log: (m: string) => void): { ok: boolean; message: string; done: Promise<ToolResult> } {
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
export function givenDownload(f: { id: string; downloads?: RendererDownload[] }, id: string, log: (m: string) => void): GivenDownload {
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
