// The kits' package versions, from their tables of points (0403, step 7): what pnpm release sets them to in the release
// commit, beside the app's version. A kit is types and pure helpers; at run time the host's and the page's copy is
// always the one used, so its version is only for its authors, and says which points it describes:
//
//   - a point's major gone up since the last release, or a point gone: the kit's next major;
//   - else a point added, or a point's minor gone up: its next minor;
//   - else as it was.
//
// From the version the kit had at the last release (or has now, where that is newer: set by hand, with its peer
// ranges, for a major). Where the last release has no table (before 0403), each kit takes its next minor; a kit that
// was not there at the last release (host-kit and the rest, 0434) is released at its own version, as it was made.
// feature-kit (since 0434 it describes no point), text-type, feature-ui and component-test carry no point: versioned on
// their own, by hand.
//
//   node scripts/kit-versions.mjs [<since> [<at>]]   what each kit would be released at: since the newest version tag
//                                                    (or <since>), at HEAD (or <at>)
import { execFileSync } from 'node:child_process';
import console from 'node:console';
import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import semver from 'semver';
import { PACKAGE_FOLDERS } from './package-folders.mjs';

const ROOT = resolve(import.meta.dirname, '..');

/** Each kit's package, and the file its table of points (`POINTS`) is in. */
export const KITS = [
  // Each part's kit (0434), its points moved from feature-kit's table.
  ...['host-kit', 'page-kit', 'theme-kit', 'language-kit', 'platform-kit', 'prosemirror-kit'].map((k) => ({ name: `@kuraa-writer/${k}`, pkg: `contracts/${k}/package.json`, table: `contracts/${k}/src/points.ts` })),
  // editor-kit until 0428 step 3: read where it was at a release before the rename.
  { name: '@kuraa-writer/format-kit', pkg: 'contracts/format-kit/package.json', table: 'contracts/format-kit/src/points.ts', former: { pkg: 'packages/editor-kit/package.json', table: 'packages/editor-kit/src/points.ts' } },
  { name: '@kuraa-writer/run-kit', pkg: 'contracts/run-kit/package.json', table: 'contracts/run-kit/src/base.ts' },
];

/** A table of points as its source writes it (`'kuraa.page': '5.1',` in `export const POINTS = Object.freeze({ … })`). */
export function parsePoints(source) {
  const block = /export const POINTS = Object\.freeze\(\{([\s\S]*?)\}\s*as const/.exec(source)?.[1];
  if (!block) return null;
  return Object.fromEntries([...block.matchAll(/^\s*'([^']+)':\s*'(\d+)\.(\d+)',/gm)].map((m) => [m[1], { major: Number(m[2]), minor: Number(m[3]) }]));
}

/** How a kit's points changed from one table to another: 'major', 'minor' or null; and what changed, in words. */
export function pointsChange(before, after) {
  if (!before) return { change: 'minor', why: ['no table of points at the last release'] };
  const why = [];
  let change = null;
  for (const [id, was] of Object.entries(before)) {
    const now = after[id];
    if (!now) {
      why.push(`${id} gone`);
      change = 'major';
    } else if (now.major > was.major) {
      why.push(`${id} ${was.major}.${was.minor} → ${now.major}.${now.minor}`);
      change = 'major';
    } else if (now.major === was.major && now.minor > was.minor) {
      why.push(`${id} ${was.major}.${was.minor} → ${now.major}.${now.minor}`);
      change ??= 'minor';
    }
  }
  for (const [id, now] of Object.entries(after)) {
    if (!before[id]) {
      why.push(`${id} ${now.major}.${now.minor} added`);
      change ??= 'minor';
    }
  }
  return { change, why };
}

/** Where a path of Kuraa's own was before 0844, which moved packages/ into core/, contracts/, components/ and tools/. */
export const beforeGroups = (path) => path.replace(/^(core|contracts|components|tools)\//, 'packages/');

/**
 * Each kit's version to release at: `from` (its package's now), `to`, and why. `read(rev, path)` gives a file at a
 * revision, or null where it is not there; `since` is the last release's tag (null: none). A kit not there is passed over.
 */
export function kitVersions(readThere, since, at) {
  // A revision before 0844 has Kuraa's own in packages/: a file read there where it is not where it is now.
  const read = (rev, path) => readThere(rev, path) ?? readThere(rev, beforeGroups(path));
  return KITS.filter((kit) => read(at, kit.pkg) !== null).map((kit) => {
    const now = JSON.parse(read(at, kit.pkg)).version;
    // A kit new since the last release: at its own version, as made.
    if (since && read(since, kit.pkg) === null && !(kit.former && read(since, kit.former.pkg) !== null)) return { ...kit, from: now, to: now, why: ['new since the last release'] };
    // At the last release under its former name, where it was renamed since.
    const was = since && read(since, kit.pkg) === null && kit.former ? kit.former : kit;
    const thenText = since ? read(since, was.pkg) : null;
    const then = thenText ? JSON.parse(thenText).version : now;
    const before = since ? parsePoints(read(since, was.table) ?? '') : null;
    const after = parsePoints(read(at, kit.table) ?? '');
    if (!after) throw new Error(`${kit.table} at ${at} has no table of points (export const POINTS = Object.freeze({ … }))`);
    const { change, why } = since ? pointsChange(before, after) : { change: null, why: [] };
    const bumped = change ? semver.inc(then, change) : then;
    const to = semver.gt(now, bumped) ? now : bumped;
    return { ...kit, from: now, to, why };
  });
}

/**
 * The repository's peer ranges of a kit that do not take the version it is to be released at (a major): its packages'
 * and the templates', each as `<file>: "<range>"`.
 */
export function rangesNotTaking(read, at, kit, version) {
  const files = [...PACKAGE_FOLDERS, 'templates'].filter((top) => existsSync(join(ROOT, top))).flatMap((top) => readdirSync(join(ROOT, top), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => `${top}/${d.name}/package.json`));
  return files.flatMap((file) => {
    const text = read(at, file);
    const range = text ? JSON.parse(text).peerDependencies?.[kit] : undefined;
    return range && !semver.satisfies(version, range) ? [`${file}: "${range}"`] : [];
  });
}

/** A package.json with its version set, as it is written otherwise. */
export const withVersion = (text, version) => text.replace(/("version":\s*")[^"]+(")/, `$1${version}$2`);

if (import.meta.url === `file://${process.argv[1]}`) {
  const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  const read = (rev, path) => {
    try {
      return git('show', `${rev}:${path}`);
    } catch {
      return null;
    }
  };
  const [givenSince, givenAt = 'HEAD'] = process.argv.slice(2);
  const tags = git('tag', '--list', 'v*', '--sort=-v:refname').split('\n').filter((t) => semver.valid(t.slice(1)));
  const since = givenSince ?? tags[0] ?? null;
  for (const k of kitVersions(read, since, givenAt)) {
    console.log(`${k.name}: ${k.from === k.to ? `${k.to}, as it is` : `${k.from} → ${k.to}`}${k.why.length ? ` (since ${since}: ${k.why.join(', ')})` : ''}`);
    for (const r of rangesNotTaking(read, givenAt, k.name, k.to)) console.log(`  a peer range not taking ${k.to}: ${r}`);
  }
}
