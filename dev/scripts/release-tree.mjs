// The files a release is made of: a tested commit's, with the app's version and the kits' set, and nothing else (0228,
// 0403 step 7). pnpm release commits them; and while CI still runs on a candidate, the workflow "Release: builds ahead"
// (release-ahead.yml, 1107) builds the app from the same files, which the release then takes, told by their tree.
//
//   node dev/scripts/release-tree.mjs <version> <commit>   for that workflow: `tree`, what git calls those files, and
//                                                    `patch`, what makes them of the commit's (a git patch, base64), as
//                                                    lines for GITHUB_OUTPUT
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { kitVersions, withVersion } from './kit-versions.mjs';

export const APP = 'apps/tauri/package.json';

/** The newest version tag: what the next release is above, and its kits' versions are counted from. */
export const lastRelease = (git) => git('tag', '--list', 'v*', '--sort=-v:refname').split('\n').filter(Boolean)[0];

/** A tree: base's, with each file at its path holding its text. Made in an index of its own: no working tree is touched. */
function treeWith(run, base, files) {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-release-'));
  try {
    const env = { ...process.env, GIT_INDEX_FILE: join(dir, 'index') };
    run(['read-tree', base], { env });
    for (const [path, text] of Object.entries(files)) {
      const blob = run(['hash-object', '-w', '--stdin'], { input: text });
      const mode = run(['ls-tree', base, '--', path]).split(/\s/)[0] || '100644';
      run(['update-index', '--add', '--cacheinfo', `${mode},${blob},${path}`], { env });
    }
    return run(['write-tree'], { env });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** A release's tree, `commit`'s with the versions set, and each kit's version, from its table of points since `last`. */
export function releaseTree(run, { commit, version, last }) {
  const show = (rev, path) => run(['show', `${rev}:${path}`], { stdio: ['ignore', 'pipe', 'ignore'] });
  const read = (rev, path) => {
    try {
      return show(rev, path);
    } catch {
      return null;
    }
  };
  const kits = kitVersions(read, last ?? null, commit);
  const files = Object.fromEntries([{ pkg: APP, to: version }, ...kits.filter((k) => k.from !== k.to)].map((k) => [k.pkg, withVersion(`${show(commit, k.pkg)}\n`, k.to)]));
  return { tree: treeWith(run, commit, files), kits };
}

if (import.meta.main) {
  const [version, commit] = process.argv.slice(2);
  if (!version || !commit) throw new Error('Usage: release-tree.mjs <version> <commit>');
  const cwd = resolve(import.meta.dirname, '../..');
  const run = (args, opts = {}) => execFileSync('git', args, { cwd, encoding: 'utf8', ...opts }).trim();
  const { tree } = releaseTree(run, { commit, version, last: lastRelease((...a) => run(a)) });
  const patch = execFileSync('git', ['diff', '--binary', '--full-index', commit, tree], { cwd });
  process.stdout.write(`tree=${tree}\npatch=${patch.toString('base64')}\n`);
}
