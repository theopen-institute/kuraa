// A copy that began a history of its own before the workspace's came (0846): its work carried onto the workspace's
// (apart.ts), and nothing written in a copy still waiting for its history (git-state.ts).
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { carriedTree } from '../src/apart.js';
import { HISTORY_AWAITED, pausedBecause, readGitState } from '../src/git-state.js';
import { repositoryAt } from '../src/repositoryAt.js';

const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const dirs: string[] = [];

afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function repo(): string {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-apart-'));
  dirs.push(dir);
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.name', 'Ada');
  git(dir, 'config', 'user.email', 'ada@example.org');
  return dir;
}

function write(dir: string, path: string, text: string): void {
  mkdirSync(join(dir, path, '..'), { recursive: true });
  writeFileSync(join(dir, path), text);
}

describe('a copy’s own history carried onto the workspace’s (0846)', () => {
  it('keeps the workspace’s files, adds the copy’s, and puts a copy’s file that differs beside the workspace’s', async () => {
    const dir = repo();
    write(dir, 'notes.md', '# Notes\n');
    write(dir, 'Interviews/day-one.md', '# Day one\n');
    write(dir, 'Interviews/.kuraa-set.yml', 'kind: set\n');
    write(dir, '.kuraa/workspace.json', '{"name":"Aging Project"}\n');
    write(dir, 'same.md', 'Same.\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'The workspace');
    const theirs = git(dir, 'rev-parse', 'HEAD');
    // The copy's own history: none of the workspace's commits.
    git(dir, 'checkout', '-q', '--orphan', 'own');
    git(dir, 'rm', '-rqf', '.');
    write(dir, 'notes.md', '# My notes\n');
    write(dir, 'Wednesday/visit.md', '# Visit\n');
    write(dir, 'Wednesday/.kuraa-set.yml', 'kind: set\n');
    write(dir, '.kuraa-order', '["Wednesday"]\n');
    write(dir, '.kuraa/workspace.json', '{"name":"Shared workspace"}\n');
    write(dir, 'same.md', 'Same.\n');
    // A file at a name that is a folder in the workspace.
    rmSync(join(dir, 'Interviews'), { recursive: true, force: true });
    write(dir, 'Interviews', 'A file.\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Own');
    const own = git(dir, 'rev-parse', 'HEAD');

    const g = repositoryAt(dir);
    const { tree, carried, beside } = await carriedTree(g, own, theirs, mkdtempSync(join(tmpdir(), 'kuraa-apart-tmp-')));
    const files = git(dir, 'ls-tree', '-r', '--name-only', tree).split('\n');
    const at = (path: string) => git(dir, 'show', `${tree}:${path}`);
    // The workspace's, as it was: its settings and its folders' own files too.
    expect(at('notes.md')).toBe('# Notes');
    expect(at('.kuraa/workspace.json')).toBe('{"name":"Aging Project"}');
    expect(at('Interviews/.kuraa-set.yml')).toBe('kind: set');
    expect(at('Interviews/day-one.md')).toBe('# Day one');
    // The copy's: at its own name where the workspace has none, beside the workspace's where it differs.
    expect(at('Wednesday/visit.md')).toBe('# Visit');
    // A folder's own file and the top's order, where the workspace has none: the copy's.
    expect(at('Wednesday/.kuraa-set.yml')).toBe('kind: set');
    expect(carried).toEqual(['.kuraa-order', 'Wednesday/.kuraa-set.yml', 'Wednesday/visit.md']);
    const besideNotes = `notes.conflict-${own.slice(0, 7)}.md`;
    expect(at(besideNotes)).toBe('# My notes');
    // The file at a name that is a folder in the workspace: beside it too.
    expect(at(`Interviews.conflict-${own.slice(0, 7)}`)).toBe('A file.');
    expect(beside).toEqual([`Interviews.conflict-${own.slice(0, 7)}`, besideNotes]);
    // Nothing the same twice.
    expect(files.filter((f) => f.startsWith('same'))).toEqual(['same.md']);
  });
});

describe('a copy waiting for its history (0846)', () => {
  it('writes nothing until its branch has a commit, and goes on once it has', async () => {
    const dir = repo();
    const gitDir = join(dir, '.git');
    const state = () => readGitState(gitDir, (p) => join(dir, p), () => true);
    // A folder with no commit yet, not made to wait: written in, as ever (a folder opened).
    expect(pausedBecause(await state())).toBeNull();
    mkdirSync(join(gitDir, 'kuraa'), { recursive: true });
    writeFileSync(join(gitDir, 'kuraa', HISTORY_AWAITED), '');
    const waiting = await state();
    expect(waiting.awaiting).toBe(true);
    expect(pausedBecause(waiting)).toMatch(/still being copied/);
    // Its history come: written in.
    write(dir, 'notes.md', '# Notes\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Come');
    expect(pausedBecause(await state())).toBeNull();
    // Among the packed refs only, as after git's housekeeping: still come.
    git(dir, 'pack-refs', '--all');
    expect(pausedBecause(await state())).toBeNull();
  });
});
