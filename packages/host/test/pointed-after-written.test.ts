// The new on the disk before it is pointed at (0832, step 3): a history brought back into its folder is never left out
// of it by a stop on the way, and edits kept for a file whose room is not open are never let go of with the file.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { bringRepositoryIn, repositoryState } from '../src/repositoryHome.js';
import { startHost, type RunningHost } from './kuraa-host.js';

const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const dirs: string[] = [];
const hosts: RunningHost[] = [];
afterEach(async () => {
  for (const h of hosts.splice(0)) await h.close().catch(() => undefined);
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function temp(name: string): string {
  const d = realpathSync(mkdtempSync(join(tmpdir(), `kuraa-pointed-${name}-`)));
  dirs.push(d);
  return d;
}

/** A folder whose history is kept beside it (0700): its `.git` a pointer to it. */
function besideIt(): { folder: string; history: string } {
  const base = temp('home');
  const folder = join(base, 'Novel');
  const history = join(base, 'repositories', 'Novel-abc123.git');
  mkdirSync(folder, { recursive: true });
  mkdirSync(join(base, 'repositories'));
  git(base, 'init', '-q', '-b', 'main', `--separate-git-dir=${history}`, folder);
  git(folder, 'config', 'user.name', 'Ada');
  git(folder, 'config', 'user.email', 'ada@example.org');
  writeFileSync(join(folder, 'chapter.md'), '# Chapter\n');
  git(folder, 'add', '-A');
  git(folder, 'commit', '-q', '-m', 'One');
  return { folder, history };
}

describe('a history brought back into its folder (0832)', () => {
  it('is moved in whole before its pointer is let go of', async () => {
    const { folder, history } = besideIt();
    await bringRepositoryIn(folder);
    expect(lstatSync(join(folder, '.git')).isDirectory()).toBe(true);
    expect(existsSync(history)).toBe(false);
    expect(existsSync(join(folder, '.git.kuraa-bringing-in'))).toBe(false);
    expect(git(folder, 'log', '--format=%s')).toBe('One');
  });

  it('cut short after it was moved in, is given its place by the next look at the folder: its pointer there or gone', async () => {
    for (const pointer of [true, false]) {
      const { folder, history } = besideIt();
      // Stopped after the history was moved into the folder, under its own name, the pointer left (or taken away).
      renameSync(history, join(folder, '.git.kuraa-bringing-in'));
      if (!pointer) rmSync(join(folder, '.git'));
      expect(await repositoryState(folder)).toEqual({ kind: 'inside' });
      expect(lstatSync(join(folder, '.git')).isDirectory()).toBe(true);
      expect(existsSync(join(folder, '.git.kuraa-bringing-in'))).toBe(false);
      expect(git(folder, 'log', '--format=%s')).toBe('One');
    }
  });
});

describe('edits kept for a file whose room is not open (0832)', () => {
  it('are written beside it when it is renamed, never let go of with it', async () => {
    const dir = temp('ws');
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 'Ada');
    git(dir, 'config', 'user.email', 'ada@example.org');
    const notes = '# Day one\n\nThe tide was out.\n';
    writeFileSync(join(dir, 'notes.md'), notes);
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Initial');
    let h = await startHost({ dir });
    hosts.push(h);
    const type = h.host.typeFor('notes.md')!;
    await h.close();
    hosts.splice(0);
    // As a host that stopped with edits it could not write keeps them (saveUnsaved).
    const key = 'main:notes.md';
    const pending = '# Day one\n\nThe tide was out. Light rain by noon.\n';
    const rooms = join(dir, '.git', 'kuraa', 'rooms');
    mkdirSync(rooms, { recursive: true });
    writeFileSync(join(rooms, `${createHash('sha1').update(key).digest('hex')}.json`), JSON.stringify({ key, path: 'notes.md', branch: 'main', typeId: type.id, typeVersion: type.version, lastHash: git(dir, 'rev-parse', 'HEAD:notes.md'), text: notes, pending, baseCommit: git(dir, 'rev-parse', 'HEAD') }));
    h = await startHost({ dir });
    hosts.push(h);
    const res = await fetch(`${h.url}/api/files`, { method: 'PATCH', headers: { authorization: `Bearer ${h.token}`, 'content-type': 'application/json' }, body: JSON.stringify({ from: 'notes.md', to: 'days.md' }) });
    expect(res.status).toBe(200);
    expect(readFileSync(join(dir, 'days.md'), 'utf8')).toBe(notes);
    expect(readFileSync(join(dir, 'days.unsaved.md'), 'utf8')).toBe(pending);
  });
});
