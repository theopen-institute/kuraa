// pnpm release <version> (dev/scripts/release.mjs), run on a copy in a repository
// made for the test, whose origin is a folder beside it. It releases a commit
// tested and nothing merged after it: the release commit and its tag pushed
// alone to its candidate branch, left there for merge-to-main (0228, 0272); and
// dev/scripts/version-only.mjs tells Tauri and Browsers a release commit. It makes nothing when origin
// has the tag, and says how to take back what a refused push leaves (0136). Its notes are drafted on a first run
// and released with, in the tag, once written (0261).
import { execFile, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { execPath } from 'node:process';
import { describe, expect, it } from 'vitest';

const SCRIPT = resolve(import.meta.dirname, '../../../dev/scripts/release.mjs');
const VERSION_ONLY = resolve(import.meta.dirname, '../../../dev/scripts/version-only.mjs');
const ON_CANDIDATE = resolve(import.meta.dirname, '../../../dev/scripts/on-candidate.mjs');
const NOTES_SCRIPT = resolve(import.meta.dirname, '../../../dev/scripts/release-notes.mjs');
const CI_MAIN_SCRIPT = resolve(import.meta.dirname, '../../../dev/scripts/ci-main.mjs');
const TREE_SCRIPT = resolve(import.meta.dirname, '../../../dev/scripts/release-tree.mjs');
const KITS_SCRIPT = resolve(import.meta.dirname, '../../../dev/scripts/kit-versions.mjs');
const TRANSITIONS_SCRIPT = resolve(import.meta.dirname, '../../../dev/scripts/transitions.mjs');
/** Where the packages are (0839, 0844), which kit-versions.mjs imports. */
const FOLDERS_SCRIPT = resolve(import.meta.dirname, '../../../dev/scripts/package-folders.mjs');
const PINS_SCRIPT = resolve(import.meta.dirname, '../../../core/git-native/build/pins.mjs');
const LIBGIT2_SECURITY_SCRIPT = resolve(import.meta.dirname, '../../../core/git-native/build/libgit2-security.mjs');
const PATCH = 'diff --git a/src/lib.rs b/src/lib.rs\n';
const PLATFORMS = ['darwin-arm64', 'darwin-x64', 'win32-x64', 'win32-arm64', 'linux-x64', 'linux-arm64'];
/** sources.json pinning libgit2 built from `patch` (PATCH: the fixture's es-git.patch), for every platform. */
const pinnedSources = (patch = PATCH) => {
  const release = { tag: 'es-git-abc-kuraa.1', commit: 'abc', patch: createHash('sha256').update(patch).digest('hex'), platforms: Object.fromEntries(PLATFORMS.map((p) => [p, {}])) };
  return `${JSON.stringify({ esGit: { commit: 'abc' }, release }, null, 2)}\n`;
};
// Never the settings or hooks of whoever runs the tests, nor a repository it was started in.
const ENV: NodeJS.ProcessEnv = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 'Re Lease', GIT_AUTHOR_EMAIL: 're@example.org', GIT_COMMITTER_NAME: 'Re Lease', GIT_COMMITTER_EMAIL: 're@example.org' };
for (const k of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_COMMON_DIR']) delete ENV[k];
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', env: ENV, stdio: 'pipe' }).trim();

const COMPAT_STUB = `import { spawnSync } from 'node:child_process';
const [, , flag, last, commit] = process.argv;
console.log(\`compat: \${flag} \${last} \${commit}\`);
if (spawnSync('git', ['cat-file', '-e', \`\${commit}:Breaks.md\`]).status === 0) {
  console.log('compat: a break');
  process.exit(1);
}
`;
/** A checkout at version 0.1.0 with the release script in it, and its origin; `other`: a second checkout of the same origin. */
function repository(): { dir: string; origin: string; other: string } {
  const base = mkdtempSync(join(tmpdir(), 'kuraa-release-'));
  const [origin, dir, other] = [join(base, 'origin.git'), join(base, 'checkout'), join(base, 'other')];
  git(base, 'init', '-q', '--bare', '-b', 'main', origin);
  git(base, 'init', '-q', '-b', 'main', dir);
  mkdirSync(join(dir, 'dev/scripts'), { recursive: true });
  mkdirSync(join(dir, 'apps/tauri'), { recursive: true });
  mkdirSync(join(dir, 'core/host/src/peers'), { recursive: true });
  cpSync(SCRIPT, join(dir, 'dev/scripts/release.mjs'));
  cpSync(NOTES_SCRIPT, join(dir, 'dev/scripts/release-notes.mjs'));
  for (const f of ['notes-changed.mjs', 'release-notes-part.mjs']) cpSync(resolve(NOTES_SCRIPT, '..', f), join(dir, 'dev/scripts', f));
  cpSync(CI_MAIN_SCRIPT, join(dir, 'dev/scripts/ci-main.mjs'));
  cpSync(KITS_SCRIPT, join(dir, 'dev/scripts/kit-versions.mjs'));
  cpSync(TREE_SCRIPT, join(dir, 'dev/scripts/release-tree.mjs'));
  cpSync(FOLDERS_SCRIPT, join(dir, 'dev/scripts/package-folders.mjs'));
  // The transitions due once the release is out, said with the notes' draft (0754).
  cpSync(TRANSITIONS_SCRIPT, join(dir, 'dev/scripts/transitions.mjs'));
  // libgit2 pinned for its es-git.patch, every platform (0408).
  mkdirSync(join(dir, 'core/git-native/build'), { recursive: true });
  cpSync(PINS_SCRIPT, join(dir, 'core/git-native/build/pins.mjs'));
  // The carried libgit2 against its line's security releases (0825): this PATCH names no libgit2-sys and es-git's
  // commit `abc` has no lock to read, so it finds no version and stands in the way of nothing.
  cpSync(LIBGIT2_SECURITY_SCRIPT, join(dir, 'core/git-native/build/libgit2-security.mjs'));
  writeFileSync(join(dir, 'core/git-native/build/es-git.patch'), PATCH);
  writeFileSync(join(dir, 'core/git-native/build/sources.json'), pinnedSources());
  // The kits' check against the last release (0434 §7), standing in for dev/scripts/compat.ts: it says what it was
  // asked, and finds a break where the commit has Breaks.md.
  writeFileSync(join(dir, 'dev/scripts/compat.ts'), COMPAT_STUB);
  // What it imports (semver), from this repository's packages, not committed.
  symlinkSync(resolve(import.meta.dirname, '../../../node_modules'), join(dir, 'node_modules'), 'junction');
  writeFileSync(join(dir, '.gitignore'), 'node_modules\n.claude/worktrees/\n');
  writeFileSync(join(dir, 'apps/tauri/package.json'), `${JSON.stringify({ name: 'app', version: '0.1.0' }, null, 2)}\n`);
  writeFileSync(join(dir, 'core/host/src/peers/link.ts'), 'export const PROTOCOL = 1;\n');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'Initial');
  git(dir, 'remote', 'add', 'origin', origin);
  git(dir, 'push', '-q', '-u', 'origin', 'main');
  git(base, 'clone', '-q', origin, other);
  return { dir, origin, other };
}
/** A commit in dir adding name, pushed to origin's main if push. */
function commit(dir: string, name: string, push = false): string {
  writeFileSync(join(dir, `${name}.md`), `${name}.\n`);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', name);
  if (push) git(dir, 'push', '-q', 'origin', 'HEAD:main');
  return git(dir, 'rev-parse', 'HEAD');
}
// Run as a child, not blocking this process: the GitHub the last test makes up answers from here.
const run = (dir: string, args: string[]) =>
  new Promise<{ status: number; said: string }>((done) => {
    const child = execFile(execPath, [join(dir, 'dev/scripts/release.mjs'), ...args], { cwd: dir, env: ENV, encoding: 'utf8' }, (_e, stdout, stderr) =>
      done({ status: child.exitCode ?? 1, said: stdout + stderr }));
  });
