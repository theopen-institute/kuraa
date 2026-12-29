// A device's work no other device is known to hold (0402): asked before a person's workspaces are removed from a device.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { repositoryAt } from '../src/repositoryAt.js';
import { onlyHere, onlyHereAt } from '../src/peers/onlyHere.js';
import { inState, stateDirIn } from '../src/base/stateFolder.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const SPACE = '0123456789abcdef0123456789abcdef';

function repo() {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-only-here-'));
  dirs.push(dir);
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_NAME: 'A', GIT_AUTHOR_EMAIL: 'a@x', GIT_COMMITTER_NAME: 'A', GIT_COMMITTER_EMAIL: 'a@x' } }).trim();
  git('init', '-q', '-b', 'main');
  const commit = (text: string) => {
    writeFileSync(join(dir, 'a.md'), text);
    git('add', 'a.md');
    git('commit', '-q', '-m', text);
    return git('rev-parse', 'HEAD');
  };
  return { dir, git, commit, repo: repositoryAt(dir) };
}

describe('work held only here', () => {
  it('is a branch no other device has said it holds as far', async () => {
    const { git, commit, repo: r } = repo();
    const first = commit('one');
    const second = commit('two');
    // Never synced: only here.
    expect(await onlyHere(r, { main: second })).toEqual(['main']);
    // Another device has the first commit only.
    git('update-ref', 'refs/remotes/phone/main', first);
    expect(await onlyHere(r, { main: second })).toEqual(['main']);
    // It has it all now, or further: held elsewhere.
    git('update-ref', 'refs/remotes/laptop/main', second);
    expect(await onlyHere(r, { main: second })).toEqual([]);
    const third = commit('three');
    git('update-ref', 'refs/remotes/laptop/main', third);
    expect(await onlyHere(r, { main: second })).toEqual([]);
  });

  it('is a space’s history no other device has as far, as fetched from it', async () => {
    const { git, commit, repo: r } = repo();
    const head = commit('one');
    git('update-ref', 'refs/remotes/laptop/main', head);
    git('update-ref', `refs/spaces/${SPACE}/heads/main`, head);
    expect(await onlyHere(r, { main: head })).toEqual([`space ${SPACE}/main`]);
    git('update-ref', `refs/kuraa/peer-spaces/laptop/${SPACE}/heads/main`, head);
    expect(await onlyHere(r, { main: head })).toEqual([]);
  });

  it('counts a space as held by a device connected that says so, though it was never fetched from', async () => {
    const { git, commit, repo: r } = repo();
    const first = commit('one');
    const head = commit('two');
    git('update-ref', 'refs/remotes/laptop/main', head);
    git('update-ref', `refs/spaces/${SPACE}/heads/main`, head);
    const only = [`space ${SPACE}/main`];
    expect(await onlyHere(r, { main: head }, { said: [{ [`${SPACE}/main`]: first }] })).toEqual(only);
    // Ahead of here by work not here yet: not known to hold this.
    expect(await onlyHere(r, { main: head }, { said: [{ [`${SPACE}/main`]: 'ab'.repeat(20) }] })).toEqual(only);
    expect(await onlyHere(r, { main: head }, { said: [{}, { [`${SPACE}/main`]: head }] })).toEqual([]);
  });

  it('is not held by a device that let past versions go, though it is as far (1091)', async () => {
    const { git, commit, repo: r } = repo();
    const head = commit('one');
    git('update-ref', `refs/spaces/${SPACE}/heads/main`, head);
    for (const device of ['phone', 'laptop']) {
      git('update-ref', `refs/remotes/${device}/main`, head);
      git('update-ref', `refs/kuraa/peer-spaces/${device}/${SPACE}/heads/main`, head);
    }
    // The laptop has every version still: held there.
    expect(await onlyHere(r, { main: head }, { letGo: new Set(['phone']) })).toEqual([]);
    expect(await onlyHere(r, { main: head }, { letGo: new Set(['phone', 'laptop']) })).toEqual(['main', `space ${SPACE}/main`]);
  });

  it('is told of a workspace not open by what its devices last said (1091)', async () => {
    const { dir, git, commit } = repo();
    const head = commit('one');
    const [phone, laptop] = ['a1'.repeat(32), 'b2'.repeat(32)];
    git('remote', 'add', 'phone', `kuraa://${phone}`);
    git('remote', 'add', 'laptop', `kuraa://${laptop}`);
    git('update-ref', 'refs/remotes/phone/main', head);
    const hints = inState(stateDirIn(join(dir, '.git')), 'hints.json');
    mkdirSync(dirname(hints), { recursive: true });
    const said = (offers: Record<string, string>) => writeFileSync(hints, JSON.stringify({ offers: Object.fromEntries(Object.entries(offers).map(([key, work]) => [key, { offers: [{ work }], at: 1 }])) }));
    expect(await onlyHereAt(dir)).toEqual([]);
    said({ [phone]: 'keep' });
    expect(await onlyHereAt(dir)).toEqual([]);
    said({ [phone]: 'letGo' });
    expect(await onlyHereAt(dir)).toEqual(['main']);
    git('update-ref', 'refs/remotes/laptop/main', head);
    expect(await onlyHereAt(dir)).toEqual([]);
  });
});
