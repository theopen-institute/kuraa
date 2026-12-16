// ONNX Runtime for Kokoro in the desktop app (decision 0271), as a release of Kuraa's own: for each platform
// onnxruntime-node has a build for, its binding and library (onnxruntime.mjs's runtimeFiles: what the app carried),
// a Mac's signed with Kuraa's Developer ID (the desktop app's Node runs under the hardened runtime, which loads no
// library of another team's) and notarized, each file Brotli-compressed. The app fetches its platform's with Kokoro's
// model, each file checked against sources.json.
//
//   node components/voice-kokoro/build/onnxruntime-release.mjs [--unsigned]
//     → components/voice-kokoro/build/out/: onnxruntime-<version>-<platform>-<file>.br, onnxruntime.json (what
//       sources.json pins), SHA256SUMS. On a Mac, with KURAA_SIGN_IDENTITY (a Developer ID Application) and
//       notarytool's credentials (package-mac.mjs's: APPLE_API_KEY, APPLE_API_KEY_ID, APPLE_API_ISSUER, or the
//       others it takes); --unsigned to try it without (the files then load only in a Node without the hardened
//       runtime). Signed, it also tries the Mac's under the hardened runtime: a copy of this Node signed as the app
//       signs its own, loading the library from a folder of its own, as the app will.
//   node components/voice-kokoro/build/onnxruntime-release.mjs --try [<dir>]
//     this platform's files from <dir> (out/ by default), unpacked and checked against its onnxruntime.json, loaded
//     as the desktop app's bundle loads them (from a folder given) and run on a small model; exits 1 if they do not.
//   node components/voice-kokoro/build/onnxruntime-release.mjs --pin
//     the published release's onnxruntime.json, pinned in src/sources.json.
//
// onnxruntime-node's version (package.json) must be sources.json's: a new version is a new release (its tag
// onnxruntime-v<version>-kuraa), published once (releases are immutable, 0136).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { argv, arch, env, exit, execPath, platform, stdout } from 'node:process';
import { brotliCompressSync, brotliDecompressSync, constants } from 'node:zlib';
import { Buffer } from 'node:buffer';
import { binDir, installed, PLATFORMS, probe, runtimeFiles } from './onnxruntime.mjs';

const PACKAGE = resolve(import.meta.dirname, '..');
const ROOT = resolve(PACKAGE, '../..');
const SOURCES = join(PACKAGE, 'src/sources.json');
const OUT = join(import.meta.dirname, 'out');
const sources = JSON.parse(readFileSync(SOURCES, 'utf8'));
const R = sources.onnxruntime;
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const published = (p, f) => `onnxruntime-${R.version}-${p}-${f}.br`;
const releaseUrl = (name) => `https://github.com/theopen-institute/kuraa/releases/download/${R.release}/${name}`;

/** Notarizing's credentials, as notarytool takes them (package-mac.mjs's); null: none. */
function notaryArgs() {
  if (env.APPLE_KEYCHAIN_PROFILE) return ['--keychain-profile', env.APPLE_KEYCHAIN_PROFILE];
  if (env.APPLE_ID && env.APPLE_APP_SPECIFIC_PASSWORD && env.APPLE_TEAM_ID) return ['--apple-id', env.APPLE_ID, '--password', env.APPLE_APP_SPECIFIC_PASSWORD, '--team-id', env.APPLE_TEAM_ID];
  if (env.APPLE_API_KEY && env.APPLE_API_KEY_ID && env.APPLE_API_ISSUER) return ['--key', env.APPLE_API_KEY, '--key-id', env.APPLE_API_KEY_ID, '--issuer', env.APPLE_API_ISSUER];
  return null;
}

/** This platform's files from a release's folder, unpacked into a folder of their own and checked: where. */
function unpack(from) {
  const manifest = JSON.parse(readFileSync(join(from, 'onnxruntime.json'), 'utf8'));
  const p = `${platform}-${arch}`;
  const files = manifest.platforms[p];
  if (!files) throw new Error(`The release has no ONNX Runtime for ${p}`);
  const dir = mkdtempSync(join(tmpdir(), `kuraa-ort-${p}-`));
  for (const [name, want] of Object.entries(files)) {
    const packed = readFileSync(join(from, published(p, name)));
    if (sha256(packed) !== want.sha256 || packed.length !== want.bytes) throw new Error(`${published(p, name)} is not what onnxruntime.json says`);
    const file = brotliDecompressSync(packed);
    if (file.length !== want.size) throw new Error(`${name} unpacked is ${file.length} bytes, not ${want.size}`);
    writeFileSync(join(dir, name), file);
  }
  return dir;
}

if (argv.includes('--pin')) {
  const res = await globalThis.fetch(releaseUrl('onnxruntime.json'), { redirect: 'follow' });
  if (!res.ok) throw new Error(`${R.release}'s onnxruntime.json answered ${res.status}: has the ONNX Runtime workflow published it?`);
  const manifest = await res.json();
  if (manifest.version !== R.version) throw new Error(`${R.release} is ONNX Runtime ${manifest.version}, not sources.json's ${R.version}`);
  R.platforms = manifest.platforms;
  writeFileSync(SOURCES, JSON.stringify(sources, null, 2) + '\n');
  stdout.write(`onnxruntime: pinned ${Object.keys(manifest.platforms).join(', ')} from ${R.release}\n`);
  exit(0);
}