// Notes written already (--notes), for a release of a version: what these tests are of is not the notes.
const NOTES = join(mkdtempSync(join(tmpdir(), 'kuraa-release-notes-')), 'notes.md');
writeFileSync(NOTES, '## New\n\n- Things.\n');
const release = (dir: string, ...args: string[]) => run(dir, /^\d/.test(args[0] ?? '') ? [...args, '--notes', NOTES] : args);
/** A release with no notes given: drafted, or taken from release-notes/ (0261). */
const releaseDrafting = (dir: string, ...args: string[]) => run(dir, args);
/** dev/scripts/version-only.mjs's exit in dir: 0, HEAD is a release commit (and, with --released, origin's tag is on it). */
const versionOnly = (dir: string, ...args: string[]) => {
  try {
    execFileSync(execPath, [VERSION_ONLY, ...args], { cwd: dir, env: ENV, stdio: 'ignore' });
    return 0;
  } catch (e) {
    return (e as { status: number }).status;
  }
};
const version = (dir: string, at = 'HEAD') => (JSON.parse(git(dir, 'show', `${at}:apps/tauri/package.json`)) as { version: string }).version;

describe('pnpm release', () => {
  it('pushes the release commit and its tag alone, to its candidate branch, left here for merge-to-main (0272)', async () => {
    const { dir, origin } = repository();
    const pushed = git(dir, 'rev-parse', 'HEAD');
    expect(await release(dir, '0.2.0', '--dry-run')).toMatchObject({ status: 0 });
    expect(git(dir, 'tag', '--list')).toBe('');
    const r = await release(dir, '0.2.0');
    expect(r.said).toContain('release: pushed v0.2.0');
    expect(r.said).toContain('release: v0.2.0 is out, and candidate/v0.2.0 is at it here');
    expect(r.status).toBe(0);
    // On origin: the release commit, the tested commit with the version, on its candidate branch and tagged; main as it was.
    const released = git(origin, 'rev-parse', 'v0.2.0^{commit}');
    expect(git(origin, 'rev-parse', 'candidate/v0.2.0')).toBe(released);
    expect(git(origin, 'rev-parse', `${released}^`)).toBe(pushed);
    expect(git(origin, 'diff', '--name-only', pushed, released)).toBe('apps/tauri/package.json');
    expect(version(origin, released)).toBe('0.2.0');
    expect(git(origin, 'rev-parse', 'main')).toBe(pushed);
    // Here: main untouched; the candidate, in a worktree of its own, at the release commit.
    expect(git(dir, 'rev-parse', 'HEAD')).toBe(pushed);
    expect(git(dir, 'status', '--porcelain')).toBe('');
    const tree = join(dir, '.claude/worktrees/candidate-v0.2.0');
    expect(git(tree, 'rev-parse', 'HEAD')).toBe(released);
    expect(version(tree)).toBe('0.2.0');
    // What Tauri and Browsers skip there: the release commit; not the commit it was made on.
    expect(versionOnly(tree)).toBe(0);
    expect(versionOnly(dir)).toBe(1);
  });

  it('sets the kits’ versions from their tables of points since the last release, in the release commit (0403, step 7)', async () => {
    const { dir, origin, other } = repository();
    const table = (points: string) => `export const POINTS = Object.freeze({\n${points}\n} as const satisfies { readonly [id: string]: string });\n`;
    mkdirSync(join(dir, 'contracts/page-kit/src'), { recursive: true });
    mkdirSync(join(dir, 'contracts/format-kit/src'), { recursive: true });
    writeFileSync(join(dir, 'contracts/page-kit/package.json'), `${JSON.stringify({ name: '@kuraa-writer/page-kit', version: '4.0.0' }, null, 2)}\n`);
    writeFileSync(join(dir, 'contracts/page-kit/src/points.ts'), table("  'kuraa.page': '5.0',\n  'shell.views': '1.0',"));
    writeFileSync(join(dir, 'contracts/format-kit/package.json'), `${JSON.stringify({ name: '@kuraa-writer/format-kit', version: '3.0.0' }, null, 2)}\n`);
    writeFileSync(join(dir, 'contracts/format-kit/src/points.ts'), table("  'kuraa.format': '3.2',"));
    commit(dir, 'Kits', true);
    git(dir, 'tag', '-a', 'v0.1.0', '-m', 'Kuraa 0.1.0');
    git(dir, 'push', '-q', 'origin', 'v0.1.0');
    // page-kit's points move a minor (since 0434 feature-kit has none); format-kit's stay.
    writeFileSync(join(dir, 'contracts/page-kit/src/points.ts'), table("  'kuraa.page': '5.1',\n  'shell.views': '1.1',"));
    const tested = commit(dir, 'Points', true);
    // As built ahead of it, while CI runs (1107): the same files, made of the commit's by the patch.
    const [tree, patch] = execFileSync(execPath, [join(dir, 'dev/scripts/release-tree.mjs'), '0.2.0', tested], { cwd: dir, env: ENV, encoding: 'utf8' }).trim().split('\n').map((l) => l.slice(l.indexOf('=') + 1)) as [string, string];
    git(other, 'fetch', '-q', 'origin');
    git(other, 'checkout', '-q', '--detach', tested);
    execFileSync('git', ['apply', '--cached'], { cwd: other, env: ENV, input: Buffer.from(patch, 'base64') });
    expect(git(other, 'write-tree')).toBe(tree);
    const r = await release(dir, '0.2.0');
    expect(r.said).toContain("@kuraa-writer/page-kit's 4.0.0 → 4.1.0 (kuraa.page 5.0 → 5.1, shell.views 1.0 → 1.1)");
    expect(r.status).toBe(0);
    const released = git(origin, 'rev-parse', 'v0.2.0^{commit}');
    expect(git(origin, 'diff', '--name-only', tested, released).split('\n').sort()).toEqual(['apps/tauri/package.json', 'contracts/page-kit/package.json']);
    expect((JSON.parse(git(origin, 'show', `${released}:contracts/page-kit/package.json`)) as { version: string }).version).toBe('4.1.0');
    expect(git(origin, 'rev-parse', `${released}^{tree}`)).toBe(tree);
    // Still a commit of versions alone, which Tauri and Browsers skip.
    expect(versionOnly(join(dir, '.claude/worktrees/candidate-v0.2.0'))).toBe(0);

    // A point's new major is the kit's: refused while the repository's peer ranges of it do not take it.
    const { dir: next } = repository();
    mkdirSync(join(next, 'contracts/page-kit/src'), { recursive: true });
    mkdirSync(join(next, 'components/acme'), { recursive: true });
    writeFileSync(join(next, 'contracts/page-kit/package.json'), `${JSON.stringify({ name: '@kuraa-writer/page-kit', version: '4.1.0' }, null, 2)}\n`);
    writeFileSync(join(next, 'contracts/page-kit/src/points.ts'), table("  'kuraa.page': '5.1',"));
    writeFileSync(join(next, 'components/acme/package.json'), `${JSON.stringify({ name: 'acme', peerDependencies: { '@kuraa-writer/page-kit': '^4.0.0' } }, null, 2)}\n`);
    commit(next, 'Kits', true);
    git(next, 'tag', '-a', 'v0.1.0', '-m', 'Kuraa 0.1.0');
    git(next, 'push', '-q', 'origin', 'v0.1.0');
    writeFileSync(join(next, 'contracts/page-kit/src/points.ts'), table("  'kuraa.page': '6.0',"));
    commit(next, 'Page 6', true);
    const refused = await release(next, '0.2.0');
    expect(refused.status).not.toBe(0);
    expect(refused.said).toContain('@kuraa-writer/page-kit 5.0.0: components/acme/package.json: "^4.0.0"');
  });

  it('holds the kits to the last release’s, and stops at a break (0434 §7)', async () => {
    const { dir, origin } = repository();
    // No release before it: nothing to hold them to.
    const first = await release(dir, '0.2.0');
    expect(first.status).toBe(0);
    expect(first.said).not.toContain('compat:');
    const broken = commit(dir, 'Breaks', true);
    const r = await release(dir, '0.3.0');
    expect(r.said).toContain(`compat: --release v0.2.0 ${broken}`);
    expect(r.said).toContain(`the kits at ${broken.slice(0, 8)} break an old component against v0.2.0's`);
    expect(r.status).toBe(1);
    expect(git(origin, 'tag', '--list')).toBe('v0.2.0');
  });

  it('leaves out what was merged after the commit released', async () => {
    const { dir, origin, other } = repository();
    const tested = git(dir, 'rev-parse', 'HEAD');
    // Pushed by another computer after the commit tested, and brought in here; and one here, not pushed.
    commit(other, 'More', true);
    git(dir, 'pull', '-q', '--ff-only', 'origin', 'main');
    commit(dir, 'Later');
    const r = await release(dir, '0.2.0', '--at', tested);
    expect(r.status).toBe(0);
    // Main here pushed as the release starts (0416), and what it has after the commit left out.
    expect(r.said).toContain('release: pushed main (1 commits) to origin, as a release starts');
    expect(r.said).toContain("release: leaving out what origin's main has after it, for the next release (2):");
    expect(r.said).toMatch(/ More\n/);
    expect(r.said).toMatch(/ Later\n/);
    const released = git(origin, 'rev-parse', 'v0.2.0^{commit}');
    expect(git(origin, 'rev-parse', `${released}^`)).toBe(tested);
    expect(git(origin, 'ls-tree', '--name-only', released)).not.toMatch(/More|Later/);
    // Main here keeps what it had, untouched.
    expect(git(dir, 'log', '--first-parent', '--format=%s', '-3')).toBe('Later\nMore\nInitial');
    // Without --at (no GitHub to ask): origin's main as it is once main here is pushed, Next with it.
    commit(dir, 'Next');
    const next = await release(dir, '0.3.0', '--untested');
    expect(next.status).toBe(0);
    const third = git(origin, 'rev-parse', 'v0.3.0^{commit}');
    expect(git(origin, 'ls-tree', '--name-only', third)).toMatch(/More[\s\S]*Next/);
  });

  it('releases only a commit of origin’s main or a candidate, and a version above the last released', async () => {
    const { dir } = repository();
    // On a branch of its own: main here is pushed as a release starts (0416), and this with it if it were on main.
    git(dir, 'checkout', '-q', '-b', 'aside');
    const here = commit(dir, 'Unpushed');
    git(dir, 'checkout', '-q', 'main');
    const r = await release(dir, '0.2.0', '--at', here);
    expect(r.status).toBe(1);
    expect(r.said).toContain("is not on origin's main, nor on a candidate branch pushed to origin");
    expect(git(dir, 'tag', '--list')).toBe('');
    expect((await release(dir, '0.2.0', '--at', 'main')).status).toBe(0);
    // 0.2.0 is out, but released from a commit before the version was in main: still not to be released again.
    const again = await release(dir, '0.2.0', '--at', 'origin/main');
    expect(again.said).toContain('v0.2.0 is a tag already');
    // Nor what the last release has already.
    const old = await release(dir, '0.3.0', '--at', 'origin/main');
    expect(old.status).toBe(1);
    expect(old.said).toContain('is in v0.2.0 already');
    commit(dir, 'Second', true);
    const lower = await release(dir, '0.1.5', '--at', 'origin/main');
    expect(lower.said).toContain('0.1.5 is not above the app');
  });

  it('releases no commit that would carry no libgit2; makes its candidate, saying how to pin it there (0408)', async () => {
    const { dir, origin } = repository();
    const build = join(dir, 'core/git-native/build');
    const pushCommit = (message: string) => {
      git(dir, 'add', '-A');
      git(dir, 'commit', '-q', '-m', message);
      git(dir, 'push', '-q', 'origin', 'HEAD:main');
    };
    // es-git.patch changed, its builds not yet published and pinned: as after an addition to es-git (0404).
    writeFileSync(join(build, 'es-git.patch'), `${PATCH}+more\n`);
    pushCommit('An addition to es-git');
    const changed = await release(dir, '0.2.0');
    expect(changed.status).toBe(1);
    expect(changed.said).toContain('would carry no libgit2: es-git-abc-kuraa.1 was built from another es-git commit or es-git.patch than this one');
    expect(changed.said).toContain('"Dependency: libgit2" workflow');
    // A new release.tag, none of its builds pinned yet; untested or not.
    writeFileSync(join(build, 'sources.json'), `${JSON.stringify({ esGit: { commit: 'abc' }, release: { tag: 'es-git-abc-kuraa.2' } }, null, 2)}\n`);
    pushCommit('A new release of libgit2, to publish');
    const none = await release(dir, '0.2.0', '--untested');
    expect(none.status).toBe(1);
    expect(none.said).toContain('none pinned (es-git-abc-kuraa.2)');
    // One platform left out.
    const sources = JSON.parse(pinnedSources(`${PATCH}+more\n`)) as { release: { platforms: Record<string, unknown> } };
    delete sources.release.platforms['win32-arm64'];
    writeFileSync(join(build, 'sources.json'), `${JSON.stringify(sources, null, 2)}\n`);
    pushCommit('Pinned, but for five platforms');
    expect((await release(dir, '0.2.0')).said).toContain('es-git-abc-kuraa.1 has none for win32-arm64');
    expect(git(dir, 'tag', '--list')).toBe('');
    expect(git(origin, 'tag', '--list')).toBe('');
    // A candidate is made all the same, saying what to commit on it before releasing.
    const c = await release(dir, '--candidate', '0.2.0');
    expect(c.status).toBe(0);
    expect(c.said).toContain('release: candidate/v0.2.0 is at');
    expect(c.said).toContain('libgit2 is not pinned for it (es-git-abc-kuraa.1 has none for win32-arm64)');
    expect(c.said).toContain('commit the pin on candidate/v0.2.0 before releasing');
    // Pinned there: released.
    const tree = join(dir, '.claude/worktrees/candidate-v0.2.0');
    writeFileSync(join(tree, 'core/git-native/build/sources.json'), pinnedSources(`${PATCH}+more\n`));
    git(tree, 'commit', '-q', '-am', 'libgit2 pinned');
    git(tree, 'push', '-q', 'origin', 'candidate/v0.2.0');
    const r = await release(dir, '0.2.0');
    expect(r.said).toContain('release: pushed v0.2.0');
    expect(r.status).toBe(0);
  });

  it('makes nothing when origin has the tag already', async () => {
    const { dir, other } = repository();
    git(other, 'tag', '-a', 'v0.2.0', '-m', 'Elsewhere');
    git(other, 'push', '-q', 'origin', 'v0.2.0');
    git(other, 'tag', '-d', 'v0.2.0');
    // Not fetched here yet: the release asks origin.
    const r = await release(dir, '0.2.0');
    expect(r.status).toBe(1);
    expect(r.said).toMatch(/release: v0\.2\.0 is a tag (on origin )?already/);
  });

  it('says how to take back the tag when origin refuses the push, and changes nothing else', async () => {
    const { dir, origin } = repository();
    // Origin takes no version tags from this person (as the repository's ruleset would refuse another's).
    writeFileSync(join(origin, 'hooks/pre-receive'), '#!/bin/sh\necho "tags are the owner\'s to push" >&2\nexit 1\n');
    chmodSync(join(origin, 'hooks/pre-receive'), 0o755);
    const before = git(dir, 'rev-parse', 'HEAD');
    const r = await release(dir, '0.2.0');
    expect(r.status).toBe(1);
    expect(r.said).toContain('release: the push was refused, so nothing is released');
    expect(r.said).toContain('git tag -d v0.2.0');
    expect(version(origin, 'main')).toBe('0.1.0');
    expect(git(origin, 'tag', '--list')).toBe('');
    expect(git(origin, 'branch', '--list')).not.toContain('candidate');
    expect(git(dir, 'rev-parse', 'HEAD')).toBe(before);
    expect(git(dir, 'branch', '--list', 'candidate/*')).toBe('');
    git(dir, 'tag', '-d', 'v0.2.0');
    expect(git(dir, 'tag', '--list')).toBe('');
  });

  it('makes a candidate from main here, pushed for CI, and releases its tip once fixed (0237, 0272)', async () => {
    const { dir, origin, other } = repository();
    commit(other, 'Elsewhere', true); // on origin's main, not here
    git(dir, 'fetch', '-q', 'origin');
    commit(dir, 'Unpushed'); // main here: never pushed to main
    // Only forward (0416): where origin's main has what main here lacks, it stops, pushing nothing.
    const behind = await release(dir, '--candidate', '0.2.0');
    expect(behind.said).toContain("origin's main has commits main here lacks");
    expect(behind.status).toBe(1);
    git(dir, 'merge', '-q', '--no-edit', 'origin/main');
    const tested = git(dir, 'rev-parse', 'HEAD');
    const c = await release(dir, '--candidate', '0.2.0');
    expect(c.said).toContain('release: pushed main (2 commits) to origin, as a release starts');
    expect(c.said).toContain('release: candidate/v0.2.0 is at');
    expect(c.said).toContain('and pushed');
    expect(c.status).toBe(0);
    expect(git(origin, 'rev-parse', 'candidate/v0.2.0')).toBe(tested);
    expect(git(origin, 'rev-parse', 'main')).toBe(tested);
    const tree = join(dir, '.claude/worktrees/candidate-v0.2.0');
    expect(git(tree, 'rev-parse', 'HEAD')).toBe(tested);
    // Once more: there is one already. In origin's main as it is, but not released: kept there.
    expect((await release(dir, '--candidate', '0.2.0')).said).toContain('there is a branch candidate/v0.2.0 here already');
    expect(git(origin, 'rev-parse', 'candidate/v0.2.0')).toBe(tested);
    // Pushed to origin's main by another computer after the candidate: not the release's.
    git(other, 'pull', '-q', '--ff-only');
    commit(other, 'After', true);
    // The fix, committed there and pushed: what CI tests.
    const fixed = commit(tree, 'Fix');
    git(tree, 'push', '-q', 'origin', 'candidate/v0.2.0');
    // Released, with no --at: the candidate's tip.
    const r = await release(dir, '0.2.0');
    expect(r.said).toContain('release: with fixes main does not have (1):');
    expect(r.said).toMatch(/ Fix\n/);
    expect(r.said).toContain('Main gets the version and the fixes by merge-to-main there');
    expect(r.status).toBe(0);
    const released = git(origin, 'rev-parse', 'v0.2.0^{commit}');
    expect(git(origin, 'rev-parse', 'candidate/v0.2.0')).toBe(released);
    expect(git(origin, 'rev-parse', `${released}^`)).toBe(fixed);
    expect(git(origin, 'ls-tree', '--name-only', released)).toMatch(/Fix\.md/);
    expect(git(origin, 'ls-tree', '--name-only', released)).not.toMatch(/After/);
    // The candidate here is at the release, for merge-to-main to bring both; main is left to it.
    expect(git(tree, 'rev-parse', 'HEAD')).toBe(released);
    expect(git(tree, 'status', '--porcelain')).toBe('');
    expect(version(dir)).toBe('0.1.0');
    expect(versionOnly(tree)).toBe(0);
  });

  it('releases a candidate only once it is pushed, at its tip, and starts one only at a commit of main', async () => {
    const { dir } = repository();
    git(dir, 'branch', 'candidate/v0.2.0');
    const tree = join(dir, '.claude/worktrees/c');
    git(dir, 'worktree', 'add', '-q', tree, 'candidate/v0.2.0');
    const unpushed = commit(tree, 'Fix');
    const r = await release(dir, '0.2.0', '--at', unpushed);
    expect(r.status).toBe(1);
    expect(r.said).toContain('nor on a candidate branch pushed to origin');
    const f = await release(dir, '--candidate', '0.2.0', '--at', unpushed);
    expect(f.status).toBe(1);
    expect(f.said).toContain('a candidate starts at a commit of main');
    // A branch of that name already: refused.
    const again = await release(dir, '--candidate', '0.2.0', '--at', 'origin/main');
    expect(again.said).toContain('there is a branch candidate/v0.2.0 here already');
    // Pushed, but released at a commit before its tip: refused.
    git(tree, 'push', '-q', 'origin', 'candidate/v0.2.0');
    const behind = await release(dir, '0.2.0', '--at', 'origin/main');
    expect(behind.status).toBe(1);
    expect(behind.said).toContain("origin's candidate/v0.2.0 is at");
  });

  it('with no candidate, releases main’s tip once it passed Check, Tauri and Browsers (on main, 0470, 0478); a candidate only where it has not', async () => {
    const { dir, origin } = repository();
    const passed = git(dir, 'rev-parse', 'HEAD');
    const browsersFailed = commit(dir, 'Second', true);
    const runs = [...three(passed, 'success', 'success', 'success'), ...three(browsersFailed, 'success', 'success', 'failure')];
    await withGitHub(runs, async () => {
      // A candidate of what passed them all already: none needed.
      const needless = await release(dir, '--candidate', '0.2.0', '--at', passed);
      expect(needless.said).toContain('no candidate needed');
      expect(git(origin, 'branch', '--list')).not.toContain('candidate');
      // Of one that failed: made here, not pushed, for the fix; with how main stands on CI, where it failed first.
      const failed = await release(dir, '--candidate', '0.2.0', '--at', browsersFailed);
      expect(failed.said).toContain('Browsers failed on it');
      expect(failed.said).toContain('release: CI on main, as merged here (0470):');
      expect(failed.status).toBe(0);
      expect(git(origin, 'branch', '--list')).not.toContain('candidate');
      git(dir, 'worktree', 'remove', join(dir, '.claude/worktrees/candidate-v0.2.0'));
      git(dir, 'branch', '-D', 'candidate/v0.2.0');

      // No candidate: main's tip, which failed: refused, saying to make a candidate of it; not an older commit that passed.
      const tipFailed = await release(dir, '0.2.0');
      expect(tipFailed.status).toBe(1);
      expect(tipFailed.said).toContain(`${browsersFailed.slice(0, 8)}, the commit to release, has not passed every workflow`);
      expect(tipFailed.said).toContain('pnpm release --candidate 0.2.0 makes a candidate of it');
      expect(git(origin, 'tag', '--list')).toBe('');
      // Still running on main's tip: refused too (only a candidate is released on green).
      const running = commit(dir, 'Third');
      runs.push(...three(running, 'success', null, null));
      const waiting = await release(dir, '0.2.0');
      expect(waiting.status).toBe(1);
      expect(waiting.said).toContain('Tauri is still running on it');
      // Passed: released, at once.
      runs.push(...three(running, 'success', 'success', 'success'));
      runs.splice(0, runs.length, ...runs.filter((r) => !(r.head_sha === running && r.status !== 'completed')));
      const r = await release(dir, '0.2.0');
      expect(r.said).toContain(`release: releasing ${running.slice(0, 8)} Third`);
      expect(r.status).toBe(0);
      expect(git(origin, 'rev-parse', 'v0.2.0^{commit}^')).toBe(running);
      // Asked for one that has not passed them all: refused, and why.
      const refused = await release(dir, '0.3.0', '--at', browsersFailed);
      expect(refused.status).toBe(1);
      expect(refused.said).toContain('is in v0.2.0 already');
    });
  });

  it('releases a candidate on green with nothing else said (0470): the notes left while CI runs; the token GitHub pushes with asked after', async () => {
    const { dir, origin } = repository();
    expect((await release(dir, '--candidate', '0.2.0')).status).toBe(0);
    const tip = git(origin, 'rev-parse', 'candidate/v0.2.0');
    const runs = three(tip, 'success', null, null);
    // The repository with no RELEASE_PUSH_TOKEN: refused, nothing asked.
    await withGitHub(runs, async () => {
      const missing = await release(dir, '0.2.0');
      expect(missing.status).toBe(1);
      expect(missing.said).toContain('someone/kuraa has no RELEASE_PUSH_TOKEN secret');
      expect(intentOn(origin, tip)).toBe('');
    }, []);
    // One set a year ago: asked, and said.
    const yearAgo = new Date(Date.now() - 360 * 86_400_000).toISOString();
    await withGitHub(runs, async () => {
      const asked = await release(dir, '0.2.0');
      expect(asked.said).toContain('release: v0.2.0 will be released by GitHub once CI passes on candidate/v0.2.0');
      expect(asked.said).toContain('RELEASE_PUSH_TOKEN was set 360 days ago');
      expect(asked.status).toBe(0);
      expect(intentOn(origin, tip)).toBe('Kuraa-Release: v0.2.0\n\n## New\n\n- Things.');
      expect(git(origin, 'tag', '--list')).toBe('');
      // Passed since: released at once, here.
      runs.splice(0, runs.length, ...three(tip, 'success', 'success', 'success'));
      const now = await release(dir, '0.2.0');
      expect(now.said).toContain('release: pushed v0.2.0');
      expect(now.status).toBe(0);
    }, [{ name: 'RELEASE_PUSH_TOKEN', updated_at: yearAgo }]);
  });
});

