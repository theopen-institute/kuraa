// Fetches what documents are rendered with outside Podman (decisions 0107,
// 0113): pandoc's WebAssembly build, and the fonts Typst comes with (its own
// program, a WebAssembly build of Typst, is the npm dependency
// @myriaddreamin/typst-ts-web-compiler of @kuraa-writer/render-pandoc, pinned by the
// lockfile). Each download is checked against its checksum below. They are kept
// once per computer, in a cache folder every checkout shares
// (KURAA_RENDER_TOOLS, else the user's cache folder: kuraa/render-tools), where
// @kuraa-writer/render-pandoc finds them in development. `--into <dir>` also puts all
// of it where a package is made from: <dir>/pandoc/, <dir>/typst/ (typst.ts's
// module and its glue) and <dir>/typst-fonts/.
//
//   node dev/scripts/fetch-render-tools.mjs
//   node dev/scripts/fetch-render-tools.mjs --into dist/render
//   node dev/scripts/fetch-render-tools.mjs --quiet-fail     as pnpm install runs it: offline, say so and go on
//                                                        (a download with the wrong checksum fails all the same)
//
// pandoc is GPL-2.0-or-later: its source is at https://github.com/jgm/pandoc at
// the tag below (its COPYING.md goes with it). typst.ts is Apache-2.0
// (https://github.com/Myriad-Dreamin/typst.ts). The fonts are typst-assets'
// (https://github.com/typst/typst-assets), each under its own licence (SIL Open
// Font License, GUST Font License, Bitstream Vera), which the font files carry.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { argv, env, exit, pid, platform, stderr, stdout } from 'node:process';
import { download } from './download.mjs';

// What is fetched, and its checksums: @kuraa-writer/render-pandoc's sources.json, which the app fetches from too
// when it is first needed (0135).
const SOURCES = JSON.parse(readFileSync(join(import.meta.dirname, '../..', 'components', 'render-pandoc', 'src', 'sources.json'), 'utf8'));
export const PANDOC = SOURCES.pandoc;
/** The fonts Typst comes with, as typst-assets has them at this tag (Typst's version). */
export const FONTS_TAG = SOURCES.fonts.tag;
const FONTS = SOURCES.fonts.files;

