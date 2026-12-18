// What pnpm edge and pnpm edge:ios share: local main checked out in a worktree of their own, detached (so the
// checkout they are run from, on any branch, is left alone), and the build's environment on a Mac.
import { execFileSync } from 'node:child_process';
import console from 'node:console';
import { existsSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';

export const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts }).trim();

/** Lines said as `<name>: …`; fail says one and exits. */
export function voice(name) {
  return {
    say: (line) => console.log(`${name}: ${line}`),
    fail: (line) => {
      console.error(`${name}: ${line}`);
      process.exit(1);
    },
  };
}

/**
 * The worktree in `dir` (made once, moved to local main's commit each time) of the repository this is run from,
 * whichever of its worktrees that is. Refuses one with changes of its own, or a folder that is not its worktree.
 */
export function mainWorktree(dir, { say, fail, variable }) {
  const repo = resolve(run('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { cwd: import.meta.dirname }), '../..');
  const git = (...args) => run('git', args, { cwd: repo });
  const main = git('rev-parse', '--verify', 'refs/heads/main');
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
    fail(`${dir} is there but is not a worktree of ${repo}: move it away, or set ${variable}.`);
  } else {
    say(`making its worktree in ${dir} (the first build takes a while: Rust from the start)`);
    git('worktree', 'add', '--quiet', '--detach', dir, main);
  }
  say(`building main at ${main.slice(0, 8)}: ${run('git', ['log', '-1', '--format=%s'], { cwd: dir })}`);
  return { repo, main };
}

/**
 * The environment to build in: never a release's (no updates, no update signing, no notarizing; the App Store
 * Connect key kept only where asked, for xcodebuild's profiles), and on an Apple silicon Mac whose rustup proxy
 * (~/.cargo/bin) is an Intel one, the arm64 toolchain first, as linking under Rosetta fails.
 */
export function buildEnv({ keepApiKey = false } = {}) {
  const env = { ...process.env };
  for (const name of ['KURAA_UPDATES', 'TAURI_UPDATER_PUBKEY', 'TAURI_SIGNING_PRIVATE_KEY', 'TAURI_SIGNING_PRIVATE_KEY_PASSWORD',
    'APPLE_KEYCHAIN_PROFILE', 'APPLE_ID', 'APPLE_APP_SPECIFIC_PASSWORD', 'APPLE_TEAM_ID',
    ...(keepApiKey ? [] : ['APPLE_API_KEY', 'APPLE_API_KEY_ID', 'APPLE_API_ISSUER'])]) delete env[name];
  const arm64 = join(homedir(), '.rustup/toolchains/stable-aarch64-apple-darwin/bin');
  if (process.arch === 'arm64' && existsSync(arm64)) env.PATH = `${arm64}:${env.PATH}`;
  return env;
}