describe('main and its candidate at one commit (1031)', () => {
  /** dev/scripts/on-candidate.mjs's exit in dir: 0, a candidate on origin is at HEAD. */
  const onCandidate = (dir: string) => {
    try {
      execFileSync(execPath, [ON_CANDIDATE], { cwd: dir, env: ENV, stdio: 'ignore' });
      return 0;
    } catch (e) {
      return (e as { status: number }).status;
    }
  };

  it('pushes the candidate before main, so main’s runs find it there', async () => {
    const { dir, origin } = repository();
    commit(dir, 'Unpushed');
    // Origin refuses main where no candidate is at its commit: what main's runs would find, as they start.
    const hook = join(origin, 'hooks/update');
    mkdirSync(join(origin, 'hooks'), { recursive: true });
    writeFileSync(hook, `#!/bin/sh\n[ "$1" = refs/heads/main ] || exit 0\n[ "$(git rev-parse -q --verify refs/heads/candidate/v0.2.0)" = "$3" ]\n`);
    chmodSync(hook, 0o755);
    const c = await release(dir, '--candidate', '0.2.0');
    expect(c.said).toContain('release: pushed main (1 commits) to origin, as a release starts');
    expect(c.status).toBe(0);
    expect(git(origin, 'rev-parse', 'main')).toBe(git(origin, 'rev-parse', 'candidate/v0.2.0'));
  });

  it('leaves a commit to its candidate only while origin has one at it', () => {
    const { dir } = repository();
    expect(onCandidate(dir)).toBe(1);
    git(dir, 'push', '-q', 'origin', 'HEAD:refs/heads/candidate/v0.2.0');
    expect(onCandidate(dir)).toBe(0);
    // Main moved on, the candidate behind it: main's to test.
    commit(dir, 'Later');
    expect(onCandidate(dir)).toBe(1);
    // Origin not to be asked: tested.
    git(dir, 'remote', 'set-url', 'origin', join(dir, 'nowhere'));
    git(dir, 'checkout', '-q', 'HEAD^');
    expect(onCandidate(dir)).toBe(1);
  });

  it('releases a candidate by its own runs, whatever main’s at its commit say', async () => {
    const { dir, origin } = repository();
    expect((await release(dir, '--candidate', '0.2.0')).status).toBe(0);
    const tip = git(origin, 'rev-parse', 'candidate/v0.2.0');
    const names = ['Check', 'Tauri', 'Browsers'];
    const later = (r: ReturnType<typeof ciRun>) => ({ ...r, created_at: '2026-12-02T00:00:00Z' });
    // Main's passed, and are the newer: the candidate's Browsers failed all the same.
    const runs = [...names.map((n) => later(ciRun(tip, n, 'success'))), ...names.map((n) => ciRun(tip, n, n === 'Browsers' ? 'failure' : 'success', 'completed', 'candidate/v0.2.0'))];
    await withGitHub(runs, async () => {
      const refused = await release(dir, '0.2.0');
      expect(refused.status).toBe(1);
      expect(refused.said).toContain('Browsers failed on it');
      // Main's cancelled, left to the candidate's, which passed: released.
      runs.splice(0, runs.length, ...names.map((n) => later(ciRun(tip, n, 'cancelled'))), ...names.map((n) => ciRun(tip, n, 'success', 'completed', 'candidate/v0.2.0')));
      const r = await release(dir, '0.2.0');
      expect(r.said).toContain('release: pushed v0.2.0');
      expect(r.status).toBe(0);
    });
  });
});

