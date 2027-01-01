// The workspace's history as features read it (history.ts, WorkspaceContext.history): its log bounded (1000 K10).
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gitHistory } from '../src/history.js';
import { movedTrailer } from '../src/merging.js';
import { ProgramRepository } from './programRepository.js';

const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const dirs: string[] = [];
const repos: ProgramRepository[] = [];

afterEach(() => {
  for (const r of repos.splice(0)) r.close();
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** A repository of `n` commits, the first oldest, each a day after the one before. */
function repo(n: number): { repo: ProgramRepository; ids: string[] } {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-history-'));
  dirs.push(dir);
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.name', 'Ada');
  git(dir, 'config', 'user.email', 'ada@example.org');
  const ids: string[] = [];
  for (let i = 0; i < n; i++) {
    writeFileSync(join(dir, 'notes.md'), `# Notes\n\nDay ${i}.\n`);
    git(dir, 'add', '-A');
    const date = `2026-01-${String(i + 1).padStart(2, '0')}T10:00:00Z`;
    execFileSync('git', ['commit', '-q', '-m', `Day ${i}`], { cwd: dir, env: { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } });
    ids.unshift(git(dir, 'rev-parse', 'HEAD'));
  }
  const r = ProgramRepository.at(dir);
  repos.push(r);
  return { repo: r, ids };
}

describe('the history’s log, as a feature reads it (1000 K10)', () => {
  it('gives the newest commits, at most as many as asked, and never more than the host’s bound', async () => {
    const { repo: r, ids } = repo(5);
    expect((await gitHistory(r).log()).map((c) => c.id)).toEqual(ids);
    expect((await gitHistory(r).log({ max: 2 })).map((c) => c.id)).toEqual(ids.slice(0, 2));
    expect(await gitHistory(r).log({ max: 0 })).toEqual([]);
    // The host's bound: the oldest dropped, whatever is asked.
    expect((await gitHistory(r, 3).log()).map((c) => c.id)).toEqual(ids.slice(0, 3));
    expect((await gitHistory(r, 3).log({ max: 4 })).map((c) => c.id)).toEqual(ids.slice(0, 3));
    expect((await gitHistory(r, 3).log({ since: '2026-01-04T00:00:00Z' })).map((c) => c.id)).toEqual(ids.slice(0, 2));
    await expect(gitHistory(r).log({ max: -1 })).rejects.toThrow(/max: a whole number/);
    await expect(gitHistory(r).log({ max: 1.5 })).rejects.toThrow(/max: a whole number/);
  });

  it('read whole once, then only what was committed on top; whole again after a merge, or a commit taken back (1158)', async () => {
    const { repo: r, ids } = repo(4);
    const dir = dirs.at(-1)!;
    const asked: number[] = [];
    const log = r.log.bind(r);
    r.log = (async (o: Parameters<typeof log>[0]) => {
      const got = await log(o);
      asked.push(got.length);
      return got;
    }) as typeof r.log;
    const now = async () => (await gitHistory(r).log()).map((c) => c.id);
    const commit = (file: string) => {
      writeFileSync(join(dir, file), `${file}\n`);
      git(dir, 'add', '-A');
      git(dir, 'commit', '-q', '-m', file);
      return git(dir, 'rev-parse', 'HEAD');
    };
    expect(await now()).toEqual(ids);
    const one = commit('one.md');
    expect(await now()).toEqual([one, ...ids]);
    expect(await now()).toEqual([one, ...ids]);
    expect(asked).toEqual([4, 1, 0]);

    git(dir, 'switch', '-q', '-c', 'aside');
    commit('aside.md');
    git(dir, 'switch', '-q', 'main');
    commit('two.md');
    git(dir, 'merge', '-q', '--no-edit', 'aside');
    const all = () => git(dir, 'log', '--format=%H').split('\n').sort();
    expect((await now()).sort()).toEqual(all());
    git(dir, 'reset', '-q', '--hard', one);
    expect(await now()).toEqual([one, ...ids]);
  });
});

describe('what each commit changed, as a feature reads it', () => {
  it('says of a file that only a move changed it: moved as it was, or by the app, with what follows a move (1154)', async () => {
    const { repo: r, ids } = repo(1);
    const dir = dirs.at(-1)!;
    const commit = (...messages: string[]) => {
      git(dir, 'add', '-A');
      git(dir, 'commit', '-q', ...messages.flatMap((m) => ['-m', m]));
      return git(dir, 'rev-parse', 'HEAD');
    };
    const text = (of: string) => `# ${of}\n\n${'The tide was out, and we counted crabs.\n'.repeat(20)}`;
    writeFileSync(join(dir, 'a.md'), text('A'));
    writeFileSync(join(dir, 'links.md'), 'See [A](a.md).\n');
    const made = commit('Two more');
    renameSync(join(dir, 'a.md'), join(dir, 'b.md'));
    const byHand = commit('In a terminal');
    renameSync(join(dir, 'b.md'), join(dir, 'c.md'));
    writeFileSync(join(dir, 'c.md'), text('C'));
    writeFileSync(join(dir, 'links.md'), 'See [C](c.md).\n');
    const byApp = commit('Rename b.md to c.md', movedTrailer('b.md', 'c.md'));
    renameSync(join(dir, 'c.md'), join(dir, 'd.md'));
    writeFileSync(join(dir, 'd.md'), text('D'));
    const both = commit('Renamed and changed in a terminal');
    const changes = await gitHistory(r).changes([ids[0]!, made, byHand, byApp, both]);
    expect(changes[made]!.some((c) => c.moved)).toBe(false);
    expect(changes[byHand]).toEqual([{ from: 'a.md', to: 'b.md', moved: true }]);
    expect(changes[byApp]!.sort((a, b) => a.to!.localeCompare(b.to!))).toEqual([{ from: 'b.md', to: 'c.md', moved: true }, { from: 'links.md', to: 'links.md', moved: true }]);
    expect(changes[both]).toEqual([{ from: 'c.md', to: 'd.md' }]);
  });
});
