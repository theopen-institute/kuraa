// Builds the LibreOffice @kuraa-writer/format-office runs: LibreOffice's own WebAssembly build
// (static/README.wasm.md, "Building headless LibreOffice as WASM for use in another
// product"), from the commit sources.json's tag names, headless (no Qt: Kuraa draws
// the window, LibreOfficeKit paints the document), with Writer, Calc and Impress,
// and the patches in patches/ (what each changes is said where it changes it):
// memory that grows and the runtime's helpers exported (01), every posted event
// handled in one pass of the main loop (02), and LibreOfficeKit's callbacks queued in
// the module's memory for a JavaScript client on any thread (03).
//
//   node components/format-office/build/build-libreoffice.mjs [--minutes <n>]
//     → components/format-office/build/out/: soffice.js.br, soffice.wasm.br, soffice.data.br,
//       soffice.data.js.metadata.br, the licences, SHA256SUMS and manifest.json
//
// On Linux only, with Emscripten's SDK active (emcc on the PATH, the version
// sources.json says) and the packages LibreOffice's configure asks for. A whole
// build takes hours and some 25 GB: each step is skipped when already done, so a
// build stopped by --minutes (exit 3, "not finished") goes on where it stopped when
// run again over the same work folder (KURAA_LO_WORK), or over a new one with
// ccache's cache (configure finds ccache; the LibreOffice workflow keeps its cache
// between runs). KURAA_LO_TARBALLS: where the external projects' source tarballs
// are kept.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join, resolve } from 'node:path';
import { argv, env, exit, platform, stdout } from 'node:process';
import { brotliCompressSync, constants } from 'node:zlib';

const HERE = import.meta.dirname;
const { libreoffice: LO } = JSON.parse(readFileSync(join(HERE, '../src/sources.json'), 'utf8'));
const WORK = resolve(env.KURAA_LO_WORK ?? join(HERE, 'work'));
const OUT = join(HERE, 'out');
const SRC = join(WORK, 'core');
const minutesAt = argv.indexOf('--minutes');
const minutes = minutesAt > 0 ? Number(argv[minutesAt + 1]) : 0;

const say = (m) => stdout.write(`build-libreoffice: ${m}\n`);
const run = (cmd, args, o = {}) => execFileSync(cmd, args, { stdio: 'inherit', ...o });
const read = (cmd, args, o = {}) => execFileSync(cmd, args, { encoding: 'utf8', ...o }).trim();
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

if (platform !== 'linux') throw new Error('LibreOffice builds for WebAssembly on Linux only.');
const emcc = read('emcc', ['--version']).split('\n')[0];
if (!emcc.includes(` ${LO.emscripten} `) && !emcc.endsWith(` ${LO.emscripten}`)) {
  throw new Error(`Emscripten ${LO.emscripten} is needed (emsdk install/activate ${LO.emscripten}); emcc says: ${emcc}`);
}

// LibreOffice's source, at the commit the tag names (its GitHub mirror: git.libreoffice.org turns automated clients away).
mkdirSync(WORK, { recursive: true });
if (!existsSync(join(SRC, '.git'))) {
  mkdirSync(SRC, { recursive: true });
  run('git', ['init', '-q'], { cwd: SRC });
  run('git', ['remote', 'add', 'origin', 'https://github.com/LibreOffice/core.git'], { cwd: SRC });
  say(`fetching ${LO.tag} (${LO.commit})`);
  run('git', ['fetch', '-q', '--depth', '1', 'origin', LO.commit], { cwd: SRC });
  run('git', ['checkout', '-q', 'FETCH_HEAD'], { cwd: SRC });
}
const head = read('git', ['rev-parse', 'HEAD'], { cwd: SRC });
if (head !== LO.commit) throw new Error(`${SRC} is at ${head}, not ${LO.commit} (${LO.tag}): remove the work folder.`);

// The patches, once: a work folder patched otherwise is not built on.
const patchDir = join(HERE, 'patches');
const patches = readdirSync(patchDir).filter((f) => f.endsWith('.patch')).sort();
const patchSum = sha256(patches.map((f) => f + readFileSync(join(patchDir, f), 'utf8')).join('\n'));
const stamp = join(WORK, '.kuraa-patched');
if (!existsSync(stamp)) {
  for (const f of patches) {
    say(`applying ${f}`);
    run('git', ['apply', join(patchDir, f)], { cwd: SRC });
  }
  writeFileSync(stamp, patchSum);
} else if (readFileSync(stamp, 'utf8') !== patchSum) {
  throw new Error(`${SRC} was patched with other patches than build/patches/ has now: remove the work folder.`);
}