describe('dev/scripts/version-only.mjs', () => {
  it('tells a commit that changes the version alone from one that changes more, or merges', () => {
    const { dir } = repository();
    const app = join(dir, 'apps/tauri/package.json');
    const set = (o: object, m: string) => {
      writeFileSync(app, `${JSON.stringify(o, null, 2)}\n`);
      git(dir, 'commit', '-q', '-am', m);
    };
    set({ name: 'app', version: '0.2.0' }, 'Version');
    expect(versionOnly(dir)).toBe(0);
    set({ name: 'app', version: '0.3.0', dependencies: { a: '1' } }, 'Version and a dependency');
    expect(versionOnly(dir)).toBe(1);
    writeFileSync(app, `${JSON.stringify({ name: 'app', version: '0.4.0' }, null, 2)}\n`);
    writeFileSync(join(dir, 'other.md'), 'Other.\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Version and another file');
    expect(versionOnly(dir)).toBe(1);
    // A merge that brings the version alone to its first parent: still no release commit (it would be main's tip).
    git(dir, 'checkout', '-q', '-b', 'side');
    set({ name: 'app', version: '0.5.0' }, 'Side');
    git(dir, 'checkout', '-q', 'main');
    commit(dir, 'Meanwhile');
    git(dir, 'merge', '-q', '--no-edit', 'side');
    expect(git(dir, 'diff', '--name-only', 'HEAD^', 'HEAD')).toBe('apps/tauri/package.json');
    expect(versionOnly(dir)).toBe(1);
  });

  it('with --released, a release commit only where origin has its version tag on it (0725)', () => {
    const { dir } = repository();
    const app = join(dir, 'apps/tauri/package.json');
    const set = (version: string) => {
      writeFileSync(app, `${JSON.stringify({ name: 'app', version }, null, 2)}\n`);
      git(dir, 'commit', '-q', '-am', `Release v${version}`);
    };
    set('0.2.0');
    // No tag on origin: version alone, but not released (a version-only commit made on main by hand).
    expect(versionOnly(dir)).toBe(0);
    expect(versionOnly(dir, '--released')).toBe(1);
    // The tag on another commit: not this one released.
    git(dir, 'tag', '-a', '-m', 'Elsewhere', 'v0.2.0', 'HEAD^');
    git(dir, 'push', '-q', 'origin', 'v0.2.0');
    expect(versionOnly(dir, '--released')).toBe(1);
    // An annotated tag on it, as pnpm release makes: released, known here only from origin (the local tag removed).
    git(dir, 'push', '-q', 'origin', ':refs/tags/v0.2.0');
    git(dir, 'tag', '-d', 'v0.2.0');
    git(dir, 'tag', '-a', '-m', 'Kuraa 0.2.0', 'v0.2.0');
    git(dir, 'push', '-q', 'origin', 'v0.2.0');
    git(dir, 'tag', '-d', 'v0.2.0');
    expect(versionOnly(dir, '--released')).toBe(0);
    // A lightweight tag will do too.
    set('0.3.0');
    git(dir, 'push', '-q', 'origin', 'HEAD:refs/tags/v0.3.0');
    expect(versionOnly(dir, '--released')).toBe(0);
    // The release merged into a main that moved meanwhile: a merge, tested.
    const released = git(dir, 'rev-parse', 'HEAD');
    git(dir, 'checkout', '-q', 'HEAD~2');
    commit(dir, 'Meanwhile');
    git(dir, 'merge', '-q', '--no-edit', released);
    expect(versionOnly(dir, '--released')).toBe(1);
  });
});

