// Which changes a merge refused are said to be not kept (1084, 1098): those whose text the workspace does not have; not a
// move or a deletion, which lost none.
import { afterEach, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { libgit } from '@kuraa-writer/git-native';
import { NotKeptLately } from '../src/not-kept.js';
import { LibgitRepository } from '../src/repositoryLibgit.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

it('says a change whose text is lost, not a move or a deletion, nor one whose text is in another file since', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-not-kept-'));
  dirs.push(dir);
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
  const write = (path: string, text: string) => writeFileSync(join(dir, path), text);
  git('init', '-q', '-b', 'main');
  git('config', 'user.name', 'Test');
  git('config', 'user.email', 'test@example.org');
  mkdirSync(join(dir, 'old'));
  write('old/moved.md', '# Moved\n\nThe tide was out.\n');
  write('deleted.md', '# Deleted\n');
  write('icon.md', '---\ntitle: Icon\nicon: 🍏\n---\n\nWords.\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'Initial');
  git('checkout', '-q', '-b', 'theirs');
  git('mv', 'old/moved.md', 'moved.md');
  git('rm', '-q', 'deleted.md');
  write('icon.md', '---\ntitle: Icon\n---\n\nWords.\n');
  write('new.md', '# New\n\nWritten away.\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'Theirs');
  const theirs = git('rev-parse', 'HEAD');
  git('checkout', '-q', 'main');
  const refused = ['deleted.md', 'icon.md', 'moved.md', 'new.md', 'old/moved.md'].map((p) => `Kuraa-Refused: ${theirs} ${p}`).join('\n');
  git('merge', '-q', '-s', 'ours', '-m', `Merge theirs\n\n${refused}`, 'theirs');

  const lately = new NotKeptLately(new LibgitRepository(libgit()!, dir));
  const said = async (l = lately) => (await l.in(['HEAD'])).map((c) => c.path).sort();
  expect(await said()).toEqual(['icon.md', 'new.md']);

  // The moved one written in since: its text was here when the move was refused, so it is not said now either.
  write('old/moved.md', '# Moved\n\nThe tide was in.\n');
  git('commit', '-qam', 'Edit');
  expect(await said(new NotKeptLately(new LibgitRepository(libgit()!, dir)))).toEqual(['icon.md', 'new.md']);

  // A copy of the new one's text saved under another name: it is here.
  write('copy.md', '# New\n\nWritten away.\n');
  git('add', '-A');
  git('commit', '-qm', 'Copy');
  expect(await said()).toEqual(['icon.md']);
});
