// Fetches the Node the Tauri app runs its hub with (src/host.ts, bundled as
// kuraa-desktop.mjs), one per platform and processor, checked against its
// checksum below. Only the `node` program is kept (no npm, headers or docs), at
// src-tauri/binaries/node-<target triple>, where Tauri's bundler takes it as a
// program shipped beside the app's own (externalBin).
//
// nodejs.org's builds (its SHASUMS256.txt's checksums, in OFFICIAL). Kuraa's own smaller build (0135:
// English-only ICU, nothing the hub does not use) was set aside with its workflow and release in 0280, the
// desktop and mobile hosts being on their way to Bare; git's history has them, should Node stay on the desktop.
//
//   node scripts/fetch-node.mjs                this computer's
//   node scripts/fetch-node.mjs mac-arm64 mac-x64
//
// Node is MIT-licensed, with the licences of what it includes in its LICENSE (kept beside it).
import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { arch, argv, platform, stdout } from 'node:process';

export const NODE_VERSION = '24.23.0';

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
const OS = { darwin: 'mac', win32: 'win', linux: 'linux' };
const BINARIES = resolve(import.meta.dirname, '../src-tauri/binaries');

/** Where a target's Node comes from: its archive's address, its checksum, and the folder inside. */
function source(target) {
  const [name] = TARGETS[target];
  const win = target.startsWith('win-');
  const ext = win ? 'zip' : 'tar.xz';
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
  // Fetched again when what it would fetch changed (another version, or ours before 0280).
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
