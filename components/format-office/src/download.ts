// LibreOffice, fetched when first needed (decision 0219), as pandoc and Typst are (0135): the files the LibreOffice
// workflow published (build/build-libreoffice.mjs), each checked against sources.json and unpacked (Brotli), kept
// once per computer in the cache, in a folder made whole under another name before it takes its own.
//
//   KURAA_LIBREOFFICE   a folder of soffice.js, soffice.wasm, soffice.data and soffice.data.js.metadata
//                       (a build of one's own), used instead
import { createHash } from 'node:crypto';
import { createWriteStream, existsSync } from 'node:fs';
import { mkdir, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createBrotliDecompress } from 'node:zlib';
import type { FormatDownload } from '@kuraa-writer/format-kit/host';
import sources from './sources.json' with { type: 'json' };

const LO = sources.libreoffice;
/** Where the LibreOffice workflow published it. */
const BASE = `https://github.com/theopen-institute/kuraa/releases/download/${LO.release}/`;
/** What the engine loads, each published Brotli-compressed (`<name>.br`). */
export const FILES = ['soffice.js', 'soffice.wasm', 'soffice.data', 'soffice.data.js.metadata'];
const DONE = '.kuraa-fetched';

type Pinned = { [file: string]: { sha256: string; bytes: number; size: number } };
const pinned = LO.files as Pinned;

/** The cache folder for what Kuraa fetches when first needed (render-pandoc's, 0135). */
function cacheDir(): string {
  if (process.env.KURAA_RENDER_TOOLS) return resolve(process.env.KURAA_RENDER_TOOLS);
  // An Apple device's caches; on an iPhone the app's, as its container's top is not to be written to (0812).
  const base = process.platform === 'darwin' || (process.platform as string) === 'ios' ? join(homedir(), 'Library', 'Caches')
    : process.platform === 'win32' ? (process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'))
      : (process.env.XDG_CACHE_HOME || join(homedir(), '.cache'));
  return join(base, 'kuraa', 'render-tools');
}

const folder = () => join(cacheDir(), `libreoffice-${LO.version}`);

/** Where the fonts fetched for LibreOffice are kept (fonts.ts), beside it, whichever version it is. */
export const fontsDir = () => join(cacheDir(), 'fonts');

/** Where LibreOffice is on this computer, or null. */
export function libreofficeDir(): string | null {
  const own = process.env.KURAA_LIBREOFFICE;
  if (own) return FILES.every((f) => existsSync(join(own, f))) ? resolve(own) : null;
  const dir = folder();
  return existsSync(join(dir, DONE)) ? dir : null;
}

/** Roughly how much is downloaded. */
export function downloadBytes(): number {
  const listed = Object.values(pinned).reduce((n, f) => n + f.bytes, 0);
  return listed || 50_000_000;
}

const mb = (n: number) => `${Math.round(n / 1_000_000)} MB`;

let under: Promise<void> | null = null;
let progressNow: string | null = null;

/** Fetch it (checked), saying how far it has come; one fetch at a time, whoever asks joining it. */
export function fetchLibreoffice(progress: (m: string) => void = () => undefined, signal?: AbortSignal): Promise<void> {
  if (libreofficeDir()) return Promise.resolve();
  const say = (m: string) => {
    progressNow = m;
    progress(m);
  };
  under ??= fill(say, signal).finally(() => {
    under = null;
    progressNow = null;
  });
  return under;
}

/** How a fetch under way stands, in plain words; null when none is. */
export function fetchProgress(): string | null {
  return under ? progressNow ?? 'Downloading LibreOffice…' : null;
}

async function fill(progress: (m: string) => void, signal?: AbortSignal): Promise<void> {
  const missing = FILES.filter((f) => !pinned[`${f}.br`]);
  if (missing.length) throw new Error(`This version of Kuraa does not know LibreOffice ${LO.version}'s checksums yet, so it cannot download it.`);
  const dir = folder();
  const tmp = `${dir}.${process.pid}.${Date.now()}.tmp`;
  await mkdir(tmp, { recursive: true });
  try {
    const total = FILES.reduce((n, f) => n + pinned[`${f}.br`]!.bytes, 0);
    let got = 0;
    for (const f of FILES) {
      const name = `${f}.br`;
      const want = pinned[name]!;
      const res = await fetch(BASE + name, { signal, redirect: 'follow' });
      if (!res.ok || !res.body) throw new Error(`LibreOffice could not be downloaded (${name} answered ${res.status}).`);
      const hash = createHash('sha256');
      let said = 0;
      const count = new Transform({
        transform(c: Buffer, _e, done) {
          hash.update(c);
          got += c.length;
          if (Date.now() - said > 250) {
            said = Date.now();
            progress(`Downloading LibreOffice: ${mb(got)} of ${mb(total)}`);
          }
          done(null, c);
        },
      });
      await pipeline(Readable.fromWeb(res.body as never), count, createBrotliDecompress(), createWriteStream(join(tmp, f)), { signal });
      const sum = hash.digest('hex');
      if (sum !== want.sha256) throw new Error(`LibreOffice was not what it should be (${name}'s checksum is ${sum}): nothing was kept.`);
    }
    progress('Unpacking LibreOffice…');
    await writeFile(join(tmp, DONE), 'fetched\n');
    // Another process fetched it meanwhile (a server's people each have a process of their own, 0795; the app and the
    // command line): theirs kept, which one of them may be loading from now, and this one dropped (`finally`).
    if (existsSync(join(dir, DONE))) return;
    await rm(dir, { recursive: true, force: true });
    await rename(tmp, dir);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
}

/** How it stands on this computer: its size and when it came, or null. */
async function present(): Promise<{ size: number; at: string } | null> {
  const dir = libreofficeDir();
  if (!dir) return null;
  try {
    let size = 0;
    for (const f of await readdir(dir, { withFileTypes: true })) if (f.isFile()) size += (await stat(join(dir, f.name))).size;
    const at = existsSync(join(dir, DONE)) ? (await stat(join(dir, DONE))).mtime : (await stat(join(dir, 'soffice.wasm'))).mtime;
    return { size, at: at.toISOString() };
  } catch {
    return null;
  }
}

/** LibreOffice as a download of the office format's service, listed with the tools. */
export const libreofficeDownload: FormatDownload = {
  id: 'libreoffice',
  label: 'LibreOffice',
  description: 'Opens and edits Office and OpenDocument files on this computer.',
  version: LO.version,
  downloadBytes: downloadBytes(),
  present,
  fetch: (o) => fetchLibreoffice(o.progress, o.signal),
  // Never one of one's own (KURAA_LIBREOFFICE).
  remove: () => rm(folder(), { recursive: true, force: true }),
};
