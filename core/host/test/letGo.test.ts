// Past versions of large files let go of, fetched first when something reads them (0756, step 4).
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { libgit } from '@kuraa-writer/git-native';
import { audit, fetchBack, fetchingFirst, KEPT_OPENED_MS, letGoFile, LetGoList, letGoListFor, letGoRound, NotOnDevice, openedFile, openedListFor, PastVersionsFacts, pastVersionsHealth, PastVersionsKeeping, PastVersionsSetting, proofOf, type FetchVersions, type LetGoItem, type WholeCopies } from '../src/peers/letGo.js';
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

describe('a round of letting go', () => {
  /** A space's id, as spaces have them: 32 hex digits. */
  const SPACE = 'abc0'.repeat(8);

  /**
   * A history with paper.pdf in three versions (the second still a peer's branch tip), a small file in two, and a
   * space with figure.png in two; a whole copy of it all, whose answers to challenges can be made wrong.
   */
  function history() {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-round-'));
    dirs.push(dir);
    let n = 0;
    const run = (...args: string[]) => {
      const at = `@${1700000000 + 60 * n++} +0000`;
      return execFileSync('git', args, { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_AUTHOR_DATE: at, GIT_COMMITTER_DATE: at } }).trim();
    };
    run('init', '-q', '-b', 'main');
    run('config', 'user.name', 'Ada');
    run('config', 'user.email', 'ada@example.org');
    run('config', 'gc.auto', '0');
    const version = (files: Record<string, Buffer | string>) => {
      for (const [f, b] of Object.entries(files)) writeFileSync(join(dir, f), b);
      run('add', '-A');
      run('commit', '-q', '-m', Object.keys(files).join(', '));
      return run('rev-parse', 'HEAD');
    };
    const big = (k: number) => Buffer.concat([Buffer.from(`%PDF-1.7 ${k}\n`), Buffer.alloc(5000, k)]);
    const c1 = version({ 'paper.pdf': big(1), 'small.md': 'One.\n' });
    const c2 = version({ 'paper.pdf': big(2), 'small.md': 'Two.\n' });
    version({ 'paper.pdf': big(3) });
    run('update-ref', 'refs/remotes/laptop/main', c2);
    run('checkout', '-q', '-b', 'space');
    const f1 = version({ 'figure.png': big(4) });
    version({ 'figure.png': big(5) });
    run('update-ref', `refs/spaces/${SPACE}/heads/main`, 'HEAD');
    run('checkout', '-q', 'main');
    run('branch', '-q', '-D', 'space');
    const id = (rev: string) => run('rev-parse', rev);
    const whole = `${dir}-whole`;
    dirs.push(whole);
    cpSync(dir, whole, { recursive: true });
    const asked: string[] = [];
    let lying = false;
    const blob = (oid: string) => execFileSync('git', ['cat-file', 'blob', oid], { cwd: whole });
    const copies: WholeCopies = {
      get: async (wanted) => new Map(wanted.map((w) => [w.oid, blob(w.oid)])),
      prove: async (items) => {
        for (const a of items) asked.push(`${a.item.space || '-'} ${a.item.commit.slice(0, 7)} ${a.item.path}`);
        return new Map(items.map((a) => [a.oid, proofOf(a.word, lying ? Buffer.from('not it') : blob(a.oid))]));
      },
    };
    const inner = new LibgitRepository(lg!, dir);
    opened.push(inner);
    return { dir, c1, f1, id, copies, asked, inner, lie: () => (lying = true) };
  }
  const here = (dir: string, oid: string) => {
    try {
      git(dir, 'cat-file', '-e', oid);
      return true;
    } catch {
      return false;
    }
  };

  it('lets go only in the host\'s turn, what a ref holds read again there: a file put back as it was while the whole copies were asked is kept (0804)', async () => {
    const h = history();
    const p1 = h.id(`${h.c1}:paper.pdf`);
    const fig1 = h.id(`${h.f1}:figure.png`);
    const first = execFileSync('git', ['cat-file', 'blob', p1], { cwd: h.dir });
    let turns = 0;
    const turn = async <T>(fn: () => Promise<T>): Promise<T> => {
      // Before the first is taken: the paper put back on main as it first was, as a commit made meanwhile would.
      if (!turns++) {
        writeFileSync(join(h.dir, 'paper.pdf'), first);
        git(h.dir, 'commit', '-q', '-am', 'The first paper again');
      }
      return fn();
    };
    expect(await letGoRound(h.inner, h.copies, { minBytes: 1000, turn })).toEqual({ versions: 1, bytes: 5011 });
    expect(turns).toBeGreaterThan(0);
    expect(here(h.dir, p1)).toBe(true);
    expect(here(h.dir, fig1)).toBe(false);
    // Kept, and not listed as let go of: it was never let go.
    const list = letGoListFor(join(h.dir, '.git'));
    expect(await list.get(p1)).toBeUndefined();
    expect(await list.get(fig1)).toBeDefined();
  });

  it('never drops a version opened while a round waited for its turn: fetched back, it stays, unlisted (0815)', async () => {
    const h = history();
    const p1 = h.id(`${h.c1}:paper.pdf`);
    expect((await letGoRound(h.inner, h.copies, { minBytes: 1000 })).versions).toBe(2);
    expect(here(h.dir, p1)).toBe(false);
    // A round that finds p1 let go of, and while it waits for the host's turn, the person opens p1: fetched back.
    const repo = fetchingFirst(h.inner, () => h.copies.get);
    let opened = false;
    const turn = async <T>(fn: () => Promise<T>): Promise<T> => {
      if (!opened) {
        opened = true;
        expect((await repo.fileAt(h.c1, 'paper.pdf'))!.subarray(0, 10).toString()).toBe('%PDF-1.7 1');
      }
      return fn();
    };
    await letGoRound(h.inner, h.copies, { minBytes: 1000, turn });
    expect(opened).toBe(true);
    expect(here(h.dir, p1)).toBe(true);
    expect(await letGoListFor(join(h.dir, '.git')).get(p1)).toBeUndefined();
  });

  it('reads its list as it was before its last change where a stop left it unreadable; neither readable, set aside (0815)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-letgo-list-'));
    dirs.push(dir);
    const file = join(dir, 'let-go.json');
    const item = (path: string): LetGoItem => ({ type: 'blob', size: 5000, space: '', commit: 'c'.repeat(40), path });
    const list = new LetGoList(file);
    await list.add(new Map([['a'.repeat(40), item('a.pdf')]]));
    await list.add(new Map([['b'.repeat(40), item('b.pdf')]]));
    writeFileSync(file, '{"version":1,"items":{"aaaa');
    const again = new LetGoList(file);
    expect((await again.entries()).map(([oid]) => oid)).toEqual(['a'.repeat(40)]);
    writeFileSync(`${file}.last`, '');
    const none = new LetGoList(file);
    expect(await none.size()).toBe(0);
    expect(existsSync(file)).toBe(false);
    expect(readdirSync(dir).some((f) => f.startsWith('let-go.json.unreadable-'))).toBe(true);
  });

  it('lets go of past versions of large files a whole copy proves it holds, and keeps those any ref has now', async () => {
    const h = history();
    const [p1, p2, p3, s1] = [h.id(`${h.c1}:paper.pdf`), h.id('refs/remotes/laptop/main:paper.pdf'), h.id('main:paper.pdf'), h.id(`${h.c1}:small.md`)];
    const fig1 = h.id(`${h.f1}:figure.png`);
    expect(await letGoRound(h.inner, h.copies, { minBytes: 1000 })).toEqual({ versions: 2, bytes: 5011 * 2 });
    // Each asked for where it is: its space, a commit of it that has it, and its path there.
    expect(h.asked.sort()).toEqual([`- ${h.c1.slice(0, 7)} paper.pdf`, `${SPACE} ${h.f1.slice(0, 7)} figure.png`]);
    expect(here(h.dir, p1)).toBe(false);
    expect(here(h.dir, fig1)).toBe(false);
    // A peer's branch has the second, main the third; the small file's first is under the size.
    for (const kept of [p2, p3, s1]) expect(here(h.dir, kept)).toBe(true);
    const list = letGoListFor(join(h.dir, '.git'));
    expect(await list.get(p1)).toMatchObject({ type: 'blob', size: 5011, space: '', commit: h.c1, path: 'paper.pdf' });
    expect((await list.get(fig1))?.space).toBe(SPACE);
    // The challenge asked is used; the rest kept for later.
    expect((await list.get(p1))!.challenges).toHaveLength(3);
    // Nothing more to let go of; and what was is read again by fetching it first.
    expect(await letGoRound(h.inner, h.copies, { minBytes: 1000 })).toEqual({ versions: 0, bytes: 0 });
    const repo = fetchingFirst(h.inner, () => h.copies.get);
    expect((await repo.fileAt(h.c1, 'paper.pdf'))!.subarray(0, 10).toString()).toBe('%PDF-1.7 1');
    expect(here(h.dir, p1)).toBe(true);
  });

  it('keeps a version fetched when opened until 30 days after it was last opened, as in a cache, then lets it go again', async () => {
    const h = history();
    await letGoRound(h.inner, h.copies, { minBytes: 1000 });
    const p1 = h.id(`${h.c1}:paper.pdf`);
    const gitDir = join(h.dir, '.git');
    const repo = fetchingFirst(h.inner, () => h.copies.get);
    expect((await repo.fileAt(h.c1, 'paper.pdf'))!.subarray(0, 10).toString()).toBe('%PDF-1.7 1');
    expect(here(h.dir, p1)).toBe(true);
    const { at, bytes } = (JSON.parse(readFileSync(openedFile(gitDir), 'utf8')) as { opened: Record<string, { at: number; bytes: number }> }).opened[p1]!;
    expect(Math.abs(Date.now() - at)).toBeLessThan(60_000);
    // Its size kept beside it, said in Settings › Host (0769).
    expect(bytes).toBe(5011);
    expect(await openedListFor(gitDir).held()).toEqual({ versions: 1, bytes: 5011 });
    // Opened within the 30 days: the round leaves it here, though a whole copy has it; the other stays let go of.
    expect(await letGoRound(h.inner, h.copies, { minBytes: 1000 })).toEqual({ versions: 0, bytes: 0 });
    expect(here(h.dir, p1)).toBe(true);
    // Read again two days on: kept 30 days from then.
    await openedListFor(gitDir).opened([p1], { now: at + 2 * 86_400_000 });
    expect(await openedListFor(gitDir).kept(at + KEPT_OPENED_MS + 86_400_000)).toEqual(new Set([p1]));
    // Not opened for longer: let go of again, a whole copy having it, and no longer kept as opened.
    expect(await letGoRound(h.inner, h.copies, { minBytes: 1000, now: at + 2 * 86_400_000 + KEPT_OPENED_MS })).toEqual({ versions: 1, bytes: 5011 });
    expect(here(h.dir, p1)).toBe(false);
    expect(existsSync(openedFile(gitDir))).toBe(false);
    // A version this device let go of, the list's file still says, apart from what was opened.
    expect(existsSync(letGoFile(gitDir))).toBe(true);
  });

  it('lets a version fetched when opened go at once once the list of those opened is cleared (0769), a whole copy having it', async () => {
    const h = history();
    await letGoRound(h.inner, h.copies, { minBytes: 1000 });
    const p1 = h.id(`${h.c1}:paper.pdf`);
    const gitDir = join(h.dir, '.git');
    await fetchingFirst(h.inner, () => h.copies.get).fileAt(h.c1, 'paper.pdf');
    expect(here(h.dir, p1)).toBe(true);
    expect(await letGoRound(h.inner, h.copies, { minBytes: 1000 })).toEqual({ versions: 0, bytes: 0 });
    await openedListFor(gitDir).clear();
    expect(await openedListFor(gitDir).held()).toEqual({ versions: 0, bytes: 0 });
    expect(existsSync(openedFile(gitDir))).toBe(false);
    expect(await letGoRound(h.inner, h.copies, { minBytes: 1000 })).toEqual({ versions: 1, bytes: 5011 });
    expect(here(h.dir, p1)).toBe(false);
  });

  it('fetches back every version let go of when the device keeps them again, and the list goes with the last', async () => {
    const h = history();
    await letGoRound(h.inner, h.copies, { minBytes: 1000 });
    const p1 = h.id(`${h.c1}:paper.pdf`);
    expect(here(h.dir, p1)).toBe(false);
    expect(await fetchBack(h.inner, h.copies)).toEqual({ back: 2, lacking: 0 });
    expect(here(h.dir, p1)).toBe(true);
    expect(here(h.dir, h.id(`${h.f1}:figure.png`))).toBe(true);
    // As a device that never let go: git's own housekeeping and fetch again.
    expect(existsSync(letGoFile(join(h.dir, '.git')))).toBe(false);
    git(h.dir, 'fsck', '--no-dangling');
  });

  it('asks a whole copy for what it holds by challenges, each once, and says where it answers wrongly', async () => {
    const h = history();
    await letGoRound(h.inner, h.copies, { minBytes: 1000 });
    const list = letGoListFor(join(h.dir, '.git'));
    const left = async () => (await list.entries()).reduce((n, [, item]) => n + item.challenges!.length, 0);
    expect(await left()).toBe(6);
    expect(await audit(h.inner, h.copies)).toBe(true);
    expect(await left()).toBe(4);
    h.lie();
    expect(await audit(h.inner, h.copies)).toBe(false);
    expect(await left()).toBe(2);
  });

  it('says to Health how the whole copies last answered, and what could not come back (0744)', async () => {
    const h = history();
    await letGoRound(h.inner, h.copies, { minBytes: 1000 });
    // The device's facts (0831 R7): what every workspace's node on it notes, and its Health reads.
    const facts = new PastVersionsFacts();
    expect(await pastVersionsHealth(h.inner, facts, true)).toMatchObject({ letGo: { versions: 2, bytes: 5011 * 2 }, checked: null, lacking: null });
    h.lie();
    await audit(h.inner, h.copies, { facts });
    expect((await pastVersionsHealth(h.inner, facts, true)).checked).toMatchObject({ asked: 2, wrong: 2, unanswered: 0 });
    // None to be had: said, with how many.
    await fetchBack(h.inner, { ...h.copies, get: async () => new Map() }, { facts });
    expect((await pastVersionsHealth(h.inner, facts, true)).lacking).toMatchObject({ versions: 2 });
    // All back: no longer said.
    await fetchBack(h.inner, h.copies, { facts });
    expect(await pastVersionsHealth(h.inner, facts, true)).toMatchObject({ letGo: { versions: 0 }, lacking: null });
    // Another device's facts are its own; the device closing lets go of them.
    expect((await pastVersionsHealth(h.inner, new PastVersionsFacts(), true)).checked).toBeNull();
    facts.close();
    expect((await pastVersionsHealth(h.inner, facts, true)).checked).toBeNull();
  });

  it('fetches back at once what it let go of in a space its person reads no more, and keeps the rest let go of', async () => {
    const h = history();
    await letGoRound(h.inner, h.copies, { minBytes: 1000 });
    const keeping = new PastVersionsKeeping({ repo: () => h.inner, copies: () => h.copies, log: () => undefined });
    try {
      // Still reading every space: nothing to do.
      expect(await keeping.unread(() => true)).toBeNull();
      expect(await keeping.unread((space) => space !== SPACE)).toEqual({ back: 1, lacking: 0 });
      expect(here(h.dir, h.id(`${h.f1}:figure.png`))).toBe(true);
      expect(here(h.dir, h.id(`${h.c1}:paper.pdf`))).toBe(false);
      expect(await letGoListFor(join(h.dir, '.git')).size()).toBe(1);
    } finally {
      keeping.close();
    }
  });

  it('fetches back what it let go of through the host’s own repository, which says it has them (fetchingFirst)', async () => {
    const h = history();
    const [p1, fig1] = [h.id(`${h.c1}:paper.pdf`), h.id(`${h.f1}:figure.png`)];
    expect((await letGoRound(h.inner, h.copies, { minBytes: 1000 })).versions).toBe(2);
    const repo = fetchingFirst(h.inner, () => h.copies.get);
    expect(await repo.has(p1)).toBe(true);
    expect(await fetchBack(repo, h.copies)).toEqual({ back: 2, lacking: 0 });
    expect(here(h.dir, p1)).toBe(true);
    expect(here(h.dir, fig1)).toBe(true);
    expect(existsSync(letGoFile(join(h.dir, '.git')))).toBe(false);
  });

  it('has back at its next round what it let go of on a carrier’s word, whatever the setting, and lets it go again only on a whole copy’s (0868, step 7)', async () => {
    const h = history();
    const [p1, fig1] = [h.id(`${h.c1}:paper.pdf`), h.id(`${h.f1}:figure.png`)];
    const list = letGoListFor(join(h.dir, '.git'));
    const sealed = { log: 'a'.repeat(64), at: 0, entry: [0, 1] as [number, number] };
    const onCarriersWord = async () => {
      await letGoRound(h.inner, h.copies, { minBytes: 1000 });
      await list.add(new Map([[fig1, { ...(await list.get(fig1))!, sealed, challenges: [{ word: 'b'.repeat(64), proof: 'c'.repeat(64) }] }]]));
    };
    const round = async (copies: WholeCopies, fetched: boolean) => {
      const facts = new PastVersionsFacts();
      const keeping = new PastVersionsKeeping({ repo: () => h.inner, copies: () => copies, log: () => undefined, setting: () => new PastVersionsSetting(fetched), facts: () => facts });
      await keeping.round();
      keeping.close();
      return facts;
    };
    await onCarriersWord();
    // Its challenge, about blocks, asked of no one; with carriers alone in reach it is had back, and what a whole copy
    // proved is neither asked for nor fetched.
    h.asked.length = 0;
    await round({ ...h.copies, carriersOnly: true }, true);
    expect(here(h.dir, fig1)).toBe(true);
    expect((await list.entries()).map(([oid]) => oid)).toEqual([p1]);
    expect(h.asked).toEqual([]);

    // No room on the disk: left let go of, and said.
    await onCarriersWord();
    expect(here(h.dir, fig1)).toBe(false);
    const gitDir = await h.inner.gitDir();
    expect((await round({ ...h.copies, carriersOnly: true, room: async () => 1000 }, true)).lacking(gitDir)).toMatchObject({ versions: 1 });
    expect(await list.get(fig1)).toMatchObject({ sealed });

    // A device that keeps past versions has all of them back.
    await round(h.copies, false);
    expect(here(h.dir, fig1) && here(h.dir, p1)).toBe(true);
    expect(existsSync(letGoFile(gitDir))).toBe(false);
  });

  it('lets nothing go where the whole copy answers a challenge wrongly', async () => {
    const h = history();
    h.lie();
    expect(await letGoRound(h.inner, h.copies, { minBytes: 1000 })).toEqual({ versions: 0, bytes: 0 });
    expect(await letGoListFor(join(h.dir, '.git')).size()).toBe(0);
    expect(here(h.dir, h.id(`${h.c1}:paper.pdf`))).toBe(true);
  });
});
