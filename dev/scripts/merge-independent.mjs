// node dev/scripts/merge-independent.mjs <base> <main> <branch>: whether what main brought since base and
// what the branch changed since base reach no test in common (decision 0228). Exit 0: none, and the
// merge of the two needs no test run again; exit 1: they do, or it cannot be told (it says why).
//
// merge-to-main (~/.claude/bin) asks it, when main has moved since a branch was tested
// (`git config claude.mergeIndependent "node dev/scripts/merge-independent.mjs"`), run in the branch's
// worktree with main merged in. It is the question 0193 asks of one change, asked of two: a test
// reached by both may see them meet, one reached by one alone saw that side tested where it was
// made, and the other side's change is nowhere on its path. So the two are taken apart when:
//
//   - a file one side deletes or renames is not named by what the other side changed (an import of
//     it fails where no graph can show it; 0888): neither its path nor its name as an import or a
//     link writes it, it is no index file, and its folder is not gone as a whole;
//   - both do not change one file (but a markdown file of prose: the README, the decision records' index);
//   - neither changes what every test stands on: a package.json beyond its version, the lockfile,
//     a tsconfig, the test and build configs, the browser specs' shared setup;
//   - the unit and integration tests vitest relates to each side's files (its module graph, on the
//     merged tree; and for a script, the tests that name it, as they run it rather than import it)
//     have none in common;
//   - the browser specs e2e-for names for each side (0193) have none in common.
//
// What no test reaches is not looked at here (a type two sides now use differently, say): CI's Check
// runs lint, typecheck and every test on main, as it does for every merge.
import { execFileSync } from 'node:child_process';
import console from 'node:console';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 << 20 }).trim();
const say = (m) => console.log(`merge-independent: ${m}`);
const notIndependent = (m) => {
  say(m);
  process.exit(1);
};

const [base, main, branch] = process.argv.slice(2);
if (!base || !main || !branch) notIndependent('give the merge base, main and the branch');

/** The files a side changed since base: [status, path]. */
const changes = (to) =>
  git('diff', '--name-status', '--no-renames', base, to)
    .split('\n')
    .filter(Boolean)
    .map((l) => l.split('\t'));
const sides = { main: changes(main), branch: changes(branch) };

// A file one side deletes or moves breaks the other only where the other's own changes still name it: what the other
// side did not touch, the deleting side mended and was tested with. So the other side's changed files, as merged, are
// read for its path and for what an import or a link calls it. Where that cannot be told so simply, it stops: an index
// file (imported by its folder's name) or a folder gone as a whole (a move of many files at once).
const CODE = /\.([cm]?[jt]sx?|vue|json|css|html|rs|toml|ya?ml)$/;
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Why the other side's changes may still need the gone file `p`, or nothing. */
function stillNamed(p, other) {
  const name = p.split('/').pop();
  const stem = name.replace(/\.[^.]+$/, '');
  if (/^index$/.test(stem)) return `${p} is an index, imported by its folder's name`;
  if (!existsSync(join(ROOT, dirname(p)))) return `its folder ${dirname(p)} is gone as a whole`;
  // Its path, or its name as an import (`./x`, `../x.js`, `pkg/x`) or a link (`x.png`) writes it.
  const named = new RegExp(`${escape(p.replace(/\.[^.]+$/, ''))}|(^|[/'"\`(])${escape(stem)}(\\.[A-Za-z0-9]+)?['"\`)]|${escape(name)}`);
  for (const q of other) {
    if (!existsSync(join(ROOT, q))) continue;
    if (!CODE.test(q) && !q.endsWith('.md')) continue;
    if (named.test(readFileSync(join(ROOT, q), 'utf8'))) return `${q} names it`;
  }
  return '';
}
for (const [name, files] of Object.entries(sides)) {
  const gone = files.filter(([s]) => s === 'D').map(([, p]) => p);
  const other = sides[name === 'main' ? 'branch' : 'main'].filter(([s]) => s !== 'D').map(([, p]) => p);
  for (const p of gone) {
    const why = stillNamed(p, other);
    if (why) notIndependent(`${name} deletes or moves ${p}, and ${why}`);
  }
}
// Writing for people (the README, the decision records and their index, which most branches add a row to)
// reaches no test, both sides' changes to it merged or not; a test's own fixtures are another matter.
const prose = (p) => p.endsWith('.md') && !/(^|\/)tests?\//.test(p);
const ours = new Set(sides.branch.map(([, p]) => p));
const both = sides.main.map(([, p]) => p).filter((p) => ours.has(p) && !prose(p));
if (both.length) notIndependent(`both change ${both.slice(0, 5).join(', ')}${both.length > 5 ? ', …' : ''}`);

