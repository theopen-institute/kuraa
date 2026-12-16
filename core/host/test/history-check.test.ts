// This device's own history checked whole, and mended where it can be (0826): a file missing is found by a light check,
// one damaged only by a full one (every file read); each fetched again from a whole copy (here a stand-in that has the
// bytes), a damaged one taken out first; and where no whole copy can be asked, what is wrong is said and kept.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { libgit } from '@kuraa-writer/git-native';
import { LibgitRepository } from '../src/repositoryLibgit.js';
import { checkHistory, fullDue, lastChecked, type HistoryCheckHost } from '../src/history-check.js';
import type { WholeCopies } from '../src/peers/letGo.js';

const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const lg = libgit();
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** A workspace of two commits, its objects loose; and the bytes of its file `chapter.md` as committed. */
function workspace() {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-history-check-'));
  dirs.push(dir);
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.name', 'Test');
  git(dir, 'config', 'user.email', 'test@example.org');
  writeFileSync(join(dir, 'chapter.md'), '# Chapter\n\nThe tide was out.\n');
  writeFileSync(join(dir, 'notes.md'), '# Notes\n');
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'One');
  writeFileSync(join(dir, 'notes.md'), '# Notes\n\nMore.\n');
  git(dir, 'commit', '-qam', 'Two');
  const blob = git(dir, 'rev-parse', 'HEAD:chapter.md');
  const bytes = Buffer.from(git(dir, 'cat-file', 'blob', blob) + '\n');
  const object = join(dir, '.git', 'objects', blob.slice(0, 2), blob.slice(2));
  return { dir, blob, bytes, object };
}

/** A host for the check: the repository, its turn, and a whole copy that has `has` (or none). */
function host(dir: string, has: Map<string, Buffer> | null): { h: HistoryCheckHost; asked: string[]; logs: string[] } {
  const asked: string[] = [];
  const logs: string[] = [];
  const copies: WholeCopies | null = has && {
    get: async (wanted) => {
      for (const w of wanted) asked.push(`${w.oid} ${w.item.path}`);
      return new Map(wanted.flatMap((w) => (has.has(w.oid) ? [[w.oid, has.get(w.oid)!] as [string, Buffer]] : [])));
    },
    prove: async () => new Map(),
  } as WholeCopies;
  return { h: { git: new LibgitRepository(lg!, dir), wholeCopies: () => copies, turn: (fn) => fn(), log: (m) => void logs.push(m) }, asked, logs };
}

describe.skipIf(!lg)('this device’s history checked, and mended (0826)', () => {
  it('finds a file missing, fetches it again from a whole copy, and says it was mended', async () => {
    const w = workspace();
    rmSync(w.object);
    const { h, asked, logs } = host(w.dir, new Map([[w.blob, w.bytes]]));
    const checked = await checkHistory(h, { full: false });
    expect(asked).toEqual([`${w.blob} chapter.md`]);
    expect(checked).toMatchObject({ full: false, mended: 1, problem: null });
    expect(git(w.dir, 'cat-file', '-p', w.blob)).toContain('The tide was out.');
    expect(logs.some((l) => /1 file damaged or missing, mended from a whole copy/.test(l))).toBe(true);
    expect(await lastChecked(h.git)).toMatchObject({ mended: 1, problem: null });
  });

  it('finds a damaged file only when every file is read, and mends it, the damaged one taken out first', async () => {
    const w = workspace();
    // Damaged where it lies: there, but not what its id says.
    chmodSync(w.object, 0o644);
    writeFileSync(w.object, Buffer.from('not a git object at all'));
    const { h } = host(w.dir, new Map([[w.blob, w.bytes]]));
    expect(await checkHistory(h, { full: false })).toMatchObject({ mended: 0, problem: null });
    expect(await checkHistory(h, { full: true })).toMatchObject({ full: true, mended: 1, problem: null });
    expect(git(w.dir, 'cat-file', '-p', w.blob)).toContain('The tide was out.');
    // A week from now, in full again.
    expect(await fullDue(h.git)).toBe(false);
    expect(await fullDue(h.git, Date.now() + 8 * 24 * 60 * 60_000)).toBe(true);
  });

  it('takes no damaged file out for bytes a whole copy sends that are not what its id says (0832)', async () => {
    const w = workspace();
    chmodSync(w.object, 0o644);
    writeFileSync(w.object, Buffer.from('not a git object at all'));
    const { h, logs } = host(w.dir, new Map([[w.blob, Buffer.from('# Chapter\n\nSomething else.\n')]]));
    expect(await checkHistory(h, { full: true })).toMatchObject({ mended: 0 });
    // Left as it was, to be mended from a copy that is the file.
    expect(existsSync(w.object)).toBe(true);
    expect(logs.some((l) => l.includes(`bytes that are not ${w.blob}`))).toBe(true);
  });

  it('writes a copy kept from a mending cut short, before anything is asked of a whole copy (0832)', async () => {
    const w = workspace();
    // Stopped after the damaged file was taken out, before its copy was written: the copy kept beside the history.
    rmSync(w.object);
    const mending = join(w.dir, '.git', 'kuraa', 'mending');
    mkdirSync(mending, { recursive: true });
    writeFileSync(join(mending, w.blob), w.bytes);
    const { h, asked } = host(w.dir, null);
    expect(await checkHistory(h, { full: true })).toMatchObject({ mended: 1, problem: null });
    expect(asked).toEqual([]);
    expect(git(w.dir, 'cat-file', '-p', w.blob)).toContain('The tide was out.');
    expect(readdirSync(mending)).toEqual([]);
  });

  it('says what it could not mend, where no whole copy can be asked', async () => {
    const w = workspace();
    rmSync(w.object);
    const { h, logs } = host(w.dir, null);
    const checked = await checkHistory(h, { full: false });
    expect(checked.problem).toMatch(new RegExp(`the workspace's history: the file ${w.blob} is not here`));
    expect(logs.some((l) => /no device keeping a whole copy could be reached/.test(l))).toBe(true);
    expect((await lastChecked(h.git))?.problem).toBe(checked.problem);
  });

  it('says a damaged commit, which is not mended from a file’s whole copy', async () => {
    const w = workspace();
    const first = git(w.dir, 'rev-parse', 'HEAD~1');
    rmSync(join(w.dir, '.git', 'objects', first.slice(0, 2), first.slice(2)));
    const { h } = host(w.dir, new Map());
    expect((await checkHistory(h, { full: false })).problem).toMatch(/the workspace's history/);
  });
});
