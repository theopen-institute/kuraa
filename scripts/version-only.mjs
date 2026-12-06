// node scripts/version-only.mjs: whether HEAD is a release commit (pnpm release, 0272): one parent, and nothing
// changed from it but versions: the app's (apps/tauri/package.json's "version"), and the kits' packages' (0403 step 7,
// scripts/kit-versions.mjs). Exits 0 if so, 1 if not, or if its parent is not here to compare with (a shallow checkout
// needs fetch-depth 2).
//
// Tauri, Browsers and iOS skip such a commit on a candidate branch: pnpm release puts it only on a commit that passed
// them, and versions are all it adds. Check runs on it lint, typecheck and the one test that reads the version (0341),
// and starts the Release workflow.
import { execFileSync } from 'node:child_process';
import console from 'node:console';
import process from 'node:process';

const APP = 'apps/tauri/package.json';
/** What a release commit may change, each its "version" alone: the app's, which it always sets, and the kits' (KITS in
 * scripts/kit-versions.mjs, written out here: CI runs this before installing anything). */
const VERSIONED = new Set([APP, ...['format-kit', 'run-kit', 'host-kit', 'page-kit', 'theme-kit', 'language-kit', 'platform-kit', 'prosemirror-kit'].map((k) => `packages/${k}/package.json`)]);
const git = (...args) => execFileSync('git', args, { cwd: process.argv[2] ?? process.cwd(), encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
/** A file at rev, as data, without its version. */
const rest = (rev, file) => {
  const { version: _, ...others } = JSON.parse(git('show', `${rev}:${file}`));
  return JSON.stringify(others);
};

let only;
try {
  const parents = git('rev-list', '--parents', '-n', '1', 'HEAD').split(' ').length - 1;
  const changed = git('diff', '--name-only', 'HEAD^', 'HEAD').split('\n').filter(Boolean);
  only = parents === 1 && changed.includes(APP) && changed.every((f) => VERSIONED.has(f) && rest('HEAD^', f) === rest('HEAD', f));
} catch {
  only = false;
}
console.log(only ? 'version only: a release commit' : 'more than the version');
process.exit(only ? 0 : 1);
