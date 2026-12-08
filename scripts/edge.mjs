// pnpm edge: the desktop app as local main has it, built and run as the person's own, on a Mac.
//
// Builds the app from local main in a worktree of its own, detached (so the checkout it is run from, on any branch,
// is left alone), then quits the Kuraa that is running (the downloaded one, or an earlier edge: one bundle id, one
// at a time) and opens the build. It is the app as released but for two things: it never updates itself (no
// KURAA_UPDATES) and it is not notarized (built here, macOS asks for neither). Its data is the downloaded app's
// (~/Library/Application Support/kuraa, ~/.kuraa, ~/Kuraa Workspaces), as is its bundle id; signed with the
// Developer ID the downloaded app is, it reads that app's Keychain items without asking (keystore.rs). Signed ad hoc
// (no Developer ID here) it works, but the Keychain asks, again after each build.
//
//   pnpm edge              build local main's edge and open it
//   pnpm edge --no-open    build it only
//
// KURAA_EDGE_DIR: the worktree (~/Library/Caches/kuraa-edge; its Rust build is kept there, so later builds are
// quicker). KURAA_SIGN_IDENTITY: the certificate to sign with (the keychain's one Developer ID Application, if unset).
// The app is left in <worktree>/apps/tauri/src-tauri/target/release/bundle/macos/Kuraa.app.
import { execFileSync } from 'node:child_process';
import console from 'node:console';
import { existsSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { setTimeout as sleep } from 'node:timers/promises';

const BUNDLE_ID = 'org.kuraa.desktop';
const open = !process.argv.includes('--no-open');
const say = (line) => console.log(`edge: ${line}`);
const fail = (line) => {
  console.error(`edge: ${line}`);
  process.exit(1);
};
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts }).trim();

if (process.platform !== 'darwin') fail('builds and runs the Mac app: run it on a Mac (elsewhere, see docs/wiki/Desktop-app.md).');

// The repository whose local main is built, whichever of its worktrees this is run from.
const repo = resolve(run('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: import.meta.dirname }), '..');
const git = (...args) => run('git', args, { cwd: repo });
const main = git('rev-parse', '--verify', 'refs/heads/main');
const dir = resolve(process.env.KURAA_EDGE_DIR || join(homedir(), 'Library/Caches/kuraa-edge'));

// The worktree, made once and moved to main's commit each time.
git('worktree', 'prune');
const registered = git('worktree', 'list', '--porcelain')
  .split('\n')
  .filter((l) => l.startsWith('worktree '))
  .map((l) => realpathSync.native(l.slice('worktree '.length)));
if (existsSync(dir) && registered.includes(realpathSync.native(dir))) {
  const changed = run('git', ['status', '--porcelain', '--untracked-files=no'], { cwd: dir });
  if (changed) fail(`${dir} has changes of its own; it only builds main. Undo them (git -C "${dir}" checkout .) and run it again.`);
  run('git', ['checkout', '--quiet', '--detach', main], { cwd: dir });
} else if (existsSync(dir)) {
  fail(`${dir} is there but is not a worktree of ${repo}: move it away, or set KURAA_EDGE_DIR.`);
} else {
  say(`making its worktree in ${dir} (the first build takes a while: Rust from the start)`);
  git('worktree', 'add', '--quiet', '--detach', dir, main);
}
say(`building main at ${main.slice(0, 8)}: ${run('git', ['log', '-1', '--format=%s'], { cwd: dir })}`);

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

const env = { ...process.env };
// Never a release: it does not update itself, sign updates, or wait on notarizing.
for (const name of ['KURAA_UPDATES', 'TAURI_UPDATER_PUBKEY', 'TAURI_SIGNING_PRIVATE_KEY', 'TAURI_SIGNING_PRIVATE_KEY_PASSWORD',
  'APPLE_KEYCHAIN_PROFILE', 'APPLE_ID', 'APPLE_APP_SPECIFIC_PASSWORD', 'APPLE_TEAM_ID', 'APPLE_API_KEY', 'APPLE_API_KEY_ID', 'APPLE_API_ISSUER']) delete env[name];
if (sign) env.KURAA_SIGN_IDENTITY = sign;
else delete env.KURAA_SIGN_IDENTITY;
// On an Apple silicon Mac whose rustup proxy (~/.cargo/bin) is an Intel one, linking fails under Rosetta: the
// arm64 toolchain first.
const arm64 = join(homedir(), '.rustup/toolchains/stable-aarch64-apple-darwin/bin');
if (process.arch === 'arm64' && existsSync(arm64)) env.PATH = `${arm64}:${env.PATH}`;

const inherit = { cwd: dir, env, stdio: 'inherit' };
execFileSync('pnpm', ['install', '--frozen-lockfile'], inherit);
execFileSync('pnpm', ['--filter', '@kuraa-writer/tauri', 'build'], inherit);

const app = join(dir, 'apps/tauri/src-tauri/target/release/bundle/macos/Kuraa.app');
if (!existsSync(app)) fail(`the build made no ${app}`);
say(`built ${app}${sign ? `, signed as ${sign}` : ', signed ad hoc'}`);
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
execFileSync('open', [app], { stdio: 'inherit' });
say(`opened the edge of main (${main.slice(0, 8)}); /Applications' Kuraa is the release again once this one quits`);