describe('pnpm release, its notes (0261)', () => {
  it('drafts them on a first run, releasing nothing; refuses the draft; releases with them once written, in the tag', async () => {
    const { dir, origin } = repository();
    expect((await release(dir, '0.2.0')).status).toBe(0);
    writeFileSync(join(dir, 'core/host/src/peers/link.ts'), 'export const PROTOCOL = 2;\n');
    mkdirSync(join(dir, 'docs/decisions'), { recursive: true });
    writeFileSync(join(dir, 'docs/decisions/0001-a-thing.md'), '# 0001 · A thing\n\n**Status: built.** Done.\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Merge feature: a thing done');
    git(dir, 'push', '-q', 'origin', 'HEAD:main');

    const drafted = await releaseDrafting(dir, '0.3.0');
    expect(drafted.status).toBe(0);
    expect(drafted.said).toContain('nothing released yet');
    expect(git(origin, 'tag', '--list')).toBe('v0.2.0');
    const file = join(dir, 'release-notes/v0.3.0.md');
    const draft = readFileSync(file, 'utf8');
    expect(draft).toContain('<!-- Drafted by pnpm release from what changed since v0.2.0.');
    expect(draft).toContain('## Update every device');
    expect(draft).toContain('- A thing (0001)');
    expect(draft).toContain('- A thing done');
    expect(draft).not.toContain('Merge release v0.2.0');

    const refused = await releaseDrafting(dir, '0.3.0');
    expect(refused.status).toBe(1);
    expect(refused.said).toContain('are still the draft');
    expect(git(origin, 'tag', '--list')).toBe('v0.2.0');

    writeFileSync(file, '## Update every device\n\n# Not a comment\n\n- A thing.\n');
    const r = await releaseDrafting(dir, '0.3.0');
    expect(r.status).toBe(0);
    // Verbatim: a line that starts with # is kept, not taken for a comment.
    expect(git(origin, 'tag', '--list', '--format=%(contents)', 'v0.3.0')).toBe('Kuraa 0.3.0\n\n## Update every device\n\n# Not a comment\n\n- A thing.');
    expect(existsSync(file)).toBe(false);
    expect(existsSync(join(dir, 'release-notes/v0.3.0.commit'))).toBe(false);
    expect(git(dir, 'status', '--porcelain')).toBe('');
  });

  it('stops once when it would release a commit other than the one they were drafted for, saying what it adds', async () => {
    const { dir, origin } = repository();
    expect((await release(dir, '0.2.0')).status).toBe(0);
    commit(dir, 'First', true);
    expect((await releaseDrafting(dir, '0.3.0')).status).toBe(0);
    writeFileSync(join(dir, 'release-notes/v0.3.0.md'), '- First.\n');
    const later = commit(dir, 'Later', true);
    const stopped = await releaseDrafting(dir, '0.3.0');
    expect(stopped.status).toBe(1);
    expect(stopped.said).toContain('the notes were drafted for');
    expect(stopped.said).toMatch(/What it has besides \(1\):\n\s+\w+ Later/);
    const r = await releaseDrafting(dir, '0.3.0');
    expect(r.status).toBe(0);
    expect(git(origin, 'rev-parse', 'v0.3.0^{commit}^')).toBe(later);
  });

  it('stops at a release origin’s main has and main here lacks, bringing it here; pushes over a merge a release made there (0476)', async () => {
    const { dir, origin } = repository();
    expect((await release(dir, '0.2.0')).status).toBe(0);
    const released = git(origin, 'rev-parse', 'v0.2.0^{commit}');
    // Published: origin's main brought to the release commit (release.yml), its candidate deleted there and, here, gone.
    git(origin, 'update-ref', 'refs/heads/main', released);
    git(origin, 'update-ref', '-d', 'refs/heads/candidate/v0.2.0');
    git(dir, 'worktree', 'remove', join(dir, '.claude/worktrees/candidate-v0.2.0'));
    git(dir, 'branch', '-D', 'candidate/v0.2.0');
    const next = commit(dir, 'Next');
    const lacking = await release(dir, '--candidate', '0.3.0');
    expect(lacking.said).toContain("origin's main has v0.2.0, which main here lacks: pnpm release 0.2.0 brings it here");
    expect(lacking.status).toBe(1);
    expect(git(origin, 'rev-parse', 'main')).toBe(released);
    // With no candidate left anywhere: a worktree at it, for merge-to-main.
    const here = await release(dir, '0.2.0');
    expect(here.said).toContain('release: v0.2.0 is out');
    expect(here.status).toBe(0);
    expect(git(join(dir, '.claude/worktrees/candidate-v0.2.0'), 'rev-parse', 'HEAD')).toBe(released);
    git(dir, 'merge', '-q', '--no-edit', released); // merge-to-main's
    // A merge the next release's publishing made on origin's main, of commits main here has: pushed over.
    const merged = git(dir, 'commit-tree', 'HEAD^{tree}', '-p', released, '-p', next, '-m', 'Merge v0.2.0 into main');
    git(dir, 'push', '-q', 'origin', `${merged}:refs/heads/main`);
    git(dir, 'fetch', '-q', 'origin');
    const c = await release(dir, '--candidate', '0.3.0', '--dry-run');
    expect(c.said).toContain('over the merge a release made there');
    expect(c.status).toBe(0);
    const pushed = await release(dir, '--candidate', '0.3.0');
    expect(pushed.said).toContain('release: pushed main');
    expect(pushed.status).toBe(0);
    expect(git(origin, 'rev-parse', 'main')).toBe(git(dir, 'rev-parse', 'HEAD'));
  });

  it('takes notes written already with --notes, drafting nothing, and leaves the file', async () => {
    const { dir, origin } = repository();
    const r = await release(dir, '0.2.0');
    expect(r.status).toBe(0);
    expect(git(origin, 'tag', '--list', '--format=%(contents)', 'v0.2.0')).toBe('Kuraa 0.2.0\n\n## New\n\n- Things.');
    expect(existsSync(NOTES)).toBe(true);
    expect(existsSync(join(dir, 'release-notes'))).toBe(false);
    // A commit after it (main's tip, released with no candidate, must be one the last release has not: 0470).
    commit(dir, 'Next');
    expect((await run(dir, ['0.3.0', '--notes', join(dir, 'none.md')])).said).toContain('there is no such file');
  });
});

