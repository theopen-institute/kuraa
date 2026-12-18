// Mermaid as a download (0492): fetched when the person first asks for it, from npm's registry, checked against
// sources.json (the lockfile's own checksum for it), kept once per computer beside pandoc, Typst and DAGitty (0135,
// 0475), and served to the page from its own origin (`served`, kuraa.host.downloads 1.1), where the block renderer
// imports it. Most people never draw a diagram, so it is not carried in every copy of the app: some 5 MB of the page.
// The iPhone app, which may download no code (refuseDownloads), carries it instead (index.ts).
//
// Of Mermaid's package only its own minified ES build is kept: mermaid.esm.min.mjs and its chunks, all in one folder,
// as the host serves a download's files by name alone (the entry's imports of chunks/mermaid.esm.min/ made ./).
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { defineHost, type Download } from '@kuraa-writer/host-kit';
import sources from './sources.json' with { type: 'json' };

const M = sources.mermaid;
/** The module the page imports; its chunks beside it. */
export const MERMAID_ENTRY = 'mermaid.esm.min.mjs';
const IN_PACKAGE = 'package/dist/';
const CHUNKS = 'chunks/mermaid.esm.min/';
const DONE = '.kuraa-fetched';

/** The cache folder for what Kuraa fetches when first needed (render-pandoc's, Kokoro's and DAGitty's, 0135). */
function cacheDir(): string {
  if (process.env.KURAA_RENDER_TOOLS) return resolve(process.env.KURAA_RENDER_TOOLS);
  // An Apple device's caches; on an iPhone the app's, as its container's top is not to be written to (0812).
  const base = process.platform === 'darwin' || (process.platform as string) === 'ios' ? join(homedir(), 'Library', 'Caches')
    : process.platform === 'win32' ? (process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'))
      : (process.env.XDG_CACHE_HOME || join(homedir(), '.cache'));
  return join(base, 'kuraa', 'render-tools');
}

/** Where it is kept: one folder for each version (dev/scripts/fetch-render-tools.mjs puts a checkout's own there too). */
const folder = () => join(cacheDir(), `mermaid-${M.version}`);

/** Where Mermaid is on this computer, whole; null where it is not. */
export function mermaidFolder(): string | null {
  const f = folder();
  return existsSync(join(f, DONE)) ? f : null;
}

/**
 * Mermaid's ES build out of its package's files (by their names in the archive, `package/dist/…`), in one folder: the
 * entry and each chunk by its own name, the entry's imports of its chunks made relative to that folder. The chunks
 * import each other as ./ already.
 */
export function flatMermaid(files: Map<string, Buffer>): Map<string, Buffer> {
  const entry = files.get(IN_PACKAGE + MERMAID_ENTRY);
  if (!entry) throw new Error(`The Mermaid downloaded had no ${MERMAID_ENTRY} in it.`);
  const out = new Map<string, Buffer>([[MERMAID_ENTRY, Buffer.from(entry.toString('utf8').replaceAll(`"./${CHUNKS}`, '"./'))]]);
  for (const [name, data] of files) {
    if (!name.startsWith(IN_PACKAGE + CHUNKS) || !name.endsWith('.mjs')) continue;
    const file = name.slice(IN_PACKAGE.length + CHUNKS.length);
    if (file.includes('/')) continue;
    out.set(file, data);
  }
  return out;
}

/** The files of a tar archive (ustar, as npm packs): each regular file's name and bytes. */
export function untar(bytes: Buffer): Map<string, Buffer> {
  const files = new Map<string, Buffer>();
  let at = 0;
  while (at + 512 <= bytes.length) {
    const header = bytes.subarray(at, at + 512);
    if (header.every((b) => b === 0)) break;
    const field = (from: number, len: number) => header.subarray(from, from + len).toString('utf8').replace(/\0.*$/s, '');
    const size = parseInt(field(124, 12).trim() || '0', 8);
    const type = field(156, 1);
    const prefix = field(345, 155);
    const name = prefix ? `${prefix}/${field(0, 100)}` : field(0, 100);
    if (type === '0' || type === '') files.set(name, bytes.subarray(at + 512, at + 512 + size));
    at += 512 + Math.ceil(size / 512) * 512;
  }
  return files;
}

const mb = (n: number) => `${(n / 1_000_000).toFixed(n < 10_000_000 ? 1 : 0)} MB`;

async function fill(progress: (m: string) => void, signal?: AbortSignal): Promise<void> {
  progress('Downloading Mermaid…');
  const res = await fetch(M.url, { signal, redirect: 'follow' });
  if (!res.ok || !res.body) throw new Error(`Mermaid could not be downloaded (npm’s registry answered ${res.status}).`);
  const chunks: Uint8Array[] = [];
  let got = 0;
  let said = 0;
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    chunks.push(chunk);
    got += chunk.length;
    if (Date.now() - said > 250) {
      said = Date.now();
      progress(`Downloading Mermaid: ${mb(got)} of ${mb(M.bytes)}`);
    }
  }
  const body = Buffer.concat(chunks);
  if (createHash('sha512').update(body).digest('base64') !== M.sha512) throw new Error('Mermaid was not what it should be (its checksum differs): nothing was kept.');
  progress('Unpacking Mermaid…');
  const flat = flatMermaid(untar(gunzipSync(body)));
  // Whole before it takes its name: never half of it served.
  const to = folder();
  const tmp = `${to}.${process.pid}.${Date.now()}.tmp`;
  await mkdir(tmp, { recursive: true });
  try {
    for (const [name, data] of flat) await writeFile(join(tmp, name), data);
    await writeFile(join(tmp, DONE), 'fetched\n');
    await rm(to, { recursive: true, force: true });
    await rename(tmp, to);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
}

let under: Promise<void> | null = null;

/** Mermaid, as Settings › Components lists it and the block renderer needs it. */
export const mermaidDownload: Download = {
  id: 'mermaid',
  label: 'Mermaid',
  description: 'Mermaid (MIT), which draws diagrams written as text in documents: flowcharts, sequences, timelines and more. Downloaded from npm’s registry.',
  version: M.version,
  downloadBytes: M.bytes,
  async present() {
    const f = mermaidFolder();
    if (!f) return null;
    try {
      let size = 0;
      for (const name of await readdir(f)) size += (await stat(join(f, name))).size;
      return { size, at: (await stat(join(f, DONE))).mtime.toISOString() };
    } catch {
      return null;
    }
  },
  // One fetch at a time, whoever asks joining it.
  fetch(f) {
    if (mermaidFolder()) return Promise.resolve();
    under ??= fill(f.progress, f.signal).finally(() => (under = null));
    return under;
  },
  remove: () => rm(folder(), { recursive: true, force: true }),
  // Its modules, which the page imports: the entry and its chunks, by name.
  served: async (file) => {
    const f = mermaidFolder();
    if (!f || basename(file) !== file || !file.endsWith('.mjs')) return null;
    const path = join(f, file);
    return existsSync(path) ? path : null;
  },
};

/** Its host half: nothing but the download, which the person fetches from a block (or Settings › Components). */
export const mermaidHost = defineHost({
  id: 'blocks-mermaid',
  downloads: [mermaidDownload],
});

export default mermaidHost;
