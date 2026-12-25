// A release's code on its own (decision 0145): the host as the app carries it
// (src-tauri/staged/host: kuraa-desktop.mjs, web/, and its native addons, native/,
// since 0280: on a Mac those the app was signed with, from its bundle), for copies
// whose shell is this one to take without downloading the whole app. In
// target/release/bundle/code/, named as release-names.mjs says (0852):
//
//   update-<version>-<platform>.code.tar.br    the files: a tar, Brotli-compressed (0280: a quarter
//                                              smaller than gzip's)
//   update-<version>-<platform>.code.json      what they are: version, the shell's fingerprint
//                                              (shell-fingerprint.mjs), each file's path, size, sha256;
//                                              and shellFiles, what the fingerprint took in, each file with
//                                              its sha256 (0223), for the next release to say what in the
//                                              shell it changed (shell-changes.mjs; the app reads past it)
//   update-<version>-<platform>.code.json.sig  its signature (`tauri signer sign`, TAURI_SIGNING_PRIVATE_KEY:
//                                              the key full updates are signed with), which latest.json
//                                              carries: the file itself stays out of the release
//   code-<target>.json                         this platform's part of latest.json's `code`, which
//                                              updater-manifest.mjs merges
//
//   node scripts/code-package.mjs [target]      after the app is built (build.mjs runs it for a release)
//
// The addresses are where KURAA_UPDATES says, as for the full updates.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { brotliCompressSync, constants } from 'node:zlib';
import { join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { argv, env, platform, stdout } from 'node:process';
import { shellFiles, shellFingerprint } from './shell-fingerprint.mjs';
import { hereTarget, releaseDir } from './target.mjs';
import { updateName } from './release-names.mjs';

const APP = resolve(import.meta.dirname, '..');
const HOST = join(APP, 'src-tauri/staged/host');
const version = JSON.parse(readFileSync(join(APP, 'package.json'), 'utf8')).version;

/** A target as Tauri's updater names platforms (latest.json's keys). */
export const UPDATER_KEY = {
  'mac-arm64': 'darwin-aarch64',
  'mac-x64': 'darwin-x86_64',
  'linux-x64': 'linux-x86_64',
  'linux-arm64': 'linux-aarch64',
  'win-x64': 'windows-x86_64',
  'win-arm64': 'windows-aarch64',
};

/** Where a file of the release is, by KURAA_UPDATES. */
function addressOf(file) {
  const where = (env.KURAA_UPDATES || '').trim();
  const gh = /^github:([\w.-]+)\/([\w.-]+)$/.exec(where);
  if (gh) return `https://github.com/${gh[1]}/${gh[2]}/releases/download/v${version}/${file}`;
  // An https folder; or plain HTTP on this computer alone, to try updating out (as build.mjs).
  if (/^https:\/\//.test(where) || /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(where)) return `${where.replace(/\/$/, '')}/${file}`;
  throw new Error('KURAA_UPDATES should name where the updates are');
}

/** The code's files: everything in the host folder, its native addons too (0280), as [path with /, absolute]. */
export function codeFiles(dir = HOST) {
  const out = [];
  (function walk(at) {
    for (const name of readdirSync(at).sort()) {
      const p = join(at, name);
      const rel = relative(dir, p).split(sep).join('/');
      const st = lstatSync(p);
      if (st.isDirectory()) walk(p);
      else if (st.isFile()) out.push([rel, p]);
      else throw new Error(`${rel} is not a file: code is files alone`);
    }
  })(dir);
  if (!out.some(([rel]) => rel === 'kuraa-desktop.mjs')) throw new Error(`No kuraa-desktop.mjs in ${dir}: stage the app first`);
  return out;
}

/** What the code is: its version, the shell it runs on, each file's path, size and sha256. */
export function codeManifest(files, shell, v = version) {
  return {
    version: v,
    shell,
    files: files.map(([path, abs]) => {
      const data = readFileSync(abs);
      return { path, size: data.length, sha256: createHash('sha256').update(data).digest('hex') };
    }),
  };
}

/**
 * The host folder the code is packed from: on a Mac, the signed app's (package-mac.mjs signs its native addons with the
 * Developer ID, and the hardened Node loads no library of another team's), else what was staged.
 */
function packedFrom(target) {
  if (!target.startsWith('mac-')) return HOST;
  const signed = join(releaseDir(), 'bundle/macos/Kuraa.app/Contents/Resources/host');
  if (!existsSync(join(signed, 'kuraa-desktop.mjs'))) throw new Error(`No signed app at ${signed}: a Mac's code is packed after package-mac.mjs`);
  return signed;
}

/**
 * A folder's files, as listed, in a tar compressed with Brotli: at its most for a release (as ONNX Runtime's are: 0271),
 * over a minute for the app's code; the desktop tests' made-up releases ask for less (0684), which reads back the same.
 */
export function packBrotli(dir, files, archive, quality = 11) {
  const tar = `${archive}.tar`;
  const list = `${archive}.files`;
  // The files, as listed: no folders' own entries, nothing else (on a Mac, no ._ files for extended attributes).
  writeFileSync(list, `${files.map(([rel]) => rel).join('\n')}\n`);
  execFileSync('tar', ['-cf', tar, '-C', dir, '-T', list], { env: { ...env, COPYFILE_DISABLE: '1' } });
  const data = readFileSync(tar);
  const params = { [constants.BROTLI_PARAM_QUALITY]: quality, [constants.BROTLI_PARAM_LGWIN]: 24, [constants.BROTLI_PARAM_SIZE_HINT]: data.length };
  writeFileSync(archive, brotliCompressSync(data, { params }));
  rmSync(tar);
  rmSync(list);
}

export function codePackage(target = hereTarget(), out = join(releaseDir(), 'bundle/code')) {
  const key = UPDATER_KEY[target];
  if (!key) throw new Error(`No updater platform for ${target}`);
  if (!env.TAURI_SIGNING_PRIVATE_KEY) throw new Error('The code is signed with TAURI_SIGNING_PRIVATE_KEY, which is not given');
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const archiveName = updateName(version, target, 'code.tar.br');
  const manifestName = updateName(version, target, 'code.json');
  const from = packedFrom(target);
  const files = codeFiles(from);
  const shell = shellFingerprint(target);
  const archive = join(out, archiveName);
  packBrotli(from, files, archive);
  const manifest = join(out, manifestName);
  writeFileSync(manifest, `${JSON.stringify({ ...codeManifest(files, shell), shellFiles: shellFiles(target) }, null, 2)}\n`);
  execFileSync('pnpm', ['exec', 'tauri', 'signer', 'sign', manifest], { cwd: APP, stdio: ['ignore', 'ignore', 'inherit'], shell: platform === 'win32' });
  const signature = readFileSync(`${manifest}.sig`, 'utf8').trim();
  const part = { version, code: { [key]: { shell, manifest: addressOf(manifestName), signature, archive: addressOf(archiveName) } } };
  writeFileSync(join(out, `code-${target}.json`), `${JSON.stringify(part, null, 2)}\n`);
  const kb = (p) => `${Math.round(lstatSync(p).size / 1024)} KB`;
  stdout.write(`code: ${archive} (${kb(archive)}, ${files.length} files), for the shell ${shell.slice(0, 12)}…\n`);
  return { archive, manifest, part: join(out, `code-${target}.json`) };
}

if (argv[1] && import.meta.url === pathToFileURL(resolve(argv[1])).href) {
  codePackage(argv[2]);
}
