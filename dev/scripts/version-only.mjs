// node dev/scripts/version-only.mjs [--released] [dir]: whether HEAD is a release commit (pnpm release, 0272): one parent,
// and nothing changed from it but versions: the app's (apps/tauri/package.json's "version"), and the kits' packages'
// (0403 step 7, dev/scripts/kit-versions.mjs). Exits 0 if so, 1 if not, or if its parent is not here to compare with (a
// shallow checkout needs fetch-depth 2). With --released, also that it is released: origin's tag v<its version> is on
// it (asked of origin, as a shallow checkout has no tags).
//
// Tauri, Browsers and iOS skip such a commit on a candidate branch: pnpm release puts it only on a commit that passed
// them, and versions are all it adds. Check runs on it lint, typecheck and the one test that reads the version (0341),
// and starts the Release workflow. On main they skip it too where it is released (--released): the Release workflow
// brings main to the release commit once it is published (0476), which would otherwise test again what the candidate
// passed (0725). A release merged into main (main moved meanwhile) is a merge, two parents, and is tested.
import { execFileSync } from 'node:child_process';
import console from 'node:console';
import process from 'node:process';

const args = process.argv.slice(2);
const released = args.includes('--released');
const dir = args.find((a) => !a.startsWith('--')) ?? process.cwd();
const APP = 'apps/tauri/package.json';
/** What a release commit may change, each its "version" alone: the app's, which it always sets, and the kits' (KITS in
 * dev/scripts/kit-versions.mjs, written out here: CI runs this before installing anything). */
const VERSIONED = new Set([APP, ...['format-kit', 'run-kit', 'host-kit', 'page-kit', 'theme-kit', 'language-kit', 'platform-kit', 'prosemirror-kit'].map((k) => `contracts/${k}/package.json`)]);
const git = (...a) => execFileSync('git', a, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
/** A file at rev, as data, without its version. */
const rest = (rev, file) => {
  const { version: _, ...others } = JSON.parse(git('show', `${rev}:${file}`));
  return JSON.stringify(others);
};
/** Whether origin's tag v<HEAD's app version> is on HEAD: its commit, the tag annotated (peeled, ^{}) or not. */
const isReleased = () => {
  const tag = `refs/tags/v${JSON.parse(git('show', `HEAD:${APP}`)).version}`;
  const head = git('rev-parse', 'HEAD');
  return git('ls-remote', 'origin', tag, `${tag}^{}`)
    .split('\n')
    .some((line) => line.startsWith(`${head}\t`));
};

let only;
try {
  const parents = git('rev-list', '--parents', '-n', '1', 'HEAD').split(' ').length - 1;
  const changed = git('diff', '--name-only', 'HEAD^', 'HEAD').split('\n').filter(Boolean);
  only = parents === 1 && changed.includes(APP) && changed.every((f) => VERSIONED.has(f) && rest('HEAD^', f) === rest('HEAD', f));
  if (only && released) only = isReleased();
} catch {
  only = false;
}
console.log(only ? (released ? 'version only: a released release commit' : 'version only: a release commit') : released ? 'not a released release commit' : 'more than the version');
process.exit(only ? 0 : 1);
