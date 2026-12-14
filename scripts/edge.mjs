// pnpm edge: the desktop app as local main has it, built and run as the person's own, on a Mac.
//
// Builds the app from local main in a worktree of its own, detached (so the checkout it is run from, on any branch,
// is left alone), then quits the Kuraa that is running (the downloaded one, or an earlier edge: one bundle id, one
// at a time) and opens the build. It is the app as released but for three things: it never updates itself (no
// KURAA_UPDATES), it is not notarized (built here, macOS asks for neither), and its shell's Rust is optimized less
// (below), for a quicker build. Its data is the downloaded app's
// (~/Library/Application Support/kuraa, ~/.kuraa, ~/Kuraa Workspaces), as is its bundle id; signed with the
// Developer ID the downloaded app is, it reads that app's Keychain items without asking (keystore.rs). Signed ad hoc
// (no Developer ID here) it works, but the Keychain asks, again after each build.
//
//   pnpm edge              build local main's edge and open it
//   pnpm edge --no-open    build it only
//   pnpm edge --attach     build it and run it in this terminal: the host's log, the shell's and the pages' consoles
//                          (KURAA_PAGE_CONSOLE) said here; Ctrl-C quits it as Quit does (again: leaves it running),
//                          r quits it the same way, builds local main again and runs the new build here
//
// KURAA_EDGE_DIR: the worktree (~/Library/Caches/kuraa-edge; its Rust build is kept there, so later builds are
// quicker). KURAA_SIGN_IDENTITY: the certificate to sign with (the keychain's one Developer ID Application, if unset).
// The app is left in <worktree>/apps/tauri/src-tauri/target/release/bundle/macos/Kuraa.app.
import { execFile, execFileSync, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { setTimeout as sleep } from 'node:timers/promises';
import { buildEnv, mainWorktree, run, voice } from './edge-worktree.mjs';

const BUNDLE_ID = 'org.kuraa.desktop';
const open = !process.argv.includes('--no-open');
const attach = process.argv.includes('--attach');
const { say, fail } = voice('edge');

if (process.platform !== 'darwin') fail('builds and runs the Mac app: run it on a Mac (elsewhere, see docs/wiki/Desktop-app.md).');

const dir = resolve(process.env.KURAA_EDGE_DIR || join(homedir(), 'Library/Caches/kuraa-edge'));
let { main } = mainWorktree(dir, { say, fail, variable: 'KURAA_EDGE_DIR' });

// Signed as the downloaded app is, where this keychain has its certificate.
function identity() {
  if (process.env.KURAA_SIGN_IDENTITY) return process.env.KURAA_SIGN_IDENTITY;
  const ids = [...run('security', ['find-identity', '-v', '-p', 'codesigning']).matchAll(/"(Developer ID Application: [^"]+)"/g)].map((m) => m[1]);
  const unique = [...new Set(ids)];
  if (unique.length === 1) return unique[0];
  say(unique.length
    ? `several Developer IDs in the keychain (${unique.join('; ')}): set KURAA_SIGN_IDENTITY to the one to sign with. Signing ad hoc.`
    : 'no Developer ID Application certificate in the keychain: signing ad hoc, so the Keychain will ask for your password.');
  return null;
}
const sign = identity();

const env = buildEnv();
if (sign) env.KURAA_SIGN_IDENTITY = sign;
else delete env.KURAA_SIGN_IDENTITY;

// The shell's Rust without the release's whole-program optimizing (lto, one codegen unit): the pages are built into
// the program, so it is compiled again after any change to them, and that optimizing, on one core, was most of the
// minute it took each build. The program is larger and a little slower, which a shell that mostly hands work to Node and the
// webview does not show. The first build after this setting changes compiles every crate again, once.
env.CARGO_PROFILE_RELEASE_LTO = 'off';
env.CARGO_PROFILE_RELEASE_CODEGEN_UNITS = '16';
env.CARGO_PROFILE_RELEASE_INCREMENTAL = 'true';

const inherit = { cwd: dir, env, stdio: 'inherit' };
const app = join(dir, 'apps/tauri/src-tauri/target/release/bundle/macos/Kuraa.app');
function build() {
  execFileSync('pnpm', ['install', '--frozen-lockfile'], inherit);
  // The app alone (--app): signed, without the release's downloads (the DMG, zip and tarball), which edge never opens.
  execFileSync('pnpm', ['--filter', '@kuraa-writer/tauri', 'run', 'gather'], inherit);
  execFileSync(process.execPath, ['scripts/build.mjs', '--app'], { ...inherit, cwd: join(dir, 'apps/tauri') });
  if (!existsSync(app)) throw new Error(`the build made no ${app}`);
  say(`built ${app}${sign ? `, signed as ${sign}` : ', signed ad hoc'}`);
}
try {
  build();
} catch (e) {
  fail(e.message);
}
if (!open) process.exit(0);

// The Kuraa running quits as Quit does, writing and committing what is pending; never killed.
const running = () => run('osascript', ['-e', `application id "${BUNDLE_ID}" is running`]) === 'true';
if (running()) {
  say('quitting the Kuraa that is running (it saves and commits first)');
  run('osascript', ['-e', `tell application id "${BUNDLE_ID}" to quit`]);
  const until = Date.now() + 120_000;
  while (running()) {
    if (Date.now() > until) fail(`Kuraa is still running after two minutes: quit it yourself, then: open "${app}"`);
    await sleep(500);
  }
}
if (!attach) {
  execFileSync('open', [app], { stdio: 'inherit' });
  say(`opened the edge of main (${main.slice(0, 8)}); /Applications' Kuraa is the release again once this one quits`);
  process.exit(0);
}

// --attach: the app's program run from here, its output (the host's log, the shell's, and the pages' consoles, which
// KURAA_PAGE_CONSOLE asks the pages to send: bridge.rs) on this terminal. In a process group of its own, so Ctrl-C
// reaches this script alone, which quits the app as Quit does, letting it save and commit; it is never killed.
// Where this is a terminal, its keys are read one at a time (raw, so Ctrl-C comes as a key, not a signal, and does
// the same): r quits the app the same way, builds main again, as it is then, and runs the new build here.
const keyed = Boolean(process.stdin.isTTY);
let child = null;
let quitting = false;
let rebuilding = false;
const runningHere = () => child !== null && child.exitCode === null && child.signalCode === null;
// Off while building, so the build's own Ctrl-C (a signal again) stops it and this script.
const keys = (on) => {
  if (!keyed) return;
  process.stdin.setRawMode(on);
  if (on) process.stdin.resume();
  else process.stdin.pause();
};
const quitApp = () => execFile('osascript', ['-e', `tell application id "${BUNDLE_ID}" to quit`], () => undefined);

const quit = () => {
  if (!runningHere()) process.exit(130);
  if (quitting) {
    say('left running; its output is no longer said here (quit it from its menu)');
    process.exit(130);
  }
  quitting = true;
  rebuilding = false;
  say('quitting Kuraa (it saves and commits first); Ctrl-C again leaves it running');
  quitApp();
};

const rebuild = () => {
  if (quitting || rebuilding) return;
  rebuilding = true;
  if (!runningHere()) return again(); // after a build that failed
  say('rebuilding: quitting Kuraa (it saves and commits first), then building main again');
  quitApp();
};

// Main built again, as it is now, and run here; a build that fails leaves r to try again.
function again() {
  keys(false);
  try {
    ({ main } = mainWorktree(dir, { say, fail, variable: 'KURAA_EDGE_DIR' }));
    build();
  } catch (e) {
    rebuilding = false;
    say(`the build failed (${e.message.split('\n')[0]}): r tries again, Ctrl-C leaves`);
    keys(true);
    return;
  }
  rebuilding = false;
  start();
}

function start() {
  const self = spawn(join(app, 'Contents/MacOS/Kuraa'), [], {
    cwd: homedir(),
    env: { ...process.env, KURAA_PAGE_CONSOLE: '1' },
    stdio: ['ignore', 'inherit', 'inherit'],
    detached: true,
  });
  child = self;
  say(`running the edge of main (${main.slice(0, 8)}) here; ${keyed ? 'r rebuilds it, ' : ''}Ctrl-C quits it`);
  self.on('error', (e) => fail(`could not run ${app}: ${e.message}`));
  self.on('exit', (code, signal) => {
    if (rebuilding) {
      say('Kuraa quit; building main again');
      again();
      return;
    }
    say(signal ? `Kuraa stopped (${signal})` : `Kuraa quit${code ? ` (exit ${code})` : ''}; /Applications' Kuraa is the release again`);
    process.exit(code ?? 1);
  });
  keys(true);
  void forward(self);
}

// Started as a program rather than by `open`, it may come up behind this terminal: brought forward once running (and
// only then: told to activate before, AppleScript would start another).
async function forward(self) {
  for (const until = Date.now() + 30_000; Date.now() < until && !quitting && self.exitCode === null; await sleep(500)) {
    if (running()) {
      execFile('osascript', ['-e', `tell application id "${BUNDLE_ID}" to activate`], () => undefined);
      break;
    }
  }
}

if (keyed) {
  process.stdin.on('data', (data) => {
    for (const key of data.toString()) {
      if (key === '\x03') quit();
      else if (key === 'r' || key === 'R') rebuild();
    }
  });
}
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, quit);
start();
