// What Kokoro needs before it can speak (0254), fetched when first wanted and kept once per computer, as pandoc and
// LibreOffice are (0135, 0219). Each file is checked against sources.json; a folder is made whole under another name
// before it takes its own. Two downloads:
//
// - Kokoro: its model (the export that says how long each sound lasts), its English voices, and the pronunciation
//   dictionaries and rules of misaki-js (Kokoro's own pronunciation, no espeak).
// - Its other languages (French, Spanish, Italian, Brazilian Portuguese, Hindi): their voices, and espeak-ng, which
//   pronounces them (GPL-3.0: fetched on its own, at the person's asking, and run in a process of its own).
//
// And in the desktop app, ONNX Runtime, which runs the model (0271): its binding and library for this platform, signed
// by Kuraa (a Mac's Node loads no library of another team's) and published as a release of Kuraa's own
// (build/onnxruntime-release.mjs), each file Brotli-compressed. Elsewhere onnxruntime-node has its own beside it.
//
//   KURAA_KOKORO             a folder laid out as Kokoro's (model_q8f16.onnx, voices/, misaki/), used instead
//   KURAA_KOKORO_LANGUAGES   a folder laid out as its other languages' (voices/, espeak/), used instead
//   KURAA_ONNXRUNTIME        a folder of ONNX Runtime's binding and library for this platform, used instead
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { createWriteStream, existsSync } from 'node:fs';
import { mkdir, open, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createBrotliDecompress } from 'node:zlib';
import type { Download } from '@kuraa-writer/host-kit';
import sources from './sources.json' with { type: 'json' };

/** Each file: where it is, its sha256 and size as fetched; Brotli-compressed where its address ends in .br, unpacked as it comes. */
type Pinned = { [file: string]: { url: string; sha256: string; bytes: number } };
const DONE = '.kuraa-fetched';

/** The cache folder for what Kuraa fetches when first needed (render-pandoc's, 0135). */
function cacheDir(): string {
  if (process.env.KURAA_RENDER_TOOLS) return resolve(process.env.KURAA_RENDER_TOOLS);
  // An Apple device's caches; on an iPhone the app's (its container's top is not to be written to: 0812), which iOS may
  // empty when its storage runs short, and Kokoro is fetched again.
  const base = process.platform === 'darwin' || (process.platform as string) === 'ios' ? join(homedir(), 'Library', 'Caches')
    : process.platform === 'win32' ? (process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'))
      : (process.env.XDG_CACHE_HOME || join(homedir(), '.cache'));
  return join(base, 'kuraa', 'render-tools');
}

const mb = (n: number) => `${Math.round(n / 1_000_000)} MB`;

async function sizeOf(dir: string): Promise<number> {
  let n = 0;
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    n += e.isDirectory() ? await sizeOf(p) : e.isFile() ? (await stat(p)).size : 0;
  }
  return n;
}

