// Fetching what renders Markdown without Podman when it is first needed
// (decision 0135), rather than shipping it with every copy of the app: pandoc's
// WebAssembly build, and Typst's (typst.ts's module and glue) with the fonts it
// comes with. Each comes from where sources.json says, checked against its
// checksum there, and is kept once per computer in the cache folder where.ts
// looks (the same place dev/scripts/fetch-render-tools.mjs puts them in a checkout).
// A folder is made whole before it takes its name: a fetch cut short leaves
// nothing half there.
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { unzipSync } from 'fflate';
import sources from './sources.json' with { type: 'json' };
import { cacheDir } from './where.js';

/** The folders, in the cache, each is kept in. */
export const FOLDERS = {
  pandoc: `pandoc-${sources.pandoc.version}`,
  typst: `typst-ts-${sources.typst.version}`,
  fonts: `typst-fonts-${sources.fonts.tag}`,
  faces: `pdf-faces-${sources.faces.version}`,
};
const DONE = '.kuraa-fetched';

export { sources };

type Progress = (message: string) => void;

const mb = (n: number) => `${(n / 1_000_000).toFixed(n < 10_000_000 ? 1 : 0)} MB`;

/** A file from the network, checked, saying how far it has come. */
async function download(url: string, check: { sha256?: string; sha512?: string }, label: string, progress: Progress, signal?: AbortSignal): Promise<Buffer> {
  const res = await fetch(url, { signal, redirect: 'follow' });
  if (!res.ok || !res.body) throw new Error(`${label} could not be downloaded (${url} answered ${res.status}).`);
  const total = Number(res.headers.get('content-length')) || 0;
  const chunks: Uint8Array[] = [];
  let got = 0;
  let said = 0;
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    chunks.push(chunk);
    got += chunk.length;
    if (Date.now() - said > 250) {
      said = Date.now();
      progress(total ? `Downloading ${label}: ${mb(got)} of ${mb(total)}` : `Downloading ${label}: ${mb(got)}`);
    }
  }
  const bytes = Buffer.concat(chunks);
  if (check.sha256) {
    const sum = createHash('sha256').update(bytes).digest('hex');
    if (sum !== check.sha256) throw new Error(`${label} did not download correctly (checksum ${sum}). Try again.`);
  }
  if (check.sha512) {
    const sum = createHash('sha512').update(bytes).digest('base64');
    if (sum !== check.sha512) throw new Error(`${label} did not download correctly. Try again.`);
  }
  return bytes;
}

/** Make a folder of the cache whole, under another name, then give it its own. */
async function fill(name: string, make: (dir: string) => Promise<void>): Promise<string> {
  const dir = join(cacheDir(), name);
  if (existsSync(join(dir, DONE))) return dir;
  const tmp = `${dir}.${process.pid}.${Date.now()}.tmp`;
  await mkdir(tmp, { recursive: true });
  try {
    await make(tmp);
    await writeFile(join(tmp, DONE), 'fetched\n');
    await rm(dir, { recursive: true, force: true });
    await rename(tmp, dir);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
  return dir;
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

/** pandoc.wasm, with its licence. */
export async function fetchPandoc(progress: Progress = () => undefined, signal?: AbortSignal): Promise<string> {
  return fill(FOLDERS.pandoc, async (tmp) => {
    const zip = await download(sources.pandoc.url, { sha256: sources.pandoc.sha256 }, 'pandoc', progress, signal);
    progress('Unpacking pandoc…');
    const entries = unzipSync(new Uint8Array(zip.buffer, zip.byteOffset, zip.byteLength));
    // Its files up out of the folder they came in (pandoc-3.14-wasm/pandoc.wasm).
    for (const [path, data] of Object.entries(entries)) {
      if (path.endsWith('/')) continue;
      const rel = path.split('/').slice(1).join('/');
      if (!rel || rel.split('/').includes('..')) continue;
      await mkdir(dirname(join(tmp, rel)), { recursive: true });
      await writeFile(join(tmp, rel), data);
    }
    if (!existsSync(join(tmp, 'pandoc.wasm'))) throw new Error('The pandoc downloaded had no pandoc.wasm in it.');
  });
}

/** Typst's compiler (typst.ts's module and its glue), from its npm package. */
export async function fetchTypstCompiler(progress: Progress = () => undefined, signal?: AbortSignal): Promise<string> {
  return fill(FOLDERS.typst, async (tmp) => {
    const tgz = await download(sources.typst.url, { sha512: sources.typst.sha512 }, 'Typst', progress, signal);
    progress('Unpacking Typst…');
    const files = untar(gunzipSync(tgz));
    for (const name of ['typst_ts_web_compiler.mjs', 'typst_ts_web_compiler_bg.wasm']) {
      const data = files.get(`package/pkg/${name}`);
      if (!data) throw new Error(`The Typst downloaded had no ${name} in it.`);
      await writeFile(join(tmp, name), data);
    }
  });
}

/** The fonts Typst comes with, each checked. */
export async function fetchFonts(progress: Progress = () => undefined, signal?: AbortSignal): Promise<string> {
  return fill(FOLDERS.fonts, async (tmp) => {
    const { files, base } = sources.fonts;
    for (const [i, [name, sha256]] of files.entries()) {
      progress(`Downloading Typst’s fonts: ${i + 1} of ${files.length}`);
      await writeFile(join(tmp, name!), await download(`${base}${name}`, { sha256 }, `Typst’s font ${name}`, () => undefined, signal));
    }
  });
}

/** Kuraa's own fonts as Typst reads them (1159), each checked. */
export async function fetchFaces(progress: Progress = () => undefined, signal?: AbortSignal): Promise<string> {
  return fill(FOLDERS.faces, async (tmp) => {
    const files = Object.values(sources.faces.families).flatMap((f) => f.files);
    for (const [i, [name, url, sha256]] of files.entries()) {
      progress(`Downloading Kuraa’s fonts: ${i + 1} of ${files.length}`);
      await writeFile(join(tmp, name!), await download(url!, { sha256 }, `The font ${name}`, () => undefined, signal));
    }
  });
}

/** Typst and its fonts, one after the other. */
export async function fetchTypst(progress: Progress = () => undefined, signal?: AbortSignal): Promise<void> {
  await fetchTypstCompiler(progress, signal);
  await fetchFonts(progress, signal);
}

/** A fetched folder of the cache, removed (never a copy something else carries). */
export async function removeFetched(name: string): Promise<void> {
  await rm(join(cacheDir(), name), { recursive: true, force: true });
}

/** Whether a folder of the cache is whole: its size and when it was fetched, or null. */
export async function fetched(name: string): Promise<{ size: number; at: string } | null> {
  const dir = join(cacheDir(), name);
  try {
    const done = await stat(join(dir, DONE));
    let size = 0;
    for (const f of await readdir(dir, { recursive: true, withFileTypes: true })) if (f.isFile()) size += (await stat(join(f.parentPath, f.name))).size;
    return { size, at: done.mtime.toISOString() };
  } catch {
    return null;
  }
}
