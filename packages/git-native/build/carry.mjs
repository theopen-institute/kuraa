// libgit2 carried by a shipped host (the desktop app's stage.mjs, the server's build-server.mjs): each platform's build
// from the release sources.json pins (release.mjs), checked, unpacked into <host>/native/<platform>/ as es-git.node,
// with its licences beside it (es-git.LICENSES.txt), where @kuraa-writer/git-native looks in a shipped host. Each file is
// fetched once per computer, into the user's cache folder (kuraa/git-native/<tag>/), and checked again each time.
//
// libgit2 is the host's only git (0346), and the app brings no git program (0288): a host is never built without it.
// None pinned, pinned builds made from another es-git than this checkout's (its commit or es-git.patch changed since:
// the module would not be the one the host is written against), or none for a platform asked for: refused, saying
// why (0408). KURAA_GIT_NATIVE_LOCAL=1 carries this computer's own build in place of a pinned one (build-es-git.mjs),
// to try a build here: never for a release.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { arch, env, platform } from 'node:process';
import { brotliDecompressSync } from 'node:zlib';
import { Buffer } from 'node:buffer';
import { builtFrom, PIN_HOW, published, readSources, releaseUrl, sha256, unpinned } from './pins.mjs';

const PKG = join(import.meta.dirname, '..');

function cacheDir(tag) {
  const base = platform === 'darwin' ? join(homedir(), 'Library', 'Caches')
    : platform === 'win32' ? (env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'))
      : (env.XDG_CACHE_HOME || join(homedir(), '.cache'));
  return join(base, 'kuraa', 'git-native', tag);
}

/** A release's file, from the cache or fetched into it, checked against its pin: its bytes, unpacked. */
export async function fetched(tag, name, want) {
  const dir = cacheDir(tag);
  const file = join(dir, name);
  let packed = existsSync(file) ? readFileSync(file) : null;
  if (!packed || sha256(packed) !== want.sha256) {
    const url = releaseUrl(tag, name);
    const res = await globalThis.fetch(url, { redirect: 'follow' });
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    packed = Buffer.from(await res.arrayBuffer());
    if (sha256(packed) !== want.sha256 || packed.length !== want.bytes) throw new Error(`${url} is not what sources.json pins`);
    mkdirSync(dir, { recursive: true });
    writeFileSync(`${file}.part`, packed);
    renameSync(`${file}.part`, file);
  }
  const unpacked = brotliDecompressSync(packed);
  if (unpacked.length !== want.size) throw new Error(`${name} unpacked is ${unpacked.length} bytes, not ${want.size}`);
  return unpacked;
}

/**
 * libgit2 for each of `platforms` (Node's names: darwin-arm64, win32-x64…) put in `<host>/native/<platform>/`. Says
 * what it did through `say`; gives the platforms carried, every one asked for. Throws where the pin does not give
 * each of them a build of this checkout's es-git.
 */
export async function carryGitNative(host, platforms, say = () => {}) {
  const { release } = readSources();
  const carried = [];
  if (env.KURAA_GIT_NATIVE_LOCAL === '1') {
    const p = `${platform}-${arch}`;
    const module = join(PKG, 'prebuilds', p, 'kuraa-writer__git-native.node');
    const licences = join(PKG, 'native', `es-git.${p}.LICENSES.txt`);
    if (!platforms.includes(p) || !existsSync(module)) throw new Error(`KURAA_GIT_NATIVE_LOCAL=1, but there is no build of es-git here for ${p} (build-es-git.mjs)`);
    mkdirSync(join(host, 'native', p), { recursive: true });
    writeFileSync(join(host, 'native', p, 'es-git.node'), readFileSync(module));
    if (existsSync(licences)) writeFileSync(join(host, 'native', p, 'es-git.LICENSES.txt'), readFileSync(licences));
    say(`libgit2: this computer's own build for ${p} (KURAA_GIT_NATIVE_LOCAL=1: not for a release)`);
    return [p];
  }
  const why = unpinned(readSources(), builtFrom().patch, platforms);
  if (why) {
    throw new Error(`No libgit2 to carry: ${why}. It is the host's only git (0346), so no host is built without it: ${PIN_HOW}. To try a build here: node packages/git-native/build/build-es-git.mjs, and KURAA_GIT_NATIVE_LOCAL=1`);
  }
  for (const p of platforms) {
    const files = release.platforms[p];
    const dir = join(host, 'native', p);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'es-git.node'), await fetched(release.tag, published(p, 'es-git.node'), files['es-git.node']));
    writeFileSync(join(dir, 'es-git.LICENSES.txt'), await fetched(release.tag, published(p, 'LICENSES.txt'), files['LICENSES.txt']));
    carried.push(p);
  }
  say(`libgit2: ${release.tag} for ${carried.join(', ') || 'none of these platforms'}`);
  return carried;
}