// Configured once for these options.
const input = [
  readFileSync(join(HERE, 'autogen.input'), 'utf8').trim(),
  `--with-parallelism=${availableParallelism()}`,
  ...(env.KURAA_LO_TARBALLS ? [`--with-external-tar=${resolve(env.KURAA_LO_TARBALLS)}`] : []),
].join('\n') + '\n';
const inputFile = join(SRC, 'autogen.input');
const configured = existsSync(join(SRC, 'config_host.mk')) && existsSync(inputFile) && readFileSync(inputFile, 'utf8') === input;
if (!configured) {
  if (env.KURAA_LO_TARBALLS) mkdirSync(resolve(env.KURAA_LO_TARBALLS), { recursive: true });
  writeFileSync(inputFile, input);
  say('configuring');
  run('./autogen.sh', [], { cwd: SRC });
}

// make, for at most --minutes when given.
say(minutes ? `make (for at most ${minutes} minutes)` : 'make');
const made = minutes
  ? spawnSync('timeout', ['--signal=TERM', '--kill-after=2m', `${minutes}m`, 'make'], { cwd: SRC, stdio: 'inherit' })
  : spawnSync('make', [], { cwd: SRC, stdio: 'inherit' });
if (made.status === 124 || made.status === 137) {
  say('not finished: run again over the same work folder to go on');
  exit(3);
}
if (made.status !== 0) {
  // What an external project's configure said, where one failed (make says only that it did).
  const failed = spawnSync('bash', ['-c', 'find workdir/UnpackedTarball -maxdepth 4 -name config.log -mmin -120 -print0 | xargs -0 -r grep -l -E "configure: error|cannot create executables" | head -3'], { cwd: SRC, encoding: 'utf8' }).stdout.trim();
  for (const log of failed ? failed.split('\n') : []) {
    say(`${log}, its end:`);
    const lines = readFileSync(join(SRC, log), 'utf8').split('\n');
    const at = lines.findIndex((l) => /checking whether the C compiler works/.test(l));
    stdout.write(lines.slice(at >= 0 ? at : -150, at >= 0 ? at + 120 : undefined).join('\n') + '\n');
  }
  throw new Error(`make failed (${made.status ?? made.signal})`);
}
// Once more: soffice.js is otherwise linked against the file-system image of the run before (static/README.wasm.md).
run('make', [], { cwd: SRC });

// What the host loads, each checked for what Kuraa needs of it.
const program = join(SRC, 'instdir', 'program');
const FILES = ['soffice.js', 'soffice.wasm', 'soffice.data', 'soffice.data.js.metadata'];
for (const f of FILES) if (!existsSync(join(program, f))) throw new Error(`the build made no ${f}`);
const glue = readFileSync(join(program, 'soffice.js'), 'utf8');
for (const needed of ['libreofficekit_hook_2', 'kuraa_lok_take', 'dynCall', 'callMain']) {
  if (!glue.includes(needed)) throw new Error(`soffice.js has no ${needed}: are the patches applied?`);
}
if (!glue.includes('swriter') || !glue.includes('scalc') || !glue.includes('simpress')) {
  say('warning: soffice.js names not all of swriter, scalc and simpress: a module may have been left out (static/README.wasm.md)');
}

// Packed: each file brotli-compressed, with its checksum (the compressed file's: what is downloaded and checked).
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const manifest = { version: LO.version, tag: LO.tag, commit: LO.commit, emscripten: LO.emscripten, files: {} };
for (const f of FILES) {
  const bytes = readFileSync(join(program, f));
  say(`compressing ${f} (${(bytes.length / 1e6).toFixed(0)} MB)`);
  const packed = brotliCompressSync(bytes, {
    params: {
      [constants.BROTLI_PARAM_QUALITY]: 11,
      [constants.BROTLI_PARAM_LGWIN]: 24,
      [constants.BROTLI_PARAM_SIZE_HINT]: bytes.length,
    },
  });
  writeFileSync(join(OUT, `${f}.br`), packed);
  manifest.files[`${f}.br`] = { sha256: sha256(packed), bytes: packed.length, size: bytes.length };
}
// Its licences: LibreOffice's (MPL 2.0) and its third parties' notices.
for (const f of ['LICENSE', 'LICENSE.html', 'NOTICE', 'CREDITS.fodt']) {
  const p = join(SRC, 'instdir', f);
  if (existsSync(p) && statSync(p).isFile()) {
    copyFileSync(p, join(OUT, f));
    const bytes = readFileSync(p);
    manifest.files[f] = { sha256: sha256(bytes), bytes: bytes.length, size: bytes.length };
  }
}
writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
writeFileSync(join(OUT, 'SHA256SUMS'), Object.entries(manifest.files).map(([f, m]) => `${m.sha256}  ${f}\n`).join(''));
say(`done: ${OUT}`);
stdout.write(readFileSync(join(OUT, 'SHA256SUMS'), 'utf8'));
