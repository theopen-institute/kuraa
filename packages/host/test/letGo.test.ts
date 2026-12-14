// Past versions of large files let go of, fetched first when something reads them (0745, step 4).
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { libgit } from '@kuraa-writer/git-native';
import { fetchingFirst, letGoListFor, NotOnDevice, type FetchVersions, type LetGoItem } from '../src/letGo.js';
import { LibgitRepository } from '../src/repositoryLibgit.js';
import type { Repository } from '../src/repository.js';
import { whenLetGo } from '../src/heldFiles.js';

const lg = libgit();
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const dirs: string[] = [];
const opened: Repository[] = [];

afterEach(async () => {
  for (const r of opened.splice(0)) r.close();
  for (const d of dirs.splice(0)) await whenLetGo(() => rm(d, { recursive: true, force: true }));
});

const v1 = Buffer.concat([Buffer.from('%PDF-1.7 first\n'), Buffer.alloc(4096, 1)]);
const v2 = Buffer.concat([Buffer.from('%PDF-1.7 second\n'), Buffer.alloc(4096, 2)]);

/**
 * A device's history that let go of paper.pdf's first version, and a whole copy that kept it. `fetched` says what
 * the device asked the whole copy for, each time.
 */
function workspace() {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-letgo-'));
  dirs.push(dir);
  const run = (n: number, ...args: string[]) => {
    const at = `@${1700000000 + 60 * n} +0000`;
    execFileSync('git', args, { cwd: dir, env: { ...process.env, GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at } });
  };
  run(0, 'init', '-q', '-b', 'main');
  run(0, 'config', 'user.name', 'Ada');
  run(0, 'config', 'user.email', 'ada@example.org');
  run(0, 'config', 'gc.auto', '0');
  writeFileSync(join(dir, 'notes.md'), 'One.\n');
  writeFileSync(join(dir, 'paper.pdf'), v1);
  run(1, 'add', '-A');
  run(1, 'commit', '-q', '-m', 'First');
  writeFileSync(join(dir, 'notes.md'), 'One.\nTwo.\n');
  writeFileSync(join(dir, 'paper.pdf'), v2);
  run(2, 'add', '-A');
  run(2, 'commit', '-q', '-m', 'Second');
  const [c1, c2] = [git(dir, 'rev-parse', 'HEAD~1'), git(dir, 'rev-parse', 'HEAD')];
  const old = git(dir, 'rev-parse', 'HEAD~1:paper.pdf');
  // The whole copy: everything, as it was before the device let go.
  const whole = `${dir}-whole`;
  dirs.push(whole);
  cpSync(dir, whole, { recursive: true });
  rmSync(join(dir, '.git', 'objects', old.slice(0, 2), old.slice(2)));
  const item: LetGoItem = { type: 'blob', size: v1.length, space: '', commit: c1, path: 'paper.pdf' };
  const fetched: string[][] = [];
  let answer: (oid: string) => Buffer | undefined = (oid) => execFileSync('git', ['cat-file', 'blob', oid], { cwd: whole });
  const fetch: FetchVersions = async (wanted) => {
    fetched.push(wanted.map((w) => `${w.item.path}@${w.item.commit.slice(0, 7)}`));
    await new Promise((r) => setTimeout(r, 5));
    return new Map(wanted.flatMap((w) => {
      const b = answer(w.oid);
      return b ? [[w.oid, b] as const] : [];
    }));
  };
  let reachable = true;
  const inner = new LibgitRepository(lg!, dir);
  opened.push(inner);
  const repo = fetchingFirst(inner, () => (reachable ? fetch : null));
  return {
    dir, c1, c2, old, item, fetched, repo, inner,
    letGo: () => letGoListFor(join(dir, '.git')).add(new Map([[old, item]])),
    away: () => (reachable = false),
    near: () => (reachable = true),
    lies: () => (answer = () => Buffer.from('not what was asked for')),
  };
}

