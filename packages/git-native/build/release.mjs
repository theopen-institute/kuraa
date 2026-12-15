// libgit2 for the desktop app and the server (0221 step 3, 0248), as a release of Kuraa's own: es-git with Kuraa's
// additions (build-es-git.mjs) built on each platform they are released for, by the "Dependency: libgit2" workflow,
// each build Brotli-compressed with the licences of what is in it. The app's and the server's builds carry their
// platforms' (carry.mjs), each file checked against sources.json. Built once and pinned, not at each release: the
// same bytes from one release to the next, so code-only updates (0280) do not carry it again for nothing.
//
// A Mac's is not signed here: the app signs every library it carries as it is packed (package-mac.mjs), and the
// server runs on a Node without the hardened runtime.
//
//   node packages/git-native/build/release.mjs --collect <dir>
//     this computer's build (native/, as build-es-git.mjs leaves it) into <dir>/<platform>-<arch>/: es-git.node and
//     LICENSES.txt, for the workflow to gather
//   node packages/git-native/build/release.mjs --pack <dir>
//     every platform's from <dir> (as --collect left them) → build/out/: es-git-<platform>-<file>.br,
//     git-native.json (what sources.json pins), SHA256SUMS. Each platform of PLATFORMS must be there.
//   node packages/git-native/build/release.mjs --try [<dir>] [--into <folder>]
//     this platform's from <dir> (out/ by default) unpacked (into <folder>, else a temporary one, removed after),
//     checked against git-native.json, loaded as the host loads it, and asked to write an object (Kuraa's addition);
//     exits 1 if it does not. With GITHUB_ENV set, KURAA_GIT_NATIVE is set there for the job's next steps.
//   node packages/git-native/build/release.mjs --pin
//     the published release's git-native.json pinned in sources.json (its `release`).
//
// A release is made from sources.json's esGit commit and the es-git.patch and libgit2.patch here; carry.mjs takes it
// only while they are still those. A new commit or patch is a new release: a new `release.tag` (releases are immutable, 0136).
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, appendFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { argv, arch, env, exit, platform, stdout } from 'node:process';
import { brotliCompressSync, brotliDecompressSync, constants } from 'node:zlib';
import { Buffer } from 'node:buffer';
import { builtFrom, FILES, PLATFORMS, published, readSources, releaseUrl, sha256, SOURCES } from './pins.mjs';

const HERE = import.meta.dirname;
const PKG = join(HERE, '..');
const OUT = join(HERE, 'out');
const sources = readSources();
const TAG = sources.release.tag;
const say = (m) => stdout.write(`git-native release: ${m}\n`);
const option = (name) => {
  const at = argv.indexOf(name);
  return at > 0 && argv[at + 1] && !argv[at + 1].startsWith('--') ? argv[at + 1] : undefined;
};

/** This platform's files from a release's folder, unpacked into `into` and checked: the module's path. */
function unpack(from, into) {
  const manifest = JSON.parse(readFileSync(join(from, 'git-native.json'), 'utf8'));
  const p = `${platform}-${arch}`;
  const files = manifest.platforms[p];
  if (!files) throw new Error(`The release has no libgit2 for ${p}`);
  mkdirSync(into, { recursive: true });
  for (const [name, want] of Object.entries(files)) {
    const packed = readFileSync(join(from, published(p, name)));
    if (sha256(packed) !== want.sha256 || packed.length !== want.bytes) throw new Error(`${published(p, name)} is not what git-native.json says`);
    const file = brotliDecompressSync(packed);
    if (file.length !== want.size) throw new Error(`${name} unpacked is ${file.length} bytes, not ${want.size}`);
    writeFileSync(join(into, name), file);
  }
  return join(into, 'es-git.node');
}