/** A set of pinned files, fetched into a folder of its own: where it is, and it as a download. */
function pinnedFolder(o: { id: string; label: string; description: string; version: string; folder: string; files: Pinned; own: string; data?: boolean; replaces?: string }): { dir(): string | null; download: Download } {
  const folder = () => join(cacheDir(), o.folder);
  const dir = (): string | null => {
    const own = process.env[o.own];
    if (own) return Object.keys(o.files).every((f) => existsSync(join(own, f))) ? resolve(own) : null;
    return existsSync(join(folder(), DONE)) ? folder() : null;
  };
  const total = Object.values(o.files).reduce((n, f) => n + f.bytes, 0);
  let under: Promise<void> | null = null;

  async function fill(progress: (m: string) => void, signal?: AbortSignal): Promise<void> {
    const to = folder();
    const tmp = `${to}.${process.pid}.${Date.now()}.tmp`;
    await mkdir(tmp, { recursive: true });
    try {
      let got = 0;
      let said = 0;
      // The largest first: its progress the one worth watching.
      for (const [name, want] of Object.entries(o.files).sort((a, b) => b[1].bytes - a[1].bytes)) {
        const res = await fetch(want.url, { signal, redirect: 'follow' });
        if (!res.ok || !res.body) throw new Error(`${o.label} could not be downloaded (${name} answered ${res.status}).`);
        const hash = createHash('sha256');
        const counted = (c: Uint8Array) => {
          hash.update(c);
          got += c.length;
          if (Date.now() - said > 250) {
            said = Date.now();
            progress(`Downloading ${o.label}: ${mb(got)} of ${mb(total)}`);
          }
        };
        const file = join(tmp, name);
        await mkdir(dirname(file), { recursive: true });
        if (want.url.endsWith('.br')) {
          // Unpacked as it comes (the desktop app's ONNX Runtime, under Node).
          const count = new Transform({
            transform(c: Buffer, _e, done) {
              counted(c);
              done(null, c);
            },
          });
          await pipeline(Readable.fromWeb(res.body as never), count, createBrotliDecompress(), createWriteStream(file), { signal });
        } else {
          // Written as it comes, by the body's reader and a file handle: under Bare too (an iPhone's host, 0812), whose
          // fetch's body and Node's pipeline do not meet.
          const reader = res.body.getReader();
          const out = await open(file, 'w');
          try {
            for (;;) {
              const { done, value } = await reader.read();
              if (done) break;
              counted(value);
              await out.write(Buffer.from(value.buffer, value.byteOffset, value.byteLength));
            }
          } finally {
            await out.close();
          }
        }
        const sum = hash.digest('hex');
        if (sum !== want.sha256) throw new Error(`${o.label} was not what it should be (${name}'s checksum is ${sum}): nothing was kept.`);
      }
      await writeFile(join(tmp, DONE), 'fetched\n');
      await rm(to, { recursive: true, force: true });
      await rename(tmp, to);
      if (o.replaces) await rm(join(cacheDir(), o.replaces), { recursive: true, force: true });
    } finally {
      await rm(tmp, { recursive: true, force: true });
    }
  }

  const download: Download = {
    id: o.id,
    label: o.label,
    description: o.description,
    version: o.version,
    downloadBytes: total,
    ...(o.data ? { data: true } : {}),
    async present() {
      const d = dir();
      if (!d) return null;
      try {
        const marker = existsSync(join(d, DONE)) ? join(d, DONE) : d;
        return { size: await sizeOf(d), at: (await stat(marker)).mtime.toISOString() };
      } catch {
        return null;
      }
    },
    // One fetch at a time, whoever asks joining it.
    fetch(f) {
      if (dir()) return Promise.resolve();
      under ??= fill(f.progress, f.signal).finally(() => (under = null));
      return under;
    },
    // Never one of one's own (its variable's).
    remove: () => rm(folder(), { recursive: true, force: true }),
  };
  return { dir, download };
}

const K = sources.kokoro;
const L = sources.languages;
const R = sources.onnxruntime;

/** This platform, as onnxruntime-node names its builds: darwin-arm64, win32-x64, … */
export const RUNTIME_PLATFORM = `${process.platform}-${process.arch}`;

/**
 * Whether this host fetches ONNX Runtime with Kokoro rather than finding onnxruntime-node's own beside it: the desktop
 * app's host, whose bundle (stage.mjs) sets it where the release of Kuraa's own has this platform's (0271).
 */
export const runtimeFetched = (): boolean => process.env.KURAA_ONNXRUNTIME_FETCHED === '1';

/** This platform's runtime files as the release of Kuraa's own has them, or null: none for this platform, or not yet pinned. */
export function runtimeFiles(platform = RUNTIME_PLATFORM): Pinned | null {
  const files = (R.platforms as Record<string, Record<string, { sha256: string; bytes: number; size: number }>>)[platform];
  if (!files || !Object.keys(files).length) return null;
  return Object.fromEntries(
    Object.entries(files).map(([name, f]) => [name, { url: `https://github.com/theopen-institute/kuraa/releases/download/${R.release}/onnxruntime-${R.version}-${platform}-${name}.br`, sha256: f.sha256, bytes: f.bytes }]),
  );
}

/** What it says with: the model's revision, its export, and misaki's version. */
export const KOKORO_VERSION = `${K.revision.slice(0, 8)}+q8f16+misaki-${K.misaki}`;
/** What Kokoro says with where the 16-bit model is chosen (0881): a passage kept from the 8-bit is not reused. */
export const KOKORO_16_VERSION = `${K.revision.slice(0, 8)}+fp16+misaki-${K.misaki}`;
/** What its other languages say with: the model's revision and espeak's version. */
export const LANGUAGES_VERSION = `${K.revision.slice(0, 8)}+espeak-${L.espeak}`;

/**
 * Whether the device's app runs the model (0812), not ONNX Runtime in the host: where onnxruntime-node has no build, an
 * iPhone's. Its other languages are not offered there: espeak runs in a process of its own, and an iPhone's host starts
 * none.
 */