if (argv.includes('--try')) {
  const from = resolve(argv.slice(2).find((a) => !a.startsWith('--')) ?? OUT);
  const dir = unpack(from);
  try {
    stdout.write(`onnxruntime: ${platform}-${arch}'s, from ${from}: ${await probe(dir)}\n`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  exit(0);
}

// Packing.
const { version } = installed();
if (version !== R.version) throw new Error(`onnxruntime-node is ${version} here, sources.json's onnxruntime is ${R.version}: make them one (and its release ${R.release} anew)`);
const identity = env.KURAA_SIGN_IDENTITY;
const unsigned = argv.includes('--unsigned');
if (!unsigned && (platform !== 'darwin' || !identity)) throw new Error('Signing a Mac’s library needs a Mac and KURAA_SIGN_IDENTITY (a Developer ID Application); --unsigned to try without');
const notary = unsigned ? null : notaryArgs();
if (!unsigned && !notary) throw new Error('Notarizing needs notarytool’s credentials (APPLE_API_KEY, APPLE_API_KEY_ID, APPLE_API_ISSUER, or the others package-mac.mjs takes)');

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const work = mkdtempSync(join(tmpdir(), 'kuraa-ort-pack-'));
try {
  // First, as there is no release without them: its licence and its third parties' notices. The npm package has
  // neither, and GitHub answered 404 for them at microsoft/onnxruntime's v<version> (the first run of the workflow). The
  // Python package of the same version carries both (onnxruntime/LICENSE, onnxruntime/ThirdPartyNotices.txt): taken
  // from one of PyPI's wheels, checked against PyPI's sha256 for it.
  const pypi = await globalThis.fetch(`https://pypi.org/pypi/onnxruntime/${R.version}/json`);
  if (!pypi.ok) throw new Error(`PyPI has no onnxruntime ${R.version} (it answered ${pypi.status}), whose licence and notices the release carries`);
  const wheel = (await pypi.json()).urls.filter((u) => u.filename.endsWith('.whl')).sort((x, y) => x.size - y.size)[0];
  if (!wheel) throw new Error(`PyPI's onnxruntime ${R.version} has no wheel`);
  const whl = Buffer.from(await (await globalThis.fetch(wheel.url)).arrayBuffer());
  if (sha256(whl) !== wheel.digests.sha256) throw new Error(`${wheel.filename} is not what PyPI says it is`);
  writeFileSync(join(work, 'onnxruntime.whl'), whl);
  for (const f of ['LICENSE', 'ThirdPartyNotices.txt']) {
    const text = execFileSync('unzip', ['-p', join(work, 'onnxruntime.whl'), `onnxruntime/${f}`], { maxBuffer: 16 << 20 });
    if (!text.length) throw new Error(`${wheel.filename} has no onnxruntime/${f}`);
    writeFileSync(join(OUT, f), text);
  }
  stdout.write(`onnxruntime: its licence and notices, from ${wheel.filename}\n`);
  // Each platform's files as they will be fetched, in a folder each.
  for (const p of PLATFORMS) {
    mkdirSync(join(work, p));
    for (const f of runtimeFiles(p)) copyFileSync(join(binDir(p), f), join(work, p, f));
  }
  if (!unsigned) {
    // A Mac's: signed as package-mac.mjs signs the app's own libraries, then notarized together.
    const mac = join(work, 'darwin-arm64');
    for (const f of runtimeFiles('darwin-arm64')) execFileSync('codesign', ['--force', '--options', 'runtime', '--timestamp', '--sign', identity, join(mac, f)], { stdio: 'inherit' });
    const zip = join(work, 'darwin-arm64.zip');
    execFileSync('ditto', ['-c', '-k', mac, zip]);
    stdout.write('onnxruntime: notarizing a Mac’s (a few minutes)…\n');
    execFileSync('xcrun', ['notarytool', 'submit', zip, ...notary, '--wait'], { stdio: 'inherit' });
    rmSync(zip);
    // Under the hardened runtime, as the app's Node runs: a copy of this Node signed as the app signs its own.
    if (platform === 'darwin' && arch === 'arm64') {
      const node = join(work, 'node');
      copyFileSync(execPath, node);
      execFileSync('codesign', ['--force', '--options', 'runtime', '--timestamp', '--entitlements', join(ROOT, 'apps/tauri/src-tauri/entitlements.mac.plist'), '--sign', identity, node], { stdio: 'inherit' });
      stdout.write(`onnxruntime: a Mac's, under the hardened runtime: ${await probe(mac, node)}\n`);
      rmSync(node);
    }
  }
  const manifest = { version: R.version, release: R.release, from: `onnxruntime-node ${version} (npm)`, platforms: {} };
  for (const p of PLATFORMS) {
    manifest.platforms[p] = {};
    for (const f of runtimeFiles(p)) {
      const file = readFileSync(join(work, p, f));
      const packed = brotliCompressSync(file, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_LGWIN]: 24, [constants.BROTLI_PARAM_SIZE_HINT]: file.length } });
      writeFileSync(join(OUT, published(p, f)), packed);
      manifest.platforms[p][f] = { sha256: sha256(packed), bytes: packed.length, size: file.length };
      stdout.write(`onnxruntime: ${published(p, f)}: ${(packed.length / 1e6).toFixed(1)} MB (${(file.length / 1e6).toFixed(1)} MB unpacked)\n`);
    }
  }
  writeFileSync(join(OUT, 'onnxruntime.json'), JSON.stringify(manifest, null, 2) + '\n');
  const sums = Object.entries(manifest.platforms).flatMap(([p, files]) => Object.entries(files).map(([f, m]) => `${m.sha256}  ${published(p, f)}\n`));
  writeFileSync(join(OUT, 'SHA256SUMS'), sums.join(''));
  stdout.write(`onnxruntime: ${OUT}${unsigned ? ' (unsigned: not for publishing)' : ''}\n`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
