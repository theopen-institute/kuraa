// What Kokoro needs before it can speak (0254), fetched when first wanted and kept once per computer, as pandoc and
// LibreOffice are (0135, 0219): its model (the export that says how long each sound lasts), its English voices, and
// the pronunciation dictionaries and rules of misaki-js (Kokoro's own pronunciation, without espeak). Each file is
// checked against sources.json; the folder is made whole under another name before it takes its own.
//
//   KURAA_KOKORO   a folder laid out as the one fetched (model_fp16.onnx, voices/, misaki/), used instead
import { createHash } from 'node:crypto';
import { createWriteStream, existsSync } from 'node:fs';
import { mkdir, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { RendererDownload } from '@kuraa/run-kit';
import sources from './sources.json' with { type: 'json' };

type Pinned = { [file: string]: { url: string; sha256: string; bytes: number } };
const K = sources.kokoro;
const pinned = K.files as Pinned;
const DONE = '.kuraa-fetched';

/** The cache folder for what Kuraa fetches when first needed (render-pandoc's, 0135). */
function cacheDir(): string {
  if (process.env.KURAA_RENDER_TOOLS) return resolve(process.env.KURAA_RENDER_TOOLS);
  const base = process.platform === 'darwin' ? join(homedir(), 'Library', 'Caches')
    : process.platform === 'win32' ? (process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'))
      : (process.env.XDG_CACHE_HOME || join(homedir(), '.cache'));
  return join(base, 'kuraa', 'render-tools');
}

const folder = () => join(cacheDir(), `kokoro-${K.revision.slice(0, 8)}-misaki-${K.misaki}`);

/** Where what Kokoro needs is on this computer, or null. */
export function kokoroDir(): string | null {
  const own = process.env.KURAA_KOKORO;
  if (own) return Object.keys(pinned).every((f) => existsSync(join(own, f))) ? resolve(own) : null;
  const dir = folder();
  return existsSync(join(dir, DONE)) ? dir : null;
}

/** What it says with: the model's revision and misaki's version. */
export const KOKORO_VERSION = `${K.revision.slice(0, 8)}+misaki-${K.misaki}`;

const downloadBytes = Object.values(pinned).reduce((n, f) => n + f.bytes, 0);
const mb = (n: number) => `${Math.round(n / 1_000_000)} MB`;

let under: Promise<void> | null = null;

/** Fetch it all (checked), saying how far it has come; one fetch at a time, whoever asks joining it. */
export function fetchKokoro(progress: (m: string) => void = () => undefined, signal?: AbortSignal): Promise<void> {
  if (kokoroDir()) return Promise.resolve();
  under ??= fill(progress, signal).finally(() => (under = null));
  return under;
}

async function fill(progress: (m: string) => void, signal?: AbortSignal): Promise<void> {
  const dir = folder();
  const tmp = `${dir}.${process.pid}.${Date.now()}.tmp`;
  await mkdir(tmp, { recursive: true });
  try {
    let got = 0;
    let said = 0;
    // The largest first: the model is most of it, and its progress the one worth watching.
    const files = Object.entries(pinned).sort((a, b) => b[1].bytes - a[1].bytes);
    for (const [name, want] of files) {
      const res = await fetch(want.url, { signal, redirect: 'follow' });
      if (!res.ok || !res.body) throw new Error(`Kokoro could not be downloaded (${name} answered ${res.status}).`);
      const hash = createHash('sha256');
      const count = new Transform({
        transform(c: Buffer, _e, done) {
          hash.update(c);
          got += c.length;
          if (Date.now() - said > 250) {
            said = Date.now();
            progress(`Downloading Kokoro: ${mb(got)} of ${mb(downloadBytes)}`);
          }
          done(null, c);
        },
      });
      const to = join(tmp, name);
      await mkdir(dirname(to), { recursive: true });
      await pipeline(Readable.fromWeb(res.body as never), count, createWriteStream(to), { signal });
      const sum = hash.digest('hex');
      if (sum !== want.sha256) throw new Error(`Kokoro was not what it should be (${name}'s checksum is ${sum}): nothing was kept.`);
    }
    await writeFile(join(tmp, DONE), 'fetched\n');
    await rm(dir, { recursive: true, force: true });
    await rename(tmp, dir);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
}

async function sizeOf(dir: string): Promise<number> {
  let n = 0;
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    n += e.isDirectory() ? await sizeOf(p) : e.isFile() ? (await stat(p)).size : 0;
  }
  return n;
}

/** How it stands on this computer: its size and when it came, or null. */
async function present(): Promise<{ size: number; at: string } | null> {
  const dir = kokoroDir();
  if (!dir) return null;
  try {
    const marker = existsSync(join(dir, DONE)) ? join(dir, DONE) : join(dir, 'model_fp16.onnx');
    return { size: await sizeOf(dir), at: (await stat(marker)).mtime.toISOString() };
  } catch {
    return null;
  }
}

/** Kokoro as a download of its voices, listed with the tools. */
export const kokoroDownload: RendererDownload = {
  id: 'kokoro',
  label: 'Kokoro',
  description: 'Natural voices that read aloud on this computer, nothing sent away: Kokoro’s model, its English voices, and misaki’s pronunciation.',
  version: KOKORO_VERSION,
  downloadBytes,
  present,
  fetch: (o) => fetchKokoro(o.progress, o.signal),
  // Never one of one's own (KURAA_KOKORO).
  remove: () => rm(folder(), { recursive: true, force: true }),
};