/** The module loaded as the host loads it under Node, and asked what only Kuraa's additions answer: what it says. */
async function probe(path) {
  const lg = createRequire(import.meta.url)(path);
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-git-native-try-'));
  try {
    const repo = await lg.initRepository(dir);
    // The blob "hello\n", as git names it: the object database is Kuraa's addition (es-git.patch).
    const id = repo.odb().write('Blob', Buffer.from('hello\n'));
    if (id !== 'ce013625030ba8dba906f756967f9e9ca394464a') throw new Error(`a blob written was named ${id}, not as git names it`);
    return `loaded, and wrote a blob as git does (${id.slice(0, 7)})`;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (argv.includes('--collect')) {
  const into = resolve(option('--collect') ?? join(HERE, 'collected'));
  const p = `${platform}-${arch}`;
  // Its build for this computer, as build-es-git.mjs names it (prebuilds/: the name without the ABI).
  const module = join(PKG, 'prebuilds', p, 'kuraa-writer__git-native.node');
  const licences = join(PKG, 'native', `es-git.${p}.LICENSES.txt`);
  for (const f of [module, licences]) if (!existsSync(f)) throw new Error(`No ${f}: build es-git here first (build-es-git.mjs)`);
  mkdirSync(join(into, p), { recursive: true });
  copyFileSync(module, join(into, p, 'es-git.node'));
  copyFileSync(licences, join(into, p, 'LICENSES.txt'));
  say(`${p}: ${await probe(join(into, p, 'es-git.node'))}; collected in ${join(into, p)}`);
  exit(0);
}

if (argv.includes('--pin')) {
  const res = await globalThis.fetch(releaseUrl(TAG, 'git-native.json'), { redirect: 'follow' });
  if (!res.ok) throw new Error(`${TAG}'s git-native.json answered ${res.status}: has the "Dependency: libgit2" workflow published it?`);
  const manifest = await res.json();
  const now = builtFrom();
  if (manifest.commit !== now.commit || manifest.patch !== now.patch) throw new Error(`${TAG} was built from es-git ${manifest.commit.slice(0, 7)} with a patch ${manifest.patch.slice(0, 12)}, not this checkout's ${now.commit.slice(0, 7)} and ${now.patch.slice(0, 12)}`);
  if (manifest.libgit2Patch !== now.libgit2Patch) throw new Error(`${TAG} was built with ${manifest.libgit2Patch ? `a libgit2.patch ${manifest.libgit2Patch.slice(0, 12)}` : 'no libgit2.patch'}, not this checkout's ${now.libgit2Patch.slice(0, 12)}`);
  sources.release = { tag: TAG, commit: manifest.commit, patch: manifest.patch, libgit2Patch: manifest.libgit2Patch, platforms: manifest.platforms };
  writeFileSync(SOURCES, JSON.stringify(sources, null, 2) + '\n');
  say(`pinned ${Object.keys(manifest.platforms).join(', ')} from ${TAG}`);
  exit(0);
}

if (argv.includes('--try')) {
  const from = resolve(argv.slice(2).find((a, i, all) => !a.startsWith('--') && all[i - 1] !== '--into') ?? OUT);
  const given = option('--into');
  const into = given ? resolve(given) : mkdtempSync(join(tmpdir(), 'kuraa-git-native-'));
  try {
    const path = unpack(from, into);
    say(`${platform}-${arch}'s, from ${from}: ${await probe(path)}`);
    if (given && env.GITHUB_ENV) appendFileSync(env.GITHUB_ENV, `KURAA_GIT_NATIVE=${path}\n`);
  } finally {
    if (!given) rmSync(into, { recursive: true, force: true });
  }
  exit(0);
}

if (argv.includes('--pack')) {
  const from = resolve(option('--pack') ?? join(HERE, 'collected'));
  const missing = PLATFORMS.filter((p) => !FILES.every((f) => existsSync(join(from, p, f))));
  if (missing.length) throw new Error(`No build for ${missing.join(', ')} in ${from} (it has ${existsSync(from) ? readdirSync(from).join(', ') : 'nothing'})`);
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  const manifest = { release: TAG, ...builtFrom(), libgit2: sources.esGit.libgit2, platforms: {} };
  for (const p of PLATFORMS) {
    manifest.platforms[p] = {};
    for (const f of FILES) {
      const file = readFileSync(join(from, p, f));
      const packed = brotliCompressSync(file, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_LGWIN]: 24, [constants.BROTLI_PARAM_SIZE_HINT]: file.length } });
      writeFileSync(join(OUT, published(p, f)), packed);
      manifest.platforms[p][f] = { sha256: sha256(packed), bytes: packed.length, size: file.length };
      say(`${published(p, f)}: ${(packed.length / 1e6).toFixed(2)} MB (${(file.length / 1e6).toFixed(2)} MB unpacked)`);
    }
  }
  writeFileSync(join(OUT, 'git-native.json'), JSON.stringify(manifest, null, 2) + '\n');
  const sums = Object.entries(manifest.platforms).flatMap(([p, files]) => Object.entries(files).map(([f, m]) => `${m.sha256}  ${published(p, f)}\n`));
  writeFileSync(join(OUT, 'SHA256SUMS'), sums.join(''));
  say(`${OUT}`);
  exit(0);
}

stdout.write('release.mjs: --collect <dir>, --pack <dir>, --try [<dir>] [--into <folder>], or --pin (see its head)\n');
exit(1);
