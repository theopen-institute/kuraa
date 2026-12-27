// The shell's fingerprint (decision 0145, narrowed by 0223): what code downloaded on its own (a
// release's host and web client, without the rest of the app) must have been made for, to run on
// this app. Everything in the app but that code is the shell; its fingerprint is a sha256 of each
// thing the shell is made from:
//
//   its sources               every file git has in src-tauri/ (the Rust program, its configuration,
//                             capabilities, icons, entitlements) but its tests and their fixtures, and
//                             the scripts that make the app from them (build.mjs; package-mac.mjs, a
//                             Mac's alone) and this one; and what of the repository outside that folder is
//                             compiled into the program (1049): the signer (core/signer, a crate the
//                             shell's depends on by its path) and the rules of what each key signs
//                             that it is built with (core/host/src/signerRoles.json). New code asks
//                             the shell's signer for what its release's signer answers, so code taken
//                             on its own must not meet an older one: 0.38.0's did, and no workspace
//                             opened
//   what it carries, built    build/: the app's own pages and the bridges put in its windows
//   what it carries, fetched  the Node program (by pinned hashes), and everything staged that is not
//                             the code: git, and whatever else is put there (not the native addons,
//                             the code's since 0280)
//
// Not the scripts whose every part of the shell is hashed itself, as it is made (stage.mjs, fetch-*.mjs);
// not the code, nor the code's side of its edges with the shell (src/host.ts,
// the client's shell.ts): a shell made from the same things is the same shell, and the release that
// carries the code carries it whole on that very shell, so code taken on its own is never run on a
// shell its release did not ship it with (0223). Whatever the shell is made from must be in here: what
// is left out could let new code run on a shell it does not fit; so it takes in more than may matter (a
// comment in build.mjs makes a full update), never less.
//
// It is by sources and what is fetched by pinned hashes, not by the programs built, which differ from one
// build to the next (signing alone changes them). The app's version is in none of it: the shell is given
// the code's.
//
//   node scripts/shell-fingerprint.mjs [target]          this computer's (or mac-arm64, win-x64, …), once staged
//   node scripts/shell-fingerprint.mjs --files [target]  each file it takes in, with its sha256
//
// Run after stage.mjs and fetch-node.mjs: what it hashes is what they made.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, readdirSync, readFileSync, readlinkSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { argv, stdout } from 'node:process';
import { TARGETS, hereTarget } from './target.mjs';

const ROOT = resolve(import.meta.dirname, '../../..');

/**
 * What of the repository outside src-tauri is compiled into the shell's program (1049): each crate it depends on by a
 * path, and each file one of them reads in as it is built (`include_str!`). A test holds this list to the crates
 * (code-update.test.ts): a path or a file added there and not here fails it.
 */
export const COMPILED_IN = ['core/signer', 'core/host/src/signerRoles.json'];

/** The shell's sources, as git has them (read as they are on disk). */
export const SOURCES = [
  'apps/tauri/src-tauri',
  'apps/tauri/scripts/build.mjs',
  'apps/tauri/scripts/shell-fingerprint.mjs',
  ...COMPILED_IN,
];

/** A Mac's alone: what makes its app (signing, the disk image). */
const MAC_SOURCES = ['apps/tauri/scripts/package-mac.mjs'];

/**
 * What is in src-tauri but never in an app: the Rust tests (cargo builds them only for `cargo test`) and their
 * fixtures (read only in `#[cfg(test)]` code). A test changed is not a shell changed (0271). linux/ (the container
 * scripts/test-linux.mjs tests in) is not among the sources at all. Nor is the iOS app's own (0399): its entry, built
 * only for a phone, its config and its capability, read only for one, and its page's bridge, put in no computer's
 * window; a change to them changes no computer's app.
 */
export const NOT_THE_SHELL = [
  'apps/tauri/src-tauri/tests',
  'apps/tauri/src-tauri/test-keys',
  'core/signer/tests',
  'apps/tauri/src-tauri/src/mobile.rs',
  'apps/tauri/src-tauri/tauri.ios.conf.json',
  'apps/tauri/src-tauri/capabilities/ios.json',
  'apps/tauri/build/phone-bridge.js',
];

/** The code, in what is staged (code-package.mjs's): the host folder, its native addons too (0280). Everything else staged is the shell's. */
const isCode = (staged) => staged.startsWith('host/');

const posix = (p) => p.split(sep).join('/');
const sha256 = (data) => createHash('sha256').update(data).digest('hex');

/** Every file under a folder (a link as what it says, not followed), as [path from root, absolute path]. */
function walk(dir, root) {
  if (!existsSync(dir)) throw new Error(`${posix(relative(root, dir))} is not there: stage the app first (pnpm --filter @kuraa-writer/tauri gather)`);
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (lstatSync(p).isDirectory()) out.push(...walk(p, root));
    else out.push([posix(relative(root, p)), p]);
  }
  return out;
}

/** Each file the fingerprint takes in, with its sha256: [path, hash], sorted by path. `root`: a checkout (the tests' own). */
export function shellFiles(target = hereTarget(), root = ROOT) {
  const app = join(root, 'apps/tauri');
  const entry = TARGETS[target];
  if (!entry) throw new Error(`No shell for ${target}: ${Object.keys(TARGETS).join(', ')}`);
  // What git has, and new files not yet committed (not those it ignores: build output, staged files).
  const pathspecs = [...SOURCES, ...(target.startsWith('mac-') ? MAC_SOURCES : []), ...NOT_THE_SHELL.map((p) => `:(exclude)${p}`)];
  const sources = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...pathspecs], { cwd: root, encoding: 'utf8' })
    .split('\0')
    .filter(Boolean)
    .map((f) => [f, join(root, f)]);
  const node = join(app, 'src-tauri/binaries', `node-${entry[1]}${target.startsWith('win-') ? '.exe' : ''}`);
  if (!existsSync(node)) throw new Error(`No Node for ${target}: node apps/tauri/scripts/fetch-node.mjs ${target}`);
  const staged = join(app, 'src-tauri/staged');
  // What every shell carries, there before anything is hashed: a fingerprint without it would be another shell's.
  if (!existsSync(join(staged, 'host'))) throw new Error('apps/tauri/src-tauri/staged/host is not there: stage the app first (pnpm --filter @kuraa-writer/tauri gather)');
  const files = [
    ...sources,
    ...walk(join(app, 'build'), root).filter(([path]) => !NOT_THE_SHELL.includes(path)),
    [posix(relative(root, node)), node],
    ...walk(staged, root).filter(([, abs]) => !isCode(posix(relative(staged, abs)))),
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
  const target = argv.slice(2).find((a) => !a.startsWith('--'));
  if (argv.includes('--files')) for (const [path, hash] of shellFiles(target)) stdout.write(`${hash}  ${path}\n`);
  else stdout.write(`${shellFingerprint(target)}\n`);
}
