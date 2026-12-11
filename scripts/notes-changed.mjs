// node scripts/notes-changed.mjs [--since <ref>]: whether Kuraa Notes has changed since its last release (0636), so
// that a release of Kuraa releases it too, or leaves it as it was. Its last release is the newest notes-v<version> tag
// in this commit's history (each Kuraa Notes release's own, on the Kuraa release commit it went out with); --since
// names another commit to compare with. It has changed where, between that commit and this one:
//
//   - a file of the notes apps changed (apps/notes-mac, apps/notes-ios), or of what builds their host or carries its
//     libgit2 (packages/host-bare, packages/git-native), their tests aside;
//   - a file the notes host is made of changed: each file of this repository's that esbuild put in its bundle
//     (packages/host-bare/build.mjs --reach: dist/notes.meta.json, its inputs);
//   - a package the bundle is made of is at a version the lockfile there did not have (each input's folder in
//     node_modules/.pnpm names its package and version).
//
// It says which, and, where GitHub Actions runs it, gives release=true|false and since=<tag> as the step's outputs (and
// says so in the run's summary). Nothing before (no notes-v tag): changed, its first release.
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { argv, env, execPath, stdout } from 'node:process';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }).trim();
const say = (m) => stdout.write(`notes-changed: ${m}\n`);
const after = (flag) => (argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : undefined);

/** Always part of Kuraa Notes, whatever the bundle holds: the apps, their host's build, libgit2's build and pins. */
const ALWAYS = ['apps/notes-mac/', 'apps/notes-ios/', 'packages/host-bare/', 'packages/git-native/'];
/** Of those, what no build carries. */
const NEVER = [/\/test\//, /\.test\.ts$/, /\.md$/];

/** The newest notes-v<version> tag in HEAD's history: Kuraa Notes' last release. */
function lastRelease() {
  return git('tag', '--merged', 'HEAD', '--list', 'notes-v*', '--sort=-v:refname').split('\n').find(Boolean);
}

/** A folder of node_modules/.pnpm as its package and version, as the lockfile's packages are named: "@a/b@1.2.3". */
export function packageOf(id) {
  const scoped = id.startsWith('@');
  const at = id.indexOf('@', scoped ? 1 : 0);
  if (at <= 0) return null;
  const name = id.slice(0, at);
  const version = id.slice(at + 1).split('_')[0];
  return `${scoped ? name.replace('+', '/') : name}@${version}`;
}

/** What the notes host's bundle is made of: this repository's files, and the packages (name@version). */
function reach() {
  execFileSync(execPath, [join(ROOT, 'packages/host-bare/build.mjs'), '--reach'], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
  const meta = JSON.parse(readFileSync(join(ROOT, 'packages/host-bare/dist/notes.meta.json'), 'utf8'));
  const files = new Set();
  const packages = new Set();
  for (const input of Object.keys(meta.inputs)) {
    const pnpm = /node_modules\/\.pnpm\/([^/]+)\/node_modules\//.exec(input);
    if (pnpm) {
      const p = packageOf(pnpm[1]);
      // A folder pnpm shortened to a hash: its package unknown, so taken as changed whenever the lockfile is.
      packages.add(p ?? pnpm[1]);
    } else if (!input.includes(':') && !input.includes('node_modules/')) files.add(input);
  }
  return { files, packages };
}

/** Whether Kuraa Notes changed since `since`, and why (the files and packages that did). */
export function changedSince(since) {
  const changed = git('diff', '--name-only', since, 'HEAD').split('\n').filter(Boolean);
  const { files, packages } = reach();
  const why = changed.filter((f) => (ALWAYS.some((p) => f.startsWith(p)) && !NEVER.some((r) => r.test(f))) || files.has(f));
  if (changed.includes('pnpm-lock.yaml')) {
    const lock = git('show', `${since}:pnpm-lock.yaml`);
    const had = (p) => new RegExp(`^  '?${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}'?:`, 'm').test(lock);
    for (const p of [...packages].sort()) if (!had(p)) why.push(`${p} (pnpm-lock.yaml)`);
  }
  return why;
}

if (import.meta.url === `file://${argv[1]}`) {
  const since = after('--since') ?? lastRelease();
  let release;
  let lines;
  if (!since) {
    release = true;
    lines = ['no release of Kuraa Notes before: its first'];
  } else {
    const why = changedSince(since);
    release = why.length > 0;
    lines = release ? [`changed since ${since}, in ${why.length}:`, ...why.slice(0, 40).map((w) => `  ${w}`), ...(why.length > 40 ? [`  and ${why.length - 40} more`] : [])] : [`nothing it is made of changed since ${since}: not released`];
  }
  for (const l of lines) say(l);
  if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `release=${release}\nsince=${since ?? ''}\n`);
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, `**Kuraa Notes:** ${release ? 'released with this Kuraa' : 'not released'}: ${lines[0]}.\n`);
}
