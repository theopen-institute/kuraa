// Fetches the Node the Tauri app runs its hub with (src/host.ts, bundled as
// kuraa-desktop.mjs), one per platform and processor, checked against its
// checksum below. Only the `node` program is kept (no npm, headers or docs), at
// src-tauri/binaries/node-<target triple>, where Tauri's bundler takes it as a
// program shipped beside the app's own (externalBin).
//
// Ours where it has been built (decision 0135: build-node.mjs, smaller, with
// English-only ICU and nothing the hub does not use), published as a release of
// its own by the Node workflow, whose checksums are pinned in SLIM below; else
// nodejs.org's (its SHASUMS256.txt's checksums, in OFFICIAL).
//
//   node scripts/fetch-node.mjs                this computer's
//   node scripts/fetch-node.mjs mac-arm64 mac-x64
//   KURAA_NODE=official node scripts/fetch-node.mjs    nodejs.org's, even where ours is pinned
//
// Node is MIT-licensed, with the licences of what it includes in its LICENSE (kept beside it).
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { arch, argv, env, platform, stdout } from 'node:process';

export const NODE_VERSION = '24.23.0';
/** nodejs.org's source archive for it (node-v<version>.tar.xz), which build-node.mjs builds from. */
export const SOURCE_SHA256 = '762120ef4b869f99a4225f6b5c469a6f62e103569b4888ae0f56da82e14b404e';

/** Target → nodejs.org's name for it, Rust's target triple (Tauri's name for the program). */
export const TARGETS = {
  'mac-arm64': ['darwin-arm64', 'aarch64-apple-darwin'],
  'mac-x64': ['darwin-x64', 'x86_64-apple-darwin'],
  'linux-x64': ['linux-x64', 'x86_64-unknown-linux-gnu'],
  'linux-arm64': ['linux-arm64', 'aarch64-unknown-linux-gnu'],
  'win-x64': ['win-x64', 'x86_64-pc-windows-msvc'],
  'win-arm64': ['win-arm64', 'aarch64-pc-windows-msvc'],
};
/** nodejs.org's builds, by target: their archives' sha256 (SHASUMS256.txt). */
const OFFICIAL = {
  'mac-arm64': '4826b81554389e505b393282725544a0dbf3604701d6a1f3701810632200c017',
  'mac-x64': '8013a7c72370838f725c1bd38ca6929b80c55feec57a0503b0eae0ed979558b0',
  'linux-x64': '2fc22187ff0f84142061112bb34fa8e1f5161172f0735b8aa98ba45917fa2369',
  'linux-arm64': '2887a787e600588c0bac69748f8544b5627aff1e6957634225e6f59940297d7b',
  'win-x64': '7f8cb5585b380e593928948c25f94dedea987f5f5a8d51fbbf3b2a1511cc8772',
  'win-arm64': 'aae1d7736df4a9ba8d29aa4e15690b067f3444d19c1988ffddc9edfa7e9fc348',
};
/**
 * Ours (build-node.mjs), where the Node workflow has published them: the Node
 * version they were built from, and each archive's sha256 (its .sha256, as the
 * workflow printed it). A target not here, or NODE_VERSION moved on before the
 * workflow ran for it, gets nodejs.org's. On hold since 24.23.0 (0280): the
 * desktop and mobile hosts are to run on Bare, so nodejs.org's is carried meanwhile.
 */
const SLIM = {
  version: '24.20.0',
  // The release's own number where the Node workflow built this version again with `rebuild`
  // (node-v<version>-kuraa.<rebuild>): a published release does not change (0136).
  rebuild: null,
  sha256: {
    'mac-arm64': 'd45a2a402112da1baee286297ce47169e294217400e532a79705059bdf043c44',
    'mac-x64': '7c9af4a03f903beaa738b0c80c4e19e4b45bc40e55a9c84459c3bc8344c2b55a',
    'linux-x64': '0072f2fa04878c6eada540e2445fae3a2a6c0d57b1a80fbadca2c69c1df5ed45',
    'linux-arm64': 'b35a58639642e7af174ee8612dc7056bbfc8656eb0284babf3d497de2a9c2d87',
    'win-x64': '092d24b9426777c11b059c056727ebebc81c5209fd615608fb22967adb9eea95',
  },
};
const SLIM_RELEASE = `https://github.com/theopen-institute/kuraa/releases/download/node-v${SLIM.version}-kuraa${SLIM.rebuild == null ? '' : `.${SLIM.rebuild}`}/`;
const OS = { darwin: 'mac', win32: 'win', linux: 'linux' };
const BINARIES = resolve(import.meta.dirname, '../src-tauri/binaries');

/** Where a target's Node comes from: its archive's address, its checksum, and the folder inside. */
function source(target) {
  const [name] = TARGETS[target];
  const win = target.startsWith('win-');
  const ext = win ? 'zip' : 'tar.xz';
  const ours = env.KURAA_NODE !== 'official' && SLIM.version === NODE_VERSION && SLIM.sha256[target];
  if (ours) {
    const folder = `node-v${NODE_VERSION}-kuraa-${name}`;
    return { url: `${SLIM_RELEASE}${folder}.${ext}`, sha256: ours, folder, kind: 'ours' };
  }
  const folder = `node-v${NODE_VERSION}-${name}`;
  return { url: `https://nodejs.org/dist/v${NODE_VERSION}/${folder}.${ext}`, sha256: OFFICIAL[target], folder, kind: 'nodejs.org' };
}

export async function fetchNode(target) {
  const entry = TARGETS[target];
  if (!entry) throw new Error(`No Node for ${target} here yet: ${Object.keys(TARGETS).join(', ')}`);
  const [, triple] = entry;
  const win = target.startsWith('win-');
  const out = join(BINARIES, `node-${triple}${win ? '.exe' : ''}`);
  const src = source(target);
  // Fetched again when what it would fetch changed (ours pinned, or another version).
  const stamp = `${out}.version`;
  const want = `${NODE_VERSION} ${src.kind} ${src.sha256}\n`;
  if (existsSync(out) && existsSync(stamp) && readFileSync(stamp, 'utf8') === want) return out;
  stdout.write(`node: ${src.url}\n`);
  const res = await globalThis.fetch(src.url);
  if (!res.ok) throw new Error(`${src.url}: ${res.status}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  const got = createHash('sha256').update(bytes).digest('hex');
  if (got !== src.sha256) throw new Error(`${src.url}: checksum ${got}, expected ${src.sha256}`);
  const tmp = mkdtempSync(join(tmpdir(), 'kuraa-node-'));
  try {
    const archive = join(tmp, win ? 'node.zip' : 'node.tar.xz');
    writeFileSync(archive, bytes);
    // bsdtar (macOS, Windows) reads a zip too; Windows' archives are fetched on Windows.
    execFileSync('tar', ['-xf', archive, '-C', tmp]);
    const dir = join(tmp, src.folder);
    mkdirSync(BINARIES, { recursive: true });
    cpSync(win ? join(dir, 'node.exe') : join(dir, 'bin', 'node'), out);
    chmodSync(out, 0o755);
    cpSync(join(dir, 'LICENSE'), join(BINARIES, 'NODE-LICENSE'));
    writeFileSync(stamp, want);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  return out;
}

if (argv[1] && import.meta.url === pathToFileURL(resolve(argv[1])).href) {
  const targets = argv.slice(2).length ? argv.slice(2) : [`${OS[platform] ?? platform}-${arch}`];
  for (const t of targets) stdout.write(`node: ${await fetchNode(t)} (${source(t).kind}'s)\n`);
}
