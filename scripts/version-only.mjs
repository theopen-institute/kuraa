// node scripts/version-only.mjs: whether HEAD is a release commit (pnpm release, 0272): one parent, and nothing
// changed from it but the app's version (apps/tauri/package.json's "version"). Exits 0 if so, 1 if not, or if its
// parent is not here to compare with (a shallow checkout needs fetch-depth 2).
//
// Tauri, Browsers and iOS skip such a commit on a candidate branch: pnpm release puts it only on a commit that passed
// them, and the version is all it adds. Check runs on it lint, typecheck and the one test that reads the version (0341),
// and starts the Release workflow.
import { execFileSync } from 'node:child_process';
import console from 'node:console';
import process from 'node:process';

const APP = 'apps/tauri/package.json';
const git = (...args) => execFileSync('git', args, { cwd: process.argv[2] ?? process.cwd(), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
/** The file at rev, as data, without its version. */
const rest = (rev) => {
  const { version: _, ...others } = JSON.parse(git('show', `${rev}:${APP}`));
  return JSON.stringify(others);
};

let only;
try {
  const parents = git('rev-list', '--parents', '-n', '1', 'HEAD').split(' ').length - 1;
  const changed = git('diff', '--name-only', 'HEAD^', 'HEAD');
  only = parents === 1 && changed === APP && rest('HEAD^') === rest('HEAD');
} catch {
  only = false;
}
console.log(only ? 'version only: a release commit' : 'more than the version');
process.exit(only ? 0 : 1);
