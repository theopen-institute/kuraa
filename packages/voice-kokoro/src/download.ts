// What Kokoro needs before it can speak (0254), fetched when first wanted and kept once per computer, as pandoc and
// LibreOffice are (0135, 0219). Each file is checked against sources.json; a folder is made whole under another name
// before it takes its own. Two downloads:
//
// - Kokoro: its model (the export that says how long each sound lasts), its English voices, and the pronunciation
//   dictionaries and rules of misaki-js (Kokoro's own pronunciation, no espeak).
// - Its other languages (French, Spanish, Italian, Brazilian Portuguese, Hindi): their voices, and espeak-ng, which
//   pronounces them (GPL-3.0: fetched on its own, at the person's asking, and run in a process of its own).
//
//   KURAA_KOKORO             a folder laid out as Kokoro's (model_fp16.onnx, voices/, misaki/), used instead
//   KURAA_KOKORO_LANGUAGES   a folder laid out as its other languages' (voices/, espeak/), used instead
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
const DONE = '.kuraa-fetched';

/** The cache folder for what Kuraa fetches when first needed (render-pandoc's, 0135). */
function cacheDir(): string {
  if (process.env.KURAA_RENDER_TOOLS) return resolve(process.env.KURAA_RENDER_TOOLS);
  const base = process.platform === 'darwin' ? join(homedir(), 'Library', 'Caches')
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
function pinnedFolder(o: { id: string; label: string; description: string; version: string; folder: string; files: Pinned; own: string }): { dir(): string | null; download: RendererDownload } {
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
        const count = new Transform({
          transform(c: Buffer, _e, done) {
            hash.update(c);
            got += c.length;
            if (Date.now() - said > 250) {
              said = Date.now();
              progress(`Downloading ${o.label}: ${mb(got)} of ${mb(total)}`);
            }
            done(null, c);
          },
        });
        const file = join(tmp, name);
        await mkdir(dirname(file), { recursive: true });
        await pipeline(Readable.fromWeb(res.body as never), count, createWriteStream(file), { signal });
        const sum = hash.digest('hex');
        if (sum !== want.sha256) throw new Error(`${o.label} was not what it should be (${name}'s checksum is ${sum}): nothing was kept.`);
      }
      await writeFile(join(tmp, DONE), 'fetched\n');
      await rm(to, { recursive: true, force: true });
      await rename(tmp, to);
    } finally {
      await rm(tmp, { recursive: true, force: true });
    }
  }

  const download: RendererDownload = {
    id: o.id,
    label: o.label,
    description: o.description,
    version: o.version,
    downloadBytes: total,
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

/** What it says with: the model's revision and misaki's version. */
export const KOKORO_VERSION = `${K.revision.slice(0, 8)}+misaki-${K.misaki}`;
/** What its other languages say with: the model's revision and espeak's version. */
export const LANGUAGES_VERSION = `${K.revision.slice(0, 8)}+espeak-${L.espeak}`;

const kokoro = pinnedFolder({
  id: 'kokoro',
  label: 'Kokoro',
  description: 'Natural voices that read aloud on this computer, nothing sent away: Kokoro’s model, its English voices, and misaki’s pronunciation.',
  version: KOKORO_VERSION,
  folder: `kokoro-${K.revision.slice(0, 8)}-misaki-${K.misaki}`,
  files: K.files as Pinned,
  own: 'KURAA_KOKORO',
});

const languages = pinnedFolder({
  id: 'kokoro-languages',
  label: 'Kokoro’s other languages',
  description: 'Kokoro’s voices in French, Spanish, Italian, Brazilian Portuguese and Hindi, pronounced by espeak-ng (GPL-3.0, fetched on its own).',
  version: LANGUAGES_VERSION,
  folder: `kokoro-languages-${K.revision.slice(0, 8)}-espeak-${L.espeak}`,
  files: L.files as Pinned,
  own: 'KURAA_KOKORO_LANGUAGES',
});

/** Where what Kokoro needs is on this computer, or null. */
export const kokoroDir = kokoro.dir;
export const kokoroDownload = kokoro.download;
/** Where what its other languages need is on this computer, or null. */
export const languagesDir = languages.dir;
export const languagesDownload = languages.download;
