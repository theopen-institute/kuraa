// node dev/scripts/notes-changed.mjs [--since <ref>] [--notes <file>]: whether Kuraa Notes goes out with this release of
// Kuraa, or stays as it was (0636, 1038). Its last release is the newest notes-v<version> tag in this commit's history;
// --since names another commit to compare with, --notes the release's notes (its tag's message). It goes out where, between
// that commit and this one:
//
//   - its own code changed: its apps, and its host's own files (OWN), their tests aside;
//   - what the copies out there would be cut off by changed: the protocol devices speak, the one rooms are led by, or a
//     name a Kuraa must know to save in a workspace (0208);
//   - its last release is WEEKS weeks old: TestFlight's builds open for 90 days;
//   - or the release's notes have a "## Kuraa Notes" section: somebody has judged that it should.
//
// What else changed of what it is made of, most of it the host it shares with Kuraa, does not send it out (1038): pnpm
// release lists it (`shared`), so that a fix its people would feel is seen, and asked about, and the section written.
//
// It says which, and, where GitHub Actions runs it, gives release=true|false and since=<tag> as the step's outputs (and
// says so in the run's summary). Nothing before (no notes-v tag): its first release. What it decides by, git alone says:
// nothing need be installed or built for it.
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { argv, env, execPath, stdout } from 'node:process';
import { fileURLToPath } from 'node:url';
import { hasNotesPart } from './release-notes-part.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');

