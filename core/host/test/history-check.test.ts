// This device's own history checked whole, and mended where it can be (0826): a file missing is found by a light check,
// one damaged only by a full one (every file read); each fetched again from a whole copy (here a stand-in that has the
// bytes), a damaged one taken out first; and where no whole copy can be asked, what is wrong is said and kept.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, openSync, readdirSync, rmSync, writeFileSync, writeSync, closeSync } from 'node:fs';
import { duplexPair } from 'node:stream';
import { deflateSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { libgit } from '@kuraa-writer/git-native';
import { LibgitRepository } from '../src/repositoryLibgit.js';
import { checkHistory, doubt, folderLookedAt, fullDue, keepChecked, lastChecked, type HistoryCheckHost } from '../src/history-check.js';
import { readOn } from '../src/history-walk.js';
import { initWorkspace, startHost } from './kuraa-host.js';
import type { WholeCopies } from '../src/peers/letGo.js';
import { fetchWhole, servePack } from '../src/peers/packs.js';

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
    // In full again only where the history is in doubt (1081), however long ago this was.
    expect(await fullDue(h.git)).toBe(false);
  });

  it('is checked in full where it is in doubt, and the doubt ends with that check (1081)', async () => {
    const w = workspace();
    const { h } = host(w.dir, new Map([[w.blob, w.bytes]]));
    await checkHistory(h, { full: false });
    expect(await fullDue(h.git)).toBe(false);
    await doubt(h.git, 'the computer went down');
    await doubt(h.git, 'another reason, later');
    expect(await lastChecked(h.git)).toMatchObject({ doubt: 'the computer went down' });
    expect(await fullDue(h.git)).toBe(true);
    // A light check leaves it in doubt; one in full ends it.
    expect(await checkHistory(h, { full: false })).toMatchObject({ doubt: 'the computer went down' });
    expect((await checkHistory(h, { full: true })).doubt).toBeUndefined();
    expect(await fullDue(h.git)).toBe(false);
  });

  it('is in doubt once a light check finds something, and where its folder is a copy (1081)', async () => {
    const w = workspace();
    rmSync(w.object);
    const { h } = host(w.dir, new Map([[w.blob, w.bytes]]));
    expect(await checkHistory(h, { full: false })).toMatchObject({ mended: 1, doubt: 'a check found something missing or damaged' });
    await checkHistory(h, { full: true });
    // The folder as first looked at, and looked at again: the same folder, no doubt.
    await folderLookedAt(h.git);
    await folderLookedAt(h.git);
    expect(await fullDue(h.git)).toBe(false);
    // Another number than the one kept: a copy of the folder.
    await keepChecked(h.git, (was) => ({ ...was, folder: was.folder! + 1 }));
    await folderLookedAt(h.git);
    expect(await lastChecked(h.git)).toMatchObject({ doubt: 'its folder is a copy of the one last checked' });
  });

  it('is read through a few objects at a time, going on from where it stopped, and a damaged one found (1081)', async () => {
    const w = workspace();
    const repo = new LibgitRepository(lg!, w.dir);
    const all = [...new Set(await repo.objectIds())].sort();
    // A step of one byte reads the first few and stops; the next goes on after them.
    const first = await readOn(repo, '', 1);
    expect(first).toMatchObject({ done: false, unsound: [] });
    expect(first.objects).toBeLessThan(all.length);
    expect(first.after).toBe(all[first.objects - 1]);
    const seen = first.objects;
    let at = first;
    let steps = 1;
    let read = seen;
    while (!at.done) {
      at = await readOn(repo, at.after, 1);
      read += at.objects;
      steps++;
    }
    expect(read).toBe(all.length);
    expect(steps).toBeGreaterThan(1);
    // Damaged where it lies: found by the step that reaches it, and by no other.
    chmodSync(w.object, 0o644);
    writeFileSync(w.object, Buffer.from('not a git object at all'));
    const again = new LibgitRepository(lg!, w.dir);
    expect((await readOn(again, '', Infinity)).unsound).toEqual([w.blob]);
    expect((await readOn(again, w.blob, Infinity)).unsound).toEqual([]);
  });

  it('a host reads its history through in steps, rests a day once through, and checks in full where a step finds damage (1081)', async () => {
    const w = workspace();
    initWorkspace(w.dir);
    const running = await startHost({ dir: w.dir, run: { engines: [] }, watchFiles: false, checkHistory: false });
    const h = running.host;
    try {
      // Step by step through its own history, then the sealed copies (none here): a pass ended.
      for (let i = 0; i < 200 && !(await h.historyChecked())?.readAt; i++) await h.historyStep({ bytes: 1 });
      const through = await h.historyChecked();
      expect(through?.readAt).toBeTruthy();
      expect(through?.walk).toBeUndefined();
      // Within a day of that, no pass begins.
      await h.historyStep({ bytes: 1 });
      expect((await h.historyChecked())?.walk).toBeUndefined();
      // A day on, with a file damaged: the pass that reaches it puts the history in doubt, and no step goes on meanwhile.
      await keepChecked(h.git, (was) => ({ ...was, readAt: new Date(Date.now() - 25 * 60 * 60_000).toISOString() }));
      chmodSync(w.object, 0o644);
      writeFileSync(w.object, Buffer.from('not a git object at all'));
      await h.historyStep();
      expect((await h.historyChecked())?.doubt).toMatch(/1 object could not be read/);
      const walk = (await h.historyChecked())?.walk;
      await h.historyStep();
      expect((await h.historyChecked())?.walk).toEqual(walk);
      // The check then is in full, and ends the doubt.
      expect((await h.checkHistoryNow()).full).toBe(true);
      expect((await h.historyChecked())?.doubt).toBeUndefined();
    } finally {
      await running.close();
    }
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
    const mending = join(w.dir, '.git', 'kuraa', 'history', 'mending');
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

  /**
   * A whole copy that is a clone made before the damage, giving the whole of a history as a device does (0860): by its
   * pack, served as servePack serves one, asked as fetchWhole asks. No file by itself (`get` has none).
   */
  function wholeCopy(dir: string, into: HistoryCheckHost['git']): { copies: WholeCopies; asked: string[] } {
    const copyDir = mkdtempSync(join(tmpdir(), 'kuraa-history-copy-'));
    dirs.push(copyDir);
    git(copyDir, 'clone', '-q', '--no-local', dir, '.');
    const copy = new LibgitRepository(lg!, copyDir);
    const asked: string[] = [];
    const copies = {
      get: async () => new Map(),
      prove: async () => new Map(),
      history: async (space: string) => {
        asked.push(space);
        const [asking, serving] = duplexPair();
        const served = servePack(copy, serving, { hidden: [] });
        const held = await fetchWhole(into as LibgitRepository, asking, { want: space ? `refs/spaces/${space}/heads/` : 'refs/heads/', maxBytes: 1 << 30 });
        await served;
        return held;
      },
    } as WholeCopies;
    return { copies, asked };
  }

  it('mends a commit gone from the middle of the history, from the whole of it as a whole copy has it (0860)', async () => {
    const w = workspace();
    const first = git(w.dir, 'rev-parse', 'HEAD~1');
    const { h, logs } = host(w.dir, null);
    const { copies, asked } = wholeCopy(w.dir, h.git);
    rmSync(join(w.dir, '.git', 'objects', first.slice(0, 2), first.slice(2)));
    h.wholeCopies = () => copies;
    const checked = await checkHistory(h, { full: false });
    expect(asked).toEqual(['']);
    expect(checked).toMatchObject({ mended: 1, problem: null });
    expect(git(w.dir, 'cat-file', '-t', first)).toBe('commit');
    expect(logs.some((l) => /mended from a whole copy/.test(l))).toBe(true);
    // Nothing of the whole copy's pack kept: only what was damaged was written.
    expect(readdirSync(join(w.dir, '.git', 'objects')).filter((f) => f.startsWith('incoming-'))).toEqual([]);
  });

  it('mends a damaged tree, read where it lies as other bytes than its id says (0860)', async () => {
    const w = workspace();
    const tree = git(w.dir, 'rev-parse', 'HEAD~1^{tree}');
    const { h } = host(w.dir, null);
    const { copies } = wholeCopy(w.dir, h.git);
    const file = join(w.dir, '.git', 'objects', tree.slice(0, 2), tree.slice(2));
    chmodSync(file, 0o644);
    writeFileSync(file, Buffer.from('not a git object at all'));
    h.wholeCopies = () => copies;
    expect(await checkHistory(h, { full: false })).toMatchObject({ mended: 1, problem: null });
    expect(git(w.dir, 'cat-file', '-t', tree)).toBe('tree');
  });

  /**
   * Four versions of one long file, packed as deltas of each other with whatever `more` commits, and a base others are
   * stored against damaged inside the pack: its stored bytes written over, so that none of those can be read either.
   */
  function damagedBase(w: ReturnType<typeof workspace>, more: (lines: string[]) => void = () => undefined): { base: string; bytes: Buffer; pack: string } {
    const lines = Array.from({ length: 400 }, (_, i) => `Line ${i} of the long chapter, written out in full.`);
    for (let v = 0; v < 4; v++) {
      lines[v * 50] = `Changed in version ${v}.`;
      writeFileSync(join(w.dir, 'long.md'), lines.join('\n') + '\n');
      git(w.dir, 'add', '-A');
      git(w.dir, 'commit', '-qm', `Version ${v}`);
    }
    more(lines);
    git(w.dir, 'repack', '-adq', '--window=10', '--depth=50');
    git(w.dir, 'prune-packed');
    const packDir = join(w.dir, '.git', 'objects', 'pack');
    const idx = readdirSync(packDir).find((f) => f.endsWith('.idx'))!;
    // `<id> <type> <size> <size in pack> <offset> [<depth> <base>]`: a base others are stored against.
    const rows = git(w.dir, 'verify-pack', '-v', join(packDir, idx)).split('\n').map((l) => l.split(/\s+/)).filter((r) => /^[0-9a-f]{40}$/.test(r[0]!) && r[1]);
    const bases = new Set(rows.filter((r) => r.length >= 7).map((r) => r[6]!));
    const base = rows.find((r) => bases.has(r[0]!) && r[1] === 'blob' && Number(r[3]) > 40)!;
    expect(base).toBeTruthy();
    const bytes = execFileSync('git', ['cat-file', 'blob', base[0]!], { cwd: w.dir });
    const packFile = join(packDir, idx.replace(/\.idx$/, '.pack'));
    chmodSync(packFile, 0o644);
    const fd = openSync(packFile, 'r+');
    writeSync(fd, Buffer.alloc(16, 0xff), 0, 16, Number(base[4]) + 8);
    closeSync(fd);
    expect(() => git(w.dir, 'cat-file', '-p', base[0]!)).toThrow();
    return { base: base[0]!, bytes, pack: idx.replace(/\.idx$/, '') };
  }

  it('mends a file damaged in a pack where others are stored against it, taking the pack out whole (0860)', async () => {
    const w = workspace();
    const { h, logs } = host(w.dir, new Map());
    const { base } = damagedBase(w, () => {
      const { copies } = wholeCopy(w.dir, h.git);
      h.wholeCopies = () => copies;
    });
    const checked = await checkHistory(h, { full: true });
    expect(checked).toMatchObject({ problem: null });
    expect(checked.mended).toBeGreaterThan(1);
    expect(git(w.dir, 'cat-file', '-p', base)).toContain('Line 399');
    // The whole history whole again, as git's own check finds it.
    expect(() => git(w.dir, 'fsck', '--full', '--no-dangling')).not.toThrow();
    expect(logs.some((l) => /mended from a whole copy/.test(l))).toBe(true);
    // All of the pack was in the whole copy: nothing kept of it (1089).
    expect(existsSync(join(w.dir, '.git', 'kuraa', 'history', 'damaged-packs'))).toBe(false);
  });

  it('keeps a damaged pack that held a version no whole copy has, from which git can still read it (1089)', async () => {
    const w = workspace();
    const { h, logs } = host(w.dir, new Map());
    let mine = '';
    const { base, bytes, pack } = damagedBase(w, (lines) => {
      const { copies } = wholeCopy(w.dir, h.git);
      h.wholeCopies = () => copies;
      // Shorter than the others, so stored against one of them.
      writeFileSync(join(w.dir, 'long.md'), lines.slice(0, 390).join('\n') + '\nOnly here.\n');
      git(w.dir, 'commit', '-qam', 'Only here');
      mine = git(w.dir, 'rev-parse', 'HEAD:long.md');
    });
    expect(() => git(w.dir, 'cat-file', '-p', mine)).toThrow();
    const checked = await checkHistory(h, { full: true });
    expect(checked.mended).toBeGreaterThan(1);
    expect(checked.problem).toContain(mine);
    const kept = join(w.dir, '.git', 'kuraa', 'history', 'damaged-packs');
    expect(readdirSync(kept).sort()).toEqual([`${pack}.idx`, `${pack}.pack`]);
    expect(logs.some((l) => /that pack is kept in/.test(l))).toBe(true);
    // Beside a sound copy of the damaged base, what only this device had is read from it.
    const apart = mkdtempSync(join(tmpdir(), 'kuraa-history-apart-'));
    dirs.push(apart);
    git(apart, 'init', '-q');
    for (const f of readdirSync(kept)) copyFileSync(join(kept, f), join(apart, '.git', 'objects', 'pack', f));
    const loose = join(apart, '.git', 'objects', base.slice(0, 2));
    mkdirSync(loose, { recursive: true });
    writeFileSync(join(loose, base.slice(2)), deflateSync(Buffer.concat([Buffer.from(`blob ${bytes.length}\0`), bytes])));
    expect(git(apart, 'cat-file', '-p', mine)).toContain('Only here.');
  });

  it('writes a commit kept from a mending cut short, by its kind (0860)', async () => {
    const w = workspace();
    const first = git(w.dir, 'rev-parse', 'HEAD~1');
    const object = join(w.dir, '.git', 'objects', first.slice(0, 2), first.slice(2));
    const raw = execFileSync('git', ['cat-file', 'commit', first], { cwd: w.dir });
    rmSync(object);
    const mending = join(w.dir, '.git', 'kuraa', 'history', 'mending');
    mkdirSync(mending, { recursive: true });
    writeFileSync(join(mending, `${first}.commit`), raw);
    const { h } = host(w.dir, null);
    expect(await checkHistory(h, { full: false })).toMatchObject({ mended: 1, problem: null });
    expect(git(w.dir, 'cat-file', '-t', first)).toBe('commit');
    expect(readdirSync(mending)).toEqual([]);
  });
});