const filesOf = (dir: string) => Object.fromEntries(readdirSync(dir).filter((f) => f !== '.git').map((f) => [f, readFileSync(join(dir, f)).toString('latin1')]));

describe('versions let go of, fetched first', () => {
  it('says the sizes and kinds of versions let go of without fetching them', async () => {
    const w = workspace();
    await w.letGo();
    const listed = await w.repo.list(w.c1, { sizes: true });
    expect(listed.find((e) => e.path === 'paper.pdf')!.size).toBe(v1.length);
    expect((await w.repo.typesOf([w.old])).get(w.old)).toBe('blob');
    expect(await w.repo.has(w.old)).toBe(true);
    expect(await w.inner.has(w.old)).toBe(false);
    expect(w.fetched).toEqual([]);
  });

  it('fetches a past version when it is read, once, and keeps it', async () => {
    const w = workspace();
    await w.letGo();
    const [a, b] = await Promise.all([w.repo.read(w.old), w.repo.fileAt(w.c1, 'paper.pdf')]);
    expect(a.equals(v1)).toBe(true);
    expect(b!.equals(v1)).toBe(true);
    expect(w.fetched).toEqual([[`paper.pdf@${w.c1.slice(0, 7)}`]]);
    expect(await w.inner.has(w.old)).toBe(true);
    expect((await w.repo.readMany([`${w.c1}:paper.pdf`])).get(`${w.c1}:paper.pdf`)!.data.equals(v1)).toBe(true);
    expect(w.fetched).toHaveLength(1);
    expect(await letGoListFor(join(w.dir, '.git')).get(w.old)).toBeUndefined();
  });

  it('keeps nothing a whole copy gives that is not the version asked for', async () => {
    const w = workspace();
    await w.letGo();
    w.lies();
    await expect(w.repo.read(w.old)).rejects.toThrow(NotOnDevice);
    expect(await w.inner.has(w.old)).toBe(false);
    expect(await letGoListFor(join(w.dir, '.git')).get(w.old)).toEqual(w.item);
  });

  it('with no whole copy in reach, refuses what needs a version let go of, saying which, and changes nothing', async () => {
    const w = workspace();
    await w.letGo();
    w.away();
    await expect(w.repo.read(w.old)).rejects.toThrow(/Not on this device: paper\.pdf/);
    // paper.pdf restored as the first commit had it: nothing written.
    const files = filesOf(w.dir);
    await expect(w.repo.checkoutFiles(w.c1, ['paper.pdf'])).rejects.toThrow(NotOnDevice);
    expect(filesOf(w.dir)).toEqual(files);
    // What does not need it goes on.
    expect((await w.repo.read(`${w.c2}:notes.md`)).toString()).toBe('One.\nTwo.\n');
  });

  it('fetches what a move forward will write before it writes anything', async () => {
    const w = workspace();
    await w.letGo();
    // A commit after the second that puts the first's files back: moving forward to it writes the version let go of.
    const back = execFileSync('git', ['commit-tree', `${w.c1}^{tree}`, '-p', w.c2, '-m', 'Put back'], { cwd: w.dir, encoding: 'utf8' }).trim();
    w.away();
    const refused = await w.repo.fastForward(back);
    expect(refused.ok).toBe(false);
    expect(refused.said).toMatch(/Not on this device: paper\.pdf/);
    expect(readFileSync(join(w.dir, 'paper.pdf')).equals(v2)).toBe(true);
    expect(git(w.dir, 'rev-parse', 'HEAD')).toBe(w.c2);
    w.near();
    expect((await w.repo.fastForward(back)).ok).toBe(true);
    expect(readFileSync(join(w.dir, 'paper.pdf')).equals(v1)).toBe(true);
    expect(git(w.dir, 'rev-parse', 'HEAD')).toBe(back);
    expect(w.fetched).toEqual([[`paper.pdf@${w.c1.slice(0, 7)}`]]);
  });
});
