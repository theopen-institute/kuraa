// node dev/scripts/reaches-tests.mjs <base> <test file>…: whether what changed since base reaches any of these tests, for a
// CI job that runs them alone to be skipped where nothing does (check.yml's libgit2 on macOS and Windows, 0337).
// Writes `run=true` or `run=false` (for $GITHUB_OUTPUT), and why on stderr. Asked as merge-independent.mjs asks it
// (0228), of one side: true where it cannot be told (no base, a file deleted or moved, what every test stands on
// changed), where vitest's module graph relates a changed file to one of the tests, or where one of them names a
// changed script, which it runs rather than imports. Also true where the CI workflow or libgit2's build changed.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 }).trim();
const answer = (run, why) => {
  process.stderr.write(`reaches-tests: ${run ? 'yes' : 'no'}: ${why}\n`);
  process.stdout.write(`run=${run}\n`);
  process.exit(0);
};

const [base, ...wanted] = process.argv.slice(2);
if (!wanted.length) throw new Error('give the base and the test files');
if (!base || /^0+$/.test(base)) answer(true, 'no base to compare with (a new branch)');
try {
  git('cat-file', '-e', `${base}^{commit}`);
} catch {
  answer(true, `${base} is not in this checkout's history`);
}

const files = git('diff', '--name-status', '--no-renames', base, 'HEAD')
  .split('\n')
  .filter(Boolean)
  .map((l) => l.split('\t'));
const gone = files.filter(([s]) => s === 'D').map(([, p]) => p);
if (gone.length) answer(true, `deletes or moves ${gone.slice(0, 5).join(', ')}`);

/** A package.json whose change since base is its version alone (a release's). */
function versionOnly(path) {
  try {
    const strip = (ref) => ({ ...JSON.parse(git('show', `${ref}:${path}`)), version: undefined });
    return JSON.stringify(strip(base)) === JSON.stringify(strip('HEAD'));
  } catch {
    return false;
  }
}
// What every test stands on (merge-independent.mjs's), with the workflow that runs these and libgit2's build.
const SHARED = [
  /(^|\/)package\.json$/,
  /^pnpm-(lock|workspace)\.yaml$/,
  /^\.npmrc$/,
  /(^|\/)tsconfig[^/]*\.json$/,
  /(^|\/)(vitest|vite|playwright)\.config\.[cm]?[jt]s$/,
  /^eslint\.config\./,
  /^\.github\/workflows\/check\.yml$/,
  /^core\/git-native\/build\//,
];
const paths = files.map(([, p]) => p).filter((p) => !(p.endsWith('package.json') && versionOnly(p)));
const shared = paths.filter((p) => SHARED.some((re) => re.test(p)));
if (shared.length) answer(true, `changes what they stand on: ${shared.slice(0, 5).join(', ')}`);
const reach = paths.filter((p) => existsSync(join(ROOT, p)));
if (!reach.length) answer(false, 'nothing changed that a test could reach');

// A script a test runs as a program: the test names it.
for (const f of reach.filter((p) => /(^|\/)scripts\/[^/]+\.[cm]?[jt]s$/.test(p))) {
  const named = `scripts/${f.split('/').pop()}`;
  const by = wanted.find((t) => readFileSync(join(ROOT, t), 'utf8').includes(named));
  if (by) answer(true, `${by} runs ${named}`);
}

// vitest's module graph.
const { createVitest } = await import('vitest/node');
const vitest = await createVitest('test', { root: ROOT, watch: false, run: true, passWithNoTests: true }, {}, {});
vitest.config.related = reach.map((f) => join(ROOT, f));
const related = new Set((await vitest.getRelevantTestSpecifications()).map((s) => s.moduleId.slice(ROOT.length + 1)));
await vitest.close();
const hit = wanted.filter((t) => related.has(t));
answer(hit.length > 0, hit.length ? `${reach.length} changed file(s) reach ${hit.join(', ')}` : `${reach.length} changed file(s), none reaching these tests`);
