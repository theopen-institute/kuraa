// The shell's fingerprint (decision 0145): what code downloaded on its own (a
// release's host and web client, without the rest of the app) must have been
// made for, to run on this app. Everything in the app but that code is the
// shell; its fingerprint is a sha256 of
//
//   the shell's sources       every file git has in src-tauri/ (the Rust program, its configuration,
//                             capabilities, icons, entitlements) and linux/, and the scripts that build
//                             and package the app
//   what it carries, built    build/: the app's own pages and the bridges put in its windows
//   what it carries, fetched  the Node program (by pinned hashes), git as staged, the native addons
//   the code's edges with it  src/host.ts (the messages the shell sends the host, and its events), and
//                             the bridge's contract with the client (packages/client/src/shell.ts,
//                             apps/web/src/shell.ts)
//
// It is by sources and what is fetched by pinned hashes, not by the programs built, which differ from one
// build to the next (signing alone changes them). What it leaves out could let new code run on a shell it
// does not fit, so it takes in more than may matter (a comment in a build script makes a full update),
// never less. The app's version is in none of it: the shell is given the code's.
//
//   node scripts/shell-fingerprint.mjs [target]     this computer's (or mac-arm64, win-x64, …), once staged
//
// Run after stage.mjs and fetch-node.mjs: what it hashes is what they made.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readdirSync, readFileSync, readlinkSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { arch, argv, platform, stdout } from 'node:process';
import { TARGETS } from './fetch-node.mjs';

const ROOT = resolve(import.meta.dirname, '../../..');
const OS = { darwin: 'mac', win32: 'win', linux: 'linux' };

/** The shell's sources, as git has them (read as they are on disk). */
export const SOURCES = [
  'apps/tauri/src-tauri',
  'apps/tauri/linux',
  'apps/tauri/scripts/build.mjs',
  'apps/tauri/scripts/build-node.mjs',
  'apps/tauri/scripts/fetch-git.mjs',
  'apps/tauri/scripts/fetch-node.mjs',
  'apps/tauri/scripts/package-mac.mjs',
  'apps/tauri/scripts/stage.mjs',
  'apps/tauri/scripts/shell-fingerprint.mjs',
  'apps/tauri/src/host.ts',
  'packages/client/src/shell.ts',
  'apps/web/src/shell.ts',
];

const posix = (p) => p.split(sep).join('/');
const sha256 = (data) => createHash('sha256').update(data).digest('hex');

/** Every file under a folder (a link as what it says, not followed), as [path from root, absolute path]. */
function walk(dir, root) {
  if (!existsSync(dir)) throw new Error(`${posix(relative(root, dir))} is not there: stage the app first (pnpm --filter @kuraa/tauri gather)`);
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (lstatSync(p).isDirectory()) out.push(...walk(p, root));
    else out.push([posix(relative(root, p)), p]);
  }
  return out;
}

/** This computer's target (mac-arm64, linux-x64, win-x64, …). */
export const hereTarget = () => `${OS[platform] ?? platform}-${arch}`;

/** Each file the fingerprint takes in, with its sha256: [path, hash], sorted by path. `root`: a checkout (the tests' own). */
export function shellFiles(target = hereTarget(), root = ROOT) {
  const app = join(root, 'apps/tauri');
  const entry = TARGETS[target];
  if (!entry) throw new Error(`No shell for ${target}: ${Object.keys(TARGETS).join(', ')}`);
  // What git has, and new files not yet committed (not those it ignores: build output, staged files).
  const sources = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...SOURCES], { cwd: root, encoding: 'utf8' })
    .split('\0')
    .filter(Boolean)
    .map((f) => [f, join(root, f)]);
  const node = join(app, 'src-tauri/binaries', `node-${entry[1]}${target.startsWith('win-') ? '.exe' : ''}`);
  if (!existsSync(node)) throw new Error(`No Node for ${target}: node apps/tauri/scripts/fetch-node.mjs ${target}`);
  const files = [
    ...sources,
    ...walk(join(app, 'build'), root),
    [posix(relative(root, node)), node],
    ...walk(join(app, 'src-tauri/staged/git'), root),
    ...walk(join(app, 'src-tauri/staged/host/native'), root),
  ];
  const hashes = new Map();
  for (const [path, abs] of files) {
    // A file git has but gone from the disk (deleted, not yet committed) is left out, as it is from the app.
    const st = lstatSync(abs, { throwIfNoEntry: false });
    if (!st) continue;
    hashes.set(path, st.isSymbolicLink() ? sha256(`link:${readlinkSync(abs)}`) : sha256(readFileSync(abs)));
  }
  return [...hashes.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

/** The shell's fingerprint, for a target: a sha256 of each file's path and sha256. */
export function shellFingerprint(target = hereTarget(), root = ROOT) {
  return sha256(shellFiles(target, root).map(([path, hash]) => `${path}\0${hash}\n`).join(''));
}

if (argv[1] && import.meta.url === pathToFileURL(resolve(argv[1])).href) {
  stdout.write(`${shellFingerprint(argv[2])}\n`);
}
