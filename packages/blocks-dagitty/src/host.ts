// DAGitty's library as a download (0475): fetched at the person's asking, checked against sources.json, kept once per
// computer beside pandoc and Kokoro (0135), and served to the page from its own origin (`served`, kuraa.host.downloads
// 1.1), where the block renderer loads it as a script. It is GPL-2.0-or-later: Kuraa
// never carries it, the person's computer fetches it from DAGitty's own repository, as espeak-ng is fetched (0254).
//
//   KURAA_DAGITTY   a dagitty.js on this computer, used instead (its folder's dagitty.js)
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { defineHost, type Download } from '@kuraa-writer/host-kit';
import sources from './sources.json' with { type: 'json' };

const D = sources.dagitty;
const FILE = 'dagitty.js';
const PINNED = D.files[FILE];

/** The cache folder for what Kuraa fetches when first needed (render-pandoc's and Kokoro's, 0135). */
function cacheDir(): string {
  if (process.env.KURAA_RENDER_TOOLS) return resolve(process.env.KURAA_RENDER_TOOLS);
  // An Apple device's caches; on an iPhone the app's, as its container's top is not to be written to (0812).
  const base = process.platform === 'darwin' || (process.platform as string) === 'ios' ? join(homedir(), 'Library', 'Caches')
    : process.platform === 'win32' ? (process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'))
      : (process.env.XDG_CACHE_HOME || join(homedir(), '.cache'));
  return join(base, 'kuraa', 'render-tools');
}

/** Its version, as Settings › Components shows it: DAGitty's, and the commit it was taken at. */
export const DAGITTY_VERSION = `${D.version}+${D.commit.slice(0, 8)}`;

const folder = () => join(cacheDir(), `dagitty-${D.commit.slice(0, 8)}`);

/** Where the library is on this computer: KURAA_DAGITTY's, else the one fetched; null where neither is. */
export function dagittyFile(): string | null {
  const own = process.env.KURAA_DAGITTY;
  if (own) return existsSync(resolve(own)) ? resolve(own) : null;
  const f = join(folder(), FILE);
  return existsSync(f) ? f : null;
}

let under: Promise<void> | null = null;

async function fill(progress: (m: string) => void, signal?: AbortSignal): Promise<void> {
  progress('Downloading DAGitty…');
  const res = await fetch(PINNED.url, { signal, redirect: 'follow' });
  if (!res.ok) throw new Error(`DAGitty could not be downloaded (its repository answered ${res.status}).`);
  const body = Buffer.from(await res.arrayBuffer());
  const sum = createHash('sha256').update(body).digest('hex');
  if (sum !== PINNED.sha256) throw new Error(`DAGitty was not what it should be (its checksum is ${sum}): nothing was kept.`);
  const to = folder();
  await mkdir(to, { recursive: true });
  // Whole before it takes its name: never half a file served.
  const tmp = join(to, `${FILE}.${process.pid}.${Date.now()}.tmp`);
  try {
    await writeFile(tmp, body);
    await rename(tmp, join(to, FILE));
  } finally {
    await rm(tmp, { force: true });
  }
}

/** DAGitty's library, as Settings › Components lists it and the block renderer needs it. */
export const dagittyDownload: Download = {
  id: 'dagitty',
  label: 'DAGitty',
  description: 'DAGitty’s library (GPL), which draws causal diagrams in documents and lets you change them there. Downloaded from DAGitty’s own repository.',
  version: DAGITTY_VERSION,
  downloadBytes: PINNED.bytes,
  async present() {
    const f = dagittyFile();
    if (!f) return null;
    try {
      const s = await stat(f);
      return { size: s.size, at: s.mtime.toISOString() };
    } catch {
      return null;
    }
  },
  // One fetch at a time, whoever asks joining it.
  fetch(f) {
    if (dagittyFile()) return Promise.resolve();
    under ??= fill(f.progress, f.signal).finally(() => (under = null));
    return under;
  },
  // Never one of one's own (KURAA_DAGITTY's).
  remove: () => rm(folder(), { recursive: true, force: true }),
  // The one file pages load: the library, as a script.
  served: async (file) => (file === FILE ? dagittyFile() : null),
};

/** Its host half: nothing but the download, which the person fetches from the block (or Settings › Components). */
export const dagittyHost = defineHost({
  id: 'blocks-dagitty',
  downloads: [dagittyDownload],
});

export default dagittyHost;