/** A run of a CI workflow as GitHub's API lists it: named as the workflow is now, found by its file. */
const ciRun = (sha: string, name: string, conclusion: string | null, status = 'completed', branch = 'main') => ({ head_branch: branch, name: `CI: ${name}`, path: `.github/workflows/${name.toLowerCase()}.yml`, head_sha: sha, status, conclusion, created_at: '2026-12-01T00:00:00Z', html_url: `https://example.org/${name}` });
/**
 * fn run against a GitHub made up here, whose API lists `runs` as they are when asked (head_sha=… asks for one commit's),
 * and the repository's secrets, `secrets` as they are when asked (none given: it answers as for a token that may not
 * read them).
 */
async function withGitHub<T>(runs: ReturnType<typeof ciRun>[], fn: () => Promise<T>, secrets?: { name: string; updated_at: string }[]): Promise<T> {
  const github = createServer((req, res) => {
    res.setHeader('content-type', 'application/json');
    const url = new URL(req.url ?? '', 'http://x');
    if (url.pathname.endsWith('/actions/secrets')) {
      res.statusCode = secrets ? 200 : 403;
      res.end(JSON.stringify(secrets ? { total_count: secrets.length, secrets } : { message: 'Resource not accessible' }));
      return;
    }
    const sha = url.searchParams.get('head_sha');
    res.end(JSON.stringify({ workflow_runs: sha ? runs.filter((r) => r.head_sha === sha) : runs }));
  });
  await new Promise<void>((ok) => github.listen(0, '127.0.0.1', ok));
  const prior = { GITHUB_API_URL: ENV.GITHUB_API_URL, GITHUB_TOKEN: ENV.GITHUB_TOKEN, GH_TOKEN: ENV.GH_TOKEN };
  ENV.GITHUB_API_URL = `http://127.0.0.1:${(github.address() as AddressInfo).port}`;
  ENV.KURAA_RELEASE_REPO = 'someone/kuraa';
  // A token of the test's own: never the person's (gh's) sent to it, and the same on CI, where gh has none.
  ENV.GITHUB_TOKEN = 'a-token-for-the-test';
  delete ENV.GH_TOKEN;
  try {
    return await fn();
  } finally {
    for (const [k, v] of Object.entries(prior)) {
      if (v === undefined) delete ENV[k];
      else ENV[k] = v;
    }
    delete ENV.KURAA_RELEASE_REPO;
    github.close();
  }
}
/** The note left on commit c of origin for a release on green, or '' where none is. */
const intentOn = (origin: string, c: string) => {
  try {
    return git(origin, 'notes', '--ref=refs/notes/release', 'show', c);
  } catch {
    return '';
  }
};
/** The three on a commit, each as given: a conclusion, or null for still running. */
const three = (sha: string, check: string | null, tauri: string | null, browsers: string | null) =>
  ([['Check', check], ['Tauri', tauri], ['Browsers', browsers]] as const).map(([n, c]) => ciRun(sha, n, c, c ? 'completed' : 'in_progress'));