/** Kuraa Notes' own code: its apps, and what of its host no other app of Kuraa's has. */
export const OWN = ['apps/notes-mac/', 'apps/notes-ios/', 'core/host-bare/src/notes.ts', 'core/host/src/notes-host.ts'];
/** What builds its host and its libgit2: Kuraa's too, so of what the two share. */
const BUILT_BY = ['core/host-bare/', 'core/git-native/'];
/** Of those, what no build carries. */
const NEVER = [/\/test\//, /\.test\.ts$/, /\.md$/];
const LINK = 'core/host/src/peers/link.ts';
const FORMAT = 'core/host/src/workspaceFormat.ts';
/** Released again after this long whatever changed: TestFlight's builds stop opening at 90 days. */
const WEEKS = 9;

const isOf = (paths) => (f) => paths.some((p) => f.startsWith(p)) && !NEVER.some((r) => r.test(f));

/** The names every Kuraa must know to save in a workspace, as workspaceFormat.ts at `src` has them (CORE_FORMAT). */
const formatNames = (src) => [...(/export const CORE_FORMAT\b[^=]*= \{\n([\s\S]*?)\n\};/.exec(src)?.[1] ?? '').matchAll(/^\s+'?([a-z][a-z0-9-]*)'?: '/gm)].map((m) => m[1]);

/**
 * Whether Kuraa Notes goes out with a release of `commit`, with the release's notes `notes` where they are written:
 * `since`, its last release (none: ''), and `why`, what sends it out (empty: it does not go).
 * git(...args) runs git and returns its output, trimmed.
 */
export function notesRelease({ git, commit = 'HEAD', since, notes = '' }) {
  since ??= git('tag', '--merged', commit, '--list', 'notes-v*', '--sort=-v:refname').split('\n').find(Boolean) ?? '';
  if (!since) return { since, why: ['no release of Kuraa Notes before: its first'] };
  const at = (ref, path) => {
    // Asked for by name first: a file not there is no error to print.
    return git('ls-tree', '--name-only', ref, '--', path) ? git('show', `${ref}:${path}`) : '';
  };
  const why = [];
  const own = git('diff', '--name-only', since, commit).split('\n').filter(Boolean).filter(isOf(OWN));
  if (own.length) why.push(`its own code changed: ${own.slice(0, 5).join(', ')}${own.length > 5 ? ` and ${own.length - 5} more` : ''}`);
  const [before, now] = [at(since, LINK), at(commit, LINK)];
  for (const [name, said] of [['PROTOCOL', 'the protocol devices speak'], ['ROOM_PROTOCOL', 'how devices lead a document open on several']]) {
    const [was, is] = [before, now].map((src) => new RegExp(`export const ${name} = (\\d+);`).exec(src)?.[1]);
    // Not read where it was read before: taken as changed, so that a line moved never leaves the copies out there behind.
    if (was !== is) why.push(`${said} changed (${name} ${was ?? '?'} → ${is ?? '?'})`);
  }
  const knew = new Set(formatNames(at(since, FORMAT)));
  const names = formatNames(at(commit, FORMAT));
  const added = names.filter((n) => !knew.has(n));
  if (added.length || (knew.size && !names.length)) why.push(`workspaces need a Kuraa that knows ${added.join(', ') || 'names not read here'} to save in them`);
  const days = (Number(git('log', '-1', '--format=%ct', commit)) - Number(git('log', '-1', '--format=%ct', since))) / 86_400;
  if (days >= WEEKS * 7) why.push(`its last release is ${Math.floor(days)} days old, and TestFlight's builds open for 90`);
  if (hasNotesPart(notes)) why.push('the release\'s notes have a section for it');
  return { since, why };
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
  execFileSync(execPath, [join(ROOT, 'core/host-bare/build.mjs'), '--reach'], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
  const meta = JSON.parse(readFileSync(join(ROOT, 'core/host-bare/dist/notes.meta.json'), 'utf8'));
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

/**
 * What else changed of what Kuraa Notes is made of since `since`, which it shares with Kuraa: the merges that changed it,
 * and its packages now at another version. Needs the packages installed, as esbuild says what its host is made of (as the
 * checkout here has it).
 */
export function shared({ git, commit = 'HEAD', since }) {
  const { files, packages } = reach();
  const own = isOf(OWN);
  const builds = isOf(BUILT_BY);
  const changed = git('diff', '--name-only', since, commit).split('\n').filter(Boolean);
  const paths = changed.filter((f) => !own(f) && (files.has(f) || builds(f)));
  const merges = paths.length ? git('log', '--first-parent', '--format=%s', `${since}..${commit}`, '--', ...paths).split('\n').filter(Boolean) : [];
  const said = merges.filter((s) => !/^(Release v|Merge release v|Merge candidate\/|Merge branch ')/.test(s)).map((s) => s.replace(/^Merge ([^:\s]+: )?/, ''));
  if (changed.includes('pnpm-lock.yaml')) {
    const lock = git('show', `${since}:pnpm-lock.yaml`);
    const had = (p) => new RegExp(`^  '?${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}'?:`, 'm').test(lock);
    for (const p of [...packages].sort()) if (!had(p)) said.push(`${p}, a package`);
  }
  return said;
}

/** What pnpm release says of Kuraa Notes, as lines: that it goes out and why, or what it stays without. */
export function sayNotes({ git, commit, notes }) {
  const { since, why } = notesRelease({ git, commit, notes });
  if (why.length) return ['Kuraa Notes goes out with it (1038):', ...why.map((w) => `  ${w}`)];
  const others = shared({ git, commit, since });
  if (!others.length) return [`Kuraa Notes stays as it is: nothing it is made of changed since ${since}`];
  return [
    `Kuraa Notes stays at ${since} (1038). What it shares with Kuraa changed since, in ${others.length}:`,
    ...others.slice(0, 40).map((s) => `  - ${s.length > 160 ? `${s.slice(0, 160).replace(/\s+\S*$/, '')}…` : s}`),
    ...(others.length > 40 ? [`  and ${others.length - 40} more`] : []),
    '  Where one mends what its people would feel (changes lost, syncing, keys, security), ask the owner whether it goes',
    '  out too: it does where the notes have a "## Kuraa Notes" section. Without one, it stays.',
  ];
}

if (argv[1] && resolve(argv[1]) === fileURLToPath(import.meta.url)) {
  const after = (flag) => (argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : undefined);
  const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 }).trim();
  const file = after('--notes');
  const { since, why } = notesRelease({ git, since: after('--since'), notes: file ? readFileSync(file, 'utf8') : '' });
  const release = why.length > 0;
  for (const l of release ? why : [`nothing sends it out since ${since}: not released`]) stdout.write(`notes-changed: ${l}\n`);
  if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, `release=${release}\nsince=${since}\n`);
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, `**Kuraa Notes:** ${release ? `released with this Kuraa: ${why.join('; ')}` : `not released: it stays at ${since}`}.\n`);
}