/** The folder kept once per computer (as @kuraa-writer/render-pandoc's where.ts has it). */
export function cacheDir() {
  if (env.KURAA_RENDER_TOOLS) return resolve(env.KURAA_RENDER_TOOLS);
  const base = platform === 'darwin' ? join(homedir(), 'Library', 'Caches')
    : platform === 'win32' ? (env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'))
      : (env.XDG_CACHE_HOME || join(homedir(), '.cache'));
  return join(base, 'kuraa', 'render-tools');
}

/** `once`: not asked for again where it fails (an install, which goes on without it, does not wait where it is offline). */
async function checked(url, sha256, once) {
  const bytes = await download(url, once ? { waits: [] } : {});
  const got = createHash('sha256').update(bytes).digest('hex');
  if (got !== sha256) throw new ChecksumMismatch(`${url}: checksum ${got}, expected ${sha256}`);
  return bytes;
}

/** What came is not what was expected: said as that, never as being offline (0136). */
class ChecksumMismatch extends Error {}

/** A folder made whole before it takes its name: a fetch that fails or is interrupted leaves nothing half there, nor the folder it was making. */
async function fill(dir, make) {
  if (existsSync(join(dir, '.kuraa-fetched'))) return false;
  const tmp = `${dir}.${pid}.tmp`;
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  try {
    await make(tmp);
    writeFileSync(join(tmp, '.kuraa-fetched'), 'fetched\n');
    rmSync(dir, { recursive: true, force: true });
    renameSync(tmp, dir);
  } catch (e) {
    rmSync(tmp, { recursive: true, force: true });
    throw e;
  }
  return true;
}

export async function fetchPandoc(cache = cacheDir(), once = false) {
  const dir = join(cache, `pandoc-${PANDOC.version}`);
  const fetched = await fill(dir, async (tmp) => {
    const archive = join(tmp, 'pandoc.zip');
    writeFileSync(archive, await checked(PANDOC.url, PANDOC.sha256, once));
    try {
      // bsdtar (macOS, Windows) reads zip; on Linux, unzip.
      if (platform === 'linux') execFileSync('unzip', ['-q', archive, '-d', tmp]);
      else execFileSync('tar', ['-xf', archive, '-C', tmp]);
    } finally {
      rmSync(archive, { force: true });
    }
    // Its files up out of the folder they came in.
    const inner = readdirSync(tmp).find((n) => !n.startsWith('.'));
    for (const name of readdirSync(join(tmp, inner))) renameSync(join(tmp, inner, name), join(tmp, name));
    rmSync(join(tmp, inner), { recursive: true, force: true });
  });
  stdout.write(`pandoc ${PANDOC.version} (WebAssembly): ${fetched ? 'fetched' : 'already there'}\n`);
  return dir;
}

export async function fetchFonts(cache = cacheDir(), once = false) {
  const dir = join(cache, `typst-fonts-${FONTS_TAG}`);
  const fetched = await fill(dir, async (tmp) => {
    for (const [name, sha256] of FONTS) writeFileSync(join(tmp, name), await checked(`${SOURCES.fonts.base}${name}`, sha256, once));
  });
  stdout.write(`Typst's fonts (${FONTS_TAG}): ${fetched ? 'fetched' : 'already there'}\n`);
  return dir;
}

/** typst.ts's module and glue, as installed (the lockfile pins them). */
export function typstCompiler() {
  const require = createRequire(join(import.meta.dirname, '../..', 'components', 'render-pandoc', 'package.json'));
  return join(dirname(require.resolve('@myriaddreamin/typst-ts-web-compiler/package.json')), 'pkg');
}

/**
 * Mermaid's ES build, as installed (@kuraa-writer/blocks-mermaid's dependency, pinned by the lockfile), where the app
 * keeps the one it downloads (0492: blocks-mermaid's host.ts, which this lays out as its flatMermaid does): so that a
 * checkout's host, `pnpm dev`'s and the tests', draws diagrams without asking. Nothing fetched.
 */
export function placeMermaid(cache = cacheDir()) {
  const require = createRequire(join(import.meta.dirname, '../..', 'components', 'blocks-mermaid', 'package.json'));
  const pkg = dirname(require.resolve('mermaid/package.json'));
  const { version } = JSON.parse(readFileSync(join(pkg, 'package.json'), 'utf8'));
  const dir = join(cache, `mermaid-${version}`);
  if (existsSync(join(dir, '.kuraa-fetched'))) return dir;
  const tmp = `${dir}.${pid}.tmp`;
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  try {
    const chunks = join(pkg, 'dist', 'chunks', 'mermaid.esm.min');
    for (const name of readdirSync(chunks)) if (name.endsWith('.mjs')) cpSync(join(chunks, name), join(tmp, name));
    const entry = readFileSync(join(pkg, 'dist', 'mermaid.esm.min.mjs'), 'utf8');
    writeFileSync(join(tmp, 'mermaid.esm.min.mjs'), entry.replaceAll('"./chunks/mermaid.esm.min/', '"./'));
    writeFileSync(join(tmp, '.kuraa-fetched'), 'placed from node_modules\n');
    rmSync(dir, { recursive: true, force: true });
    renameSync(tmp, dir);
  } catch (e) {
    rmSync(tmp, { recursive: true, force: true });
    throw e;
  }
  stdout.write(`Mermaid ${version} (ES build): placed from node_modules\n`);
  return dir;
}

async function main() {
  const args = argv.slice(2);
  const quiet = args.includes('--quiet-fail');
  const at = args.indexOf('--into');
  const into = at >= 0 ? resolve(args[at + 1]) : null;
  // Before anything is fetched: it needs no network.
  try {
    placeMermaid();
  } catch (e) {
    if (!quiet) throw e;
    stderr.write(`Could not place Mermaid (${e.message}); this checkout's host offers to download it.\n`);
  }
  try {
    const pandoc = await fetchPandoc(undefined, quiet);
    const fonts = await fetchFonts(undefined, quiet);
    if (into) {
      const copy = (from, to, filter = () => true) => {
        rmSync(to, { recursive: true, force: true });
        cpSync(from, to, { recursive: true, filter: (p) => !p.endsWith('.kuraa-fetched') && filter(p) });
      };
      copy(pandoc, join(into, 'pandoc'));
      copy(fonts, join(into, 'typst-fonts'));
      copy(typstCompiler(), join(into, 'typst'), (p) => !/\.d\.ts$|wasm-pack-shim/.test(p));
      stdout.write(`copied into ${into}\n`);
    }
  } catch (e) {
    if (!quiet) throw e;
    // A download that is not what its checksum says is no network trouble: it was said as "could not fetch", the
    // install going on as if offline (0136). It fails, whatever else is forgiven.
    if (e instanceof ChecksumMismatch) {
      stderr.write(`What was downloaded is not what was expected, and was not kept: ${e.message}\n`);
      exit(1);
    }
    stderr.write(`Could not fetch pandoc and Typst's fonts (${e.message}); Markdown renders only where Podman runs until \`node dev/scripts/fetch-render-tools.mjs\` succeeds.\n`);
    exit(0);
  }
}

if (resolve(argv[1] ?? '') === resolve(import.meta.filename)) await main();