/** A second checkout of origin able to run the release script (what the workflow's is). */
const withPackages = (other: string) => symlinkSync(resolve(import.meta.dirname, '../../../node_modules'), join(other, 'node_modules'), 'junction');

describe('pnpm release on green (0452)', () => {
  it('asked for: checked now, the notes left on the candidate while CI runs; refused where it failed; released at once where it passed', async () => {
    const { dir, origin } = repository();
    expect((await release(dir, '--candidate', '0.2.0')).status).toBe(0);
    const tip = git(origin, 'rev-parse', 'candidate/v0.2.0');
    const runs = three(tip, 'success', null, null);
    await withGitHub(runs, async () => {
      const asked = await run(dir, ['0.2.0', '--when-green', '--notes', NOTES]);
      expect(asked.said).toContain('release: v0.2.0 will be released by GitHub once CI passes on candidate/v0.2.0');
      expect(asked.said).toContain('Tauri is still running on it');
      expect(asked.status).toBe(0);
      expect(intentOn(origin, tip)).toBe('Kuraa-Release: v0.2.0\n\n## New\n\n- Things.');
      expect(git(origin, 'tag', '--list')).toBe('');
      // Asked again with the notes rewritten: the note on the commit is the new one.
      const rewritten = join(mkdtempSync(join(tmpdir(), 'kuraa-release-notes-')), 'notes.md');
      writeFileSync(rewritten, '## New\n\n- Better things.\n');
      expect((await run(dir, ['0.2.0', '--when-green', '--notes', rewritten])).status).toBe(0);
      expect(intentOn(origin, tip)).toBe('Kuraa-Release: v0.2.0\n\n## New\n\n- Better things.');

      runs.splice(0, runs.length, ...three(tip, 'success', 'failure', null));
      const refused = await run(dir, ['0.2.0', '--when-green', '--notes', NOTES]);
      expect(refused.status).toBe(1);
      expect(refused.said).toContain('Tauri failed on it');

      runs.splice(0, runs.length, ...three(tip, 'success', 'success', 'success'));
      const now = await run(dir, ['0.2.0', '--when-green', '--notes', NOTES]);
      expect(now.said).toContain('release: pushed v0.2.0');
      expect(now.status).toBe(0);
      expect(git(origin, 'rev-parse', 'v0.2.0^{commit}^')).toBe(tip);
    });
  });

  it('released by the workflow (--on-green) once all three pass, with the notes left, a fix pushed since included; nothing where not asked, waiting or failed', async () => {
    const { dir, origin, other } = repository();
    withPackages(other);
    const onGreen = () => run(other, ['0.2.0', '--on-green']);
    expect((await release(dir, '--candidate', '0.2.0')).status).toBe(0);
    const tip = git(origin, 'rev-parse', 'candidate/v0.2.0');
    const runs = three(tip, 'success', null, null);
    await withGitHub(runs, async () => {
      const unasked = await onGreen();
      expect(unasked.said).toContain('v0.2.0 was not asked to be released on green');
      expect(unasked.status).toBe(0);
      expect((await run(dir, ['0.2.0', '--when-green', '--notes', NOTES])).status).toBe(0);

      // A fix pushed to the candidate after the asking: released with the notes left before it.
      const tree = join(dir, '.claude/worktrees/candidate-v0.2.0');
      const fixed = commit(tree, 'Fix');
      git(tree, 'push', '-q', 'origin', 'candidate/v0.2.0');
      runs.splice(0, runs.length, ...three(fixed, 'success', 'success', null));
      const waiting = await onGreen();
      expect(waiting.said).toContain('release: v0.2.0 waits for CI on');
      expect(waiting.said).toContain('Browsers is still running on it');
      expect(waiting.status).toBe(0);
      runs.splice(0, runs.length, ...three(fixed, 'success', 'success', 'failure'));
      const failed = await onGreen();
      expect(failed.said).toContain('v0.2.0 not released on green');
      expect(failed.said).toContain('Browsers failed on it');
      expect(failed.status).toBe(0);
      expect(git(origin, 'tag', '--list')).toBe('');

      runs.splice(0, runs.length, ...three(fixed, 'success', 'success', 'success'));
      const released = await onGreen();
      expect(released.said).toMatch(/release: the notes were left on \w+; pushed to the candidate since \(1\):\n\s+\w+ Fix/);
      expect(released.said).toContain('release: pushed v0.2.0');
      expect(released.said).toContain('release: released on green');
      expect(released.status).toBe(0);
      const at = git(origin, 'rev-parse', 'v0.2.0^{commit}');
      expect(git(origin, 'rev-parse', `${at}^`)).toBe(fixed);
      expect(git(origin, 'rev-parse', 'candidate/v0.2.0')).toBe(at);
      expect(git(origin, 'tag', '--list', '--format=%(contents)', 'v0.2.0')).toBe('Kuraa 0.2.0\n\n## New\n\n- Things.');
      expect(version(origin, at)).toBe('0.2.0');
      // The workflow's checkout made no candidate of its own.
      expect(existsSync(join(other, '.claude/worktrees'))).toBe(false);
      // Once more (the release commit's own runs finishing): released already.
      const again = await onGreen();
      expect(again.said).toContain('release: v0.2.0 is released already');
      expect(again.status).toBe(0);

      // Here, afterwards: the candidate brought to the release, for merge-to-main.
      const here = await run(dir, ['0.2.0']);
      expect(here.said).toContain('release: v0.2.0 is out (released on green, or from another checkout), and candidate/v0.2.0 is at it here');
      expect(here.status).toBe(0);
      expect(git(tree, 'rev-parse', 'HEAD')).toBe(at);
      expect(git(tree, 'status', '--porcelain')).toBe('');
      expect(version(tree)).toBe('0.2.0');
    });
  });

  it('brings the candidate here once origin has deleted its own (the release published)', async () => {
    const { dir, origin, other } = repository();
    withPackages(other);
    expect((await release(dir, '--candidate', '0.2.0')).status).toBe(0);
    const tip = git(origin, 'rev-parse', 'candidate/v0.2.0');
    // Released elsewhere (as on GitHub), then the Release workflow's publish deletes origin's candidate.
    expect((await run(other, ['0.2.0', '--notes', NOTES])).status).toBe(0);
    const at = git(origin, 'rev-parse', 'v0.2.0^{commit}');
    expect(git(origin, 'rev-parse', `${at}^`)).toBe(tip);
    git(origin, 'branch', '-D', 'candidate/v0.2.0');
    const here = await run(dir, ['0.2.0']);
    expect(here.said).toContain('release: v0.2.0 is out (released on green, or from another checkout)');
    expect(here.status).toBe(0);
    expect(git(join(dir, '.claude/worktrees/candidate-v0.2.0'), 'rev-parse', 'HEAD')).toBe(at);
  });
});