/** A package.json whose change since base is its version alone (a release's, merged into main). */
function versionOnly(path, to) {
  try {
    const strip = (ref) => ({ ...JSON.parse(git('show', `${ref}:${path}`)), version: undefined });
    return JSON.stringify(strip(base)) === JSON.stringify(strip(to));
  } catch {
    return false;
  }
}
const SHARED = [
  /(^|\/)package\.json$/,
  /^pnpm-(lock|workspace)\.yaml$/,
  /^\.npmrc$/,
  /(^|\/)tsconfig[^/]*\.json$/,
  /(^|\/)(vitest|vite|playwright)\.config\.[cm]?[jt]s$/,
  /^eslint\.config\./,
  /^dev\/tests\/e2e\/(?!.*\.spec\.ts$)/,
];
const reach = {};
for (const [name, files] of Object.entries(sides)) {
  const to = name === 'main' ? main : branch;
  const paths = files.map(([, p]) => p).filter((p) => !(p.endsWith('package.json') && versionOnly(p, to)));
  const shared = paths.filter((p) => SHARED.some((re) => re.test(p)));
  if (shared.length) notIndependent(`${name} changes what every test stands on: ${shared.slice(0, 5).join(', ')}`);
  reach[name] = paths.filter((p) => existsSync(join(ROOT, p)));
}
if (!reach.main.length || !reach.branch.length) {
  say('one side changes nothing a test could reach');
  process.exit(0);
}

// The unit and integration tests: vitest's module graph, on this (merged) tree.
const { createVitest } = await import('vitest/node');
const vitest = await createVitest('test', { root: ROOT, watch: false, run: true, passWithNoTests: true }, {}, {});
const related = async (files) => {
  vitest.config.related = files.map((f) => join(ROOT, f));
  return new Set((await vitest.getRelevantTestSpecifications()).map((s) => s.moduleId.slice(ROOT.length + 1)));
};
const failedBefore = await related([]); // the tests that failed last time here, which vitest adds to every answer
const unit = { main: await related(reach.main), branch: await related(reach.branch) };
await vitest.close();
// A script a test runs as a program, not imports (pnpm release, e2e-for): no module graph shows it; a test naming it does.
const tests = git('ls-files', '*.test.ts', '*.spec.ts').split('\n').filter(Boolean);
for (const [name, files] of Object.entries(reach)) {
  for (const f of files.filter((p) => /(^|\/)scripts\/[^/]+\.[cm]?[jt]s$/.test(p))) {
    const named = `scripts/${f.split('/').pop()}`;
    for (const t of tests) if (readFileSync(join(ROOT, t), 'utf8').includes(named)) unit[name].add(t);
  }
}
const inCommon = [...unit.main].filter((t) => unit.branch.has(t) && !failedBefore.has(t));
if (inCommon.length) notIndependent(`both reach ${inCommon.length} test file${inCommon.length > 1 ? 's' : ''}: ${inCommon.slice(0, 8).join(', ')}${inCommon.length > 8 ? ', …' : ''}`);

// The browser specs, as e2e-for chooses them.
const specs = (files) => new Set(execFileSync(process.execPath, [join(ROOT, 'dev/scripts/e2e-for.mjs'), ...files], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split(/\s+/).filter(Boolean));
const e2e = { main: specs(reach.main), branch: specs(reach.branch) };
const specsInCommon = [...e2e.main].filter((s) => e2e.branch.has(s));
if (specsInCommon.length) notIndependent(`both reach the browser spec${specsInCommon.length > 1 ? 's' : ''} ${specsInCommon.join(', ')}`);

say(`no test in common (main's reach ${unit.main.size} test files and ${e2e.main.size} specs, the branch's ${unit.branch.size} and ${e2e.branch.size})`);
process.exit(0);
