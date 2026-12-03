// Builds the Node the Tauri app carries (decision 0135), smaller than
// nodejs.org's: from its source (checked against nodejs.org's checksum), with
// ICU's English data only (small-icu: the hub formats numbers and compares names
// in English, and normalises Unicode; the page, in the system's webview, has the
// system's own), and without npm, Corepack, Amaro (TypeScript), the inspector and
// SQLite, which the hub does not use. Packed as nodejs.org packs its builds, so
// scripts/fetch-node.mjs takes either.
//
//   node scripts/build-node.mjs        → build/node/node-v<version>-kuraa-<os>-<cpu>.tar.xz (.zip on Windows),
//                                        and its sha256, said and written beside it
//
// The Node workflow (.github/workflows/node.yml) runs it on each platform the app
// ships on and publishes what it made as a release of its own, whose checksums
// fetch-node.mjs then pins. Building takes a while (half an hour on a laptop).
// Needs Python 3 and a C++ toolchain (Xcode's, GCC's, Visual Studio's with ClangCL).
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join, resolve } from 'node:path';
import { arch, env, platform, stdout } from 'node:process';
import { NODE_VERSION, SOURCE_SHA256 } from './fetch-node.mjs';

const OUT = resolve(import.meta.dirname, '../build/node');
const WORK = resolve(env.KURAA_NODE_WORK ?? join(OUT, 'work'));
const win = platform === 'win32';
const OS = { darwin: 'darwin', win32: 'win', linux: 'linux' }[platform];
const name = `node-v${NODE_VERSION}-kuraa-${OS}-${arch}`;

// What the hub does not use (and English-only ICU).
const OMIT = ['--without-npm', '--without-corepack', '--without-amaro', '--without-inspector', '--without-sqlite'];

const run = (cmd, args, o = {}) => execFileSync(cmd, args, { stdio: 'inherit', ...o });

mkdirSync(WORK, { recursive: true });
const tarball = join(WORK, `node-v${NODE_VERSION}.tar.xz`);
if (!existsSync(tarball)) {
  const url = `https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}.tar.xz`;
  stdout.write(`build-node: ${url}\n`);
  const res = await globalThis.fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  writeFileSync(tarball, Buffer.from(await res.arrayBuffer()));
}
const sum = createHash('sha256').update(readFileSync(tarball)).digest('hex');
if (sum !== SOURCE_SHA256) throw new Error(`Node's source: checksum ${sum}, expected ${SOURCE_SHA256}`);
const src = join(WORK, `node-v${NODE_VERSION}`);
if (!existsSync(src)) run('tar', ['-xf', tarball, '-C', WORK]);

let binary;
if (win) {
  // Node's small-icu rule for Windows left out genccode's `-c <cpu>` before 24.23 (which passes it itself), which
  // ClangCL (what Node 24 builds with on Windows) needs and its full-icu rule passes: without it, "genccode: CPU
  // architecture must be set for Clang-CL". Added only where it is not there, however the rule is laid out: twice,
  // genccode stops at "error in command line argument -c".
  const gyp = join(src, 'tools', 'icu', 'icu-generic.gyp');
  const rule = "'-e', 'icusmdt<(icu_ver_major)',";
  const text = readFileSync(gyp, 'utf8');
  if (!/'action': \[[^\]]*'-c', '<\(target_arch\)',[^\]]*'-e', 'icusmdt<\(icu_ver_major\)',/.test(text)) {
    if (text.split(rule).length !== 2) throw new Error(`${gyp}: its small-icu genccode rule has changed; look again at this fix`);
    writeFileSync(gyp, text.replace(rule, `'-c', '<(target_arch)', ${rule}`));
  }
  // vcbuild passes config_flags on to configure.
  run('cmd', ['/c', 'vcbuild.bat', 'release', 'x64', 'small-icu', 'nonpm', 'nocorepack', 'no-cctest'], { cwd: src, env: { ...env, config_flags: OMIT.filter((f) => !/npm|corepack/.test(f)).join(' ') } });
  binary = join(src, 'out', 'Release', 'node.exe');
} else {
  run('python3', ['configure.py', '--with-intl=small-icu', ...OMIT], { cwd: src });
  run('make', [`-j${availableParallelism()}`], { cwd: src });
  binary = join(src, 'out', 'Release', 'node');
  run('strip', platform === 'darwin' ? ['-x', binary] : ['--strip-all', binary]);
}

// As nodejs.org packs it: node-v…/bin/node (node.exe at the top on Windows), with its licence.
const stage = join(OUT, name);
rmSync(stage, { recursive: true, force: true });
mkdirSync(win ? stage : join(stage, 'bin'), { recursive: true });
cpSync(binary, win ? join(stage, 'node.exe') : join(stage, 'bin', 'node'));
cpSync(join(src, 'LICENSE'), join(stage, 'LICENSE'));
const archive = join(OUT, `${name}.${win ? 'zip' : 'tar.xz'}`);
rmSync(archive, { force: true });
if (win) run('tar', ['-a', '-cf', archive, '-C', OUT, name]);
else run('tar', ['-cJf', archive, '-C', OUT, name]);
const digest = createHash('sha256').update(readFileSync(archive)).digest('hex');
writeFileSync(`${archive}.sha256`, `${digest}  ${name}.${win ? 'zip' : 'tar.xz'}\n`);
const mb = (p) => (readFileSync(p).length / 1048576).toFixed(1);
stdout.write(`build-node: ${archive} (${mb(archive)} MB; node ${mb(binary)} MB unpacked)\n  sha256 ${digest}\n`);
