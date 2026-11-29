// pnpm release <version> (scripts/release.mjs), run on a copy in a repository
// made for the test, whose origin is a folder beside it: it makes nothing while
// origin's main has moved on, and says how to take back what a refused push
// leaves (0136).
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { execPath } from 'node:process';
import { describe, expect, it } from 'vitest';

const SCRIPT = resolve(import.meta.dirname, '../../../scripts/release.mjs');
// Never the settings or hooks of whoever runs the tests.
const ENV = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 'Re Lease', GIT_AUTHOR_EMAIL: 're@example.org', GIT_COMMITTER_NAME: 'Re Lease', GIT_COMMITTER_EMAIL: 're@example.org' };
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', env: ENV, stdio: 'pipe' }).trim();

/** A checkout at version 0.1.0 with the release script in it, and its origin; `other`: a second checkout of the same origin. */
function repository(): { dir: string; origin: string; other: string } {
  const base = mkdtempSync(join(tmpdir(), 'kuraa-release-'));
  const [origin, dir, other] = [join(base, 'origin.git'), join(base, 'checkout'), join(base, 'other')];
  git(base, 'init', '-q', '--bare', '-b', 'main', origin);
  git(base, 'init', '-q', '-b', 'main', dir);
  mkdirSync(join(dir, 'scripts'));
  mkdirSync(join(dir, 'apps/tauri'), { recursive: true });
  mkdirSync(join(dir, 'packages/host/src/peers'), { recursive: true });
  cpSync(SCRIPT, join(dir, 'scripts/release.mjs'));
  // What it imports (semver), from this repository's packages, not committed.
  symlinkSync(resolve(import.meta.dirname, '../../../node_modules'), join(dir, 'node_modules'), 'junction');
  writeFileSync(join(dir, '.gitignore'), 'node_modules\n');
  writeFileSync(join(dir, 'apps/tauri/package.json'), `${JSON.stringify({ name: 'app', version: '0.1.0' }, null, 2)}\n`);
  writeFileSync(join(dir, 'packages/host/src/peers/link.ts'), 'export const PROTOCOL = 1;\n');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'Initial');
  git(dir, 'remote', 'add', 'origin', origin);
  git(dir, 'push', '-q', 'origin', 'main');
  git(base, 'clone', '-q', origin, other);
  return { dir, origin, other };
}
const release = (dir: string, ...args: string[]) => {
  const r = spawnSync(execPath, [join(dir, 'scripts/release.mjs'), ...args], { cwd: dir, env: ENV, encoding: 'utf8' });
  return { status: r.status, said: r.stdout + r.stderr };
};
const version = (dir: string, at = 'HEAD') => (JSON.parse(git(dir, 'show', `${at}:apps/tauri/package.json`)) as { version: string }).version;

describe('pnpm release', () => {
  it('commits, tags and pushes both to origin', () => {
    const { dir, origin } = repository();
    expect(release(dir, '0.2.0', '--dry-run')).toMatchObject({ status: 0 });
    expect(version(dir)).toBe('0.1.0');
    const r = release(dir, '0.2.0');
    expect(r.said).toContain('release: pushed v0.2.0');
    expect(r.status).toBe(0);
    expect(version(origin, 'main')).toBe('0.2.0');
    expect(git(origin, 'rev-parse', 'v0.2.0^{commit}')).toBe(git(origin, 'rev-parse', 'main'));
  });

  it('makes nothing while origin’s main has commits this one does not', () => {
    const { dir, other } = repository();
    writeFileSync(join(other, 'more.md'), 'More.\n');
    git(other, 'add', '-A');
    git(other, 'commit', '-q', '-m', 'More');
    git(other, 'push', '-q', 'origin', 'main');
    const before = git(dir, 'rev-parse', 'HEAD');
    const r = release(dir, '0.2.0');
    expect(r.status).toBe(1);
    expect(r.said).toContain("release: origin's main has commits this one does not");
    expect(git(dir, 'rev-parse', 'HEAD')).toBe(before);
    expect(git(dir, 'tag', '--list')).toBe('');
    expect(git(dir, 'status', '--porcelain')).toBe('');
    // Brought in, it releases.
    git(dir, 'pull', '-q', '--rebase', 'origin', 'main');
    expect(release(dir, '0.2.0').status).toBe(0);
  });

  it('makes nothing when origin has the tag already', () => {
    const { dir, other } = repository();
    git(other, 'tag', '-a', 'v0.2.0', '-m', 'Elsewhere');
    git(other, 'push', '-q', 'origin', 'v0.2.0');
    const r = release(dir, '0.2.0');
    expect(r.status).toBe(1);
    expect(r.said).toContain('release: v0.2.0 is a tag on origin already');
    expect(git(dir, 'tag', '--list')).toBe('');
  });

  it('says how to take back the commit and the tag when origin refuses the push', () => {
    const { dir, origin } = repository();
    // Origin takes no version tags from this person (as the repository's ruleset would refuse another's).
    writeFileSync(join(origin, 'hooks/pre-receive'), '#!/bin/sh\necho "tags are the owner\'s to push" >&2\nexit 1\n');
    chmodSync(join(origin, 'hooks/pre-receive'), 0o755);
    const before = git(dir, 'rev-parse', 'HEAD');
    const r = release(dir, '0.2.0');
    expect(r.status).toBe(1);
    expect(r.said).toContain('release: the push was refused, so nothing is released');
    expect(r.said).toContain('git tag -d v0.2.0');
    expect(r.said).toContain('git reset --hard HEAD~1');
    expect(version(origin, 'main')).toBe('0.1.0');
    // What it says to do takes the checkout back to where it was.
    git(dir, 'tag', '-d', 'v0.2.0');
    git(dir, 'reset', '-q', '--hard', 'HEAD~1');
    expect(git(dir, 'rev-parse', 'HEAD')).toBe(before);
  });
});
