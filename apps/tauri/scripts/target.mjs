// What the app is built for, and where the build is left.
//
//   KURAA_TARGET=mac-x64    the target to build for (as fetch-node.mjs's TARGETS); unset: this computer's
//
//   node scripts/target.mjs           where the build is left (src-tauri/target/…/release)
//   node scripts/target.mjs triple    Rust's name for the target
//
// Another target is a Mac's other processor alone: the release's Intel app is built on Apple silicon (1031), in under
// half the time GitHub's Intel Macs take. Rust, Apple's linker and codesign make either; what is carried (Node, libgit2,
// the native addons) is each target's own, fetched or prebuilt; and Rosetta starts the app made (smoke.mjs).
import { join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { arch, argv, env, platform, stdout } from 'node:process';

/** Target → nodejs.org's name for it, Rust's target triple (Tauri's name for the program). */
export const TARGETS = {
  'mac-arm64': ['darwin-arm64', 'aarch64-apple-darwin'],
  'mac-x64': ['darwin-x64', 'x86_64-apple-darwin'],
  'linux-x64': ['linux-x64', 'x86_64-unknown-linux-gnu'],
  'linux-arm64': ['linux-arm64', 'aarch64-unknown-linux-gnu'],
  'win-x64': ['win-x64', 'x86_64-pc-windows-msvc'],
  'win-arm64': ['win-arm64', 'aarch64-pc-windows-msvc'],
};
const OS = { darwin: 'mac', win32: 'win', linux: 'linux' };
const TARGET_DIR = resolve(import.meta.dirname, '../src-tauri/target');

/** This computer's own target (mac-arm64, linux-x64, win-x64, …). */
const own = (on) => `${OS[on.platform] ?? on.platform}-${on.arch}`;

/** The target the app is built for: KURAA_TARGET's, or this computer's. `on`: a computer (the tests' own). */
export function hereTarget(on = { platform, arch, asked: env.KURAA_TARGET }) {
  const here = own(on);
  const asked = (on.asked || '').trim();
  if (!asked || asked === here) return here;
  if (!TARGETS[asked] || !asked.startsWith('mac-') || !here.startsWith('mac-')) throw new Error(`KURAA_TARGET=${asked} cannot be built on ${here}: only a Mac's app, for either processor, on a Mac`);
  return asked;
}

/** The Rust target to give Tauri, where the app is for another processor than this computer's; else null. */
export function crossTriple(on = { platform, arch, asked: env.KURAA_TARGET }) {
  const target = hereTarget(on);
  return target === own(on) ? null : TARGETS[target][1];
}

/** Where the build is left: cargo puts one for a target it is given in a folder of that target's. */
export function releaseDir(on = { platform, arch, asked: env.KURAA_TARGET }) {
  const triple = crossTriple(on);
  return triple ? join(TARGET_DIR, triple, 'release') : join(TARGET_DIR, 'release');
}

if (argv[1] && import.meta.url === pathToFileURL(resolve(argv[1])).href) {
  // With /, on Windows too: the workflows' bash takes it so.
  stdout.write(`${argv[2] === 'triple' ? TARGETS[hereTarget()][1] : releaseDir().split(sep).join('/')}\n`);
}