export const RUN_BY_THE_APP = (process.platform as string) === 'ios';
/**
 * The model, everywhere: its 8-bit export (q8f16), of the same voices to the ear as fp16 (the owner, 0812), half its size
 * to fetch, faster (on a phone's one core three times), and on two or four threads never NaN over 300 sentences where
 * fp16 on four was NaN for a tenth (silence).
 */
export const MODEL = 'model_q8f16.onnx';
/**
 * The 16-bit model (0881), a computer's by choice (read aloud's settings, kept for the device): fuller to the ear,
 * twice the download, about twice as long to render, and given as NaN for some passages by the number of threads
 * (speak.ts's THREADS), said again on another. Fetched on its own, beside the 8-bit one, which stays the default and
 * an iPhone's only (0812: fp16 cannot keep up there under iOS's limit).
 */
export const MODEL_16 = 'model_fp16.onnx';

const kokoro = pinnedFolder({
  id: 'kokoro',
  label: 'Kokoro',
  description: 'Kokoro’s model and English voices, which read aloud on this computer: nothing is sent away.',
  version: KOKORO_VERSION,
  folder: `kokoro-${K.revision.slice(0, 8)}-misaki-${K.misaki}-q8f16`,
  files: K.files as Pinned,
  own: 'KURAA_KOKORO',
  // TRANSITION(0812, until 0.33): the folder of fp16 a computer fetched before, 200 MB, removed once this one is here.
  replaces: `kokoro-${K.revision.slice(0, 8)}-misaki-${K.misaki}`,
  // Data alone (the model, its voices, misaki's dictionaries and weights), which an iPhone app may fetch (0812); its
  // other languages carry espeak, a program, and ONNX Runtime is code.
  data: true,
});

const K16 = sources.kokoro16;
/** The 16-bit model alone (0881): its voices and misaki are the 8-bit download's, which it needs too. */
const kokoro16 = pinnedFolder({
  id: 'kokoro-16-bit',
  label: 'Kokoro, 16-bit',
  description: 'Kokoro’s 16-bit model, fuller to the ear: read aloud fetches it when you choose it in its settings.',
  version: `${K.revision.slice(0, 8)}+fp16`,
  folder: `kokoro-${K.revision.slice(0, 8)}-fp16`,
  files: K16.files as Pinned,
  own: 'KURAA_KOKORO_16',
  data: true,
});

const languages = pinnedFolder({
  id: 'kokoro-languages',
  label: 'Kokoro’s other languages',
  description: 'Kokoro’s French, Spanish, Italian, Brazilian Portuguese and Hindi voices, with espeak-ng (GPL-3.0) for pronunciation.',
  version: LANGUAGES_VERSION,
  folder: `kokoro-languages-${K.revision.slice(0, 8)}-espeak-${L.espeak}`,
  files: L.files as Pinned,
  own: 'KURAA_KOKORO_LANGUAGES',
});

const runtimePinned = runtimeFiles();
const runtime = runtimePinned
  ? pinnedFolder({
      id: 'onnxruntime',
      label: 'ONNX Runtime',
      description: 'Runs Kokoro’s model on this computer (Microsoft, MIT licence).',
      version: R.version,
      folder: `onnxruntime-${R.version}-${RUNTIME_PLATFORM}`,
      files: runtimePinned,
      own: 'KURAA_ONNXRUNTIME',
    })
  : null;

/** Where ONNX Runtime fetched for Kokoro is on this computer (or KURAA_ONNXRUNTIME's), or null. */
export const runtimeDir = (): string | null => runtime?.dir() ?? (process.env.KURAA_ONNXRUNTIME ? resolve(process.env.KURAA_ONNXRUNTIME) : null);
/** ONNX Runtime as a download, where this host fetches it and there is one for this platform; else none. */
export const runtimeDownloads = (): Download[] => (runtimeFetched() && runtime ? [runtime.download] : []);

/** Where what Kokoro needs is on this computer, or null. */
export const kokoroDir = kokoro.dir;
export const kokoroDownload = kokoro.download;
/** Where the 16-bit model is on this computer (or KURAA_KOKORO_16's folder), or null. */
export const kokoro16Dir = kokoro16.dir;
export const kokoro16Download = kokoro16.download;
/** Where what its other languages need is on this computer, or null. */
export const languagesDir = languages.dir;
export const languagesDownload = languages.download;
