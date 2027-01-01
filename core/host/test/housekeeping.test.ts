// A repository's housekeeping where there is no git program (0256): loose objects and many packs gathered into a
// pack, and only what that pack is seen to hold taken away; checked by git's own fsck. Skipped where libgit2 is not
// built here (node core/git-native/build/build-es-git.mjs).
import { afterEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, truncateSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { libgit } from '@kuraa-writer/git-native';
import { dropObjects, gather, indexIds, LOOSE_LEAST, LOOSE_MOST, looseBatches, looseBytes, looseIds, outweighsPacks, packedAgain, packsIn, prunePacked } from '../src/housekeeping.js';
import { LibgitRepository } from '../src/repositoryLibgit.js';
import { GitProgram } from '../src/gitProgram.js';
import { rm } from 'node:fs/promises';
import { whenLetGo } from '../src/heldFiles.js';

const lg = libgit();
const dirs: string[] = [];
const opened: LibgitRepository[] = [];
const git = (dir: string, ...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();

afterEach(async () => {
  for (const r of opened.splice(0)) r.close();
  // On Windows a repository's files are held a while after it closes (heldFiles.ts): let go of, and tried again.
  for (const d of dirs.splice(0)) await whenLetGo(() => rm(d, { recursive: true, force: true }));
});

/** A repository with a few commits, and a libgit2 one on it with no git program beside it. */
function repository(): { dir: string; objects: string; repo: LibgitRepository } {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-tidy-'));
  dirs.push(dir);
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.name', 'Ada');
  git(dir, 'config', 'user.email', 'ada@example.org');
  // Git's own housekeeping kept out of it.
  git(dir, 'config', 'gc.auto', '0');
  for (let i = 0; i < 3; i++) {
    writeFileSync(join(dir, `note-${i}.md`), `# Note ${i}\n\n${'The tide was out. '.repeat(20 + i)}\n`);
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', `Note ${i}`);
  }
  const repo = new LibgitRepository(lg!, dir);
  opened.push(repo);
  return { dir, objects: join(dir, '.git', 'objects'), repo };
}

/** Every object git can reach or finds there, each with its type: what must be there after housekeeping. */
const everything = (dir: string) => git(dir, 'cat-file', '--batch-all-objects', '--batch-check').split('\n').sort();

/** How long a test of `heavy` may take: 12 s alone, 80 beside the whole suite on a busy computer. */
const HEAVY_MS = 240_000;

/** Loose objects enough to be packing for a while, in a commit (git packs only what one names); their ids. */
function heavy(dir: string): string[] {
  for (let i = 0; i < 60; i++) writeFileSync(join(dir, `heavy-${i}.txt`), randomBytes(400_000).toString('base64'));
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'Heavy');
  return git(dir, 'ls-files', '-s', 'heavy-*').split('\n').map((l) => l.split(' ')[1]!);
}

/** Many loose objects: blobs written by libgit2, until git's count of them (folder 17, times 256) is past `n`. */
async function loose(repo: LibgitRepository, objects: string, n: number): Promise<void> {
  for (let i = 0; !existsSync(join(objects, '17')) || readdirSync(join(objects, '17')).length * 256 <= n; i++) await repo.writeBlob(`blob ${i}\n`);
}

describe.skipIf(!lg)('housekeeping without the git program', () => {
  it('packs loose objects once there are many, and takes away only what the pack holds', async () => {
    const { dir, objects, repo } = repository();
    await loose(repo, objects, 300);
    const before = everything(dir);
    const head = git(dir, 'rev-parse', 'HEAD');
    // Not due: nothing done.
    git(dir, 'config', 'gc.auto', '100000');
    await repo.tidy();
    expect(looseIds(objects).length).toBeGreaterThan(300);
    expect(packsIn(objects)).toEqual([]);
    git(dir, 'config', 'gc.auto', '300');
    await repo.tidy();
    expect(looseIds(objects)).toEqual([]);
    const [pack] = packsIn(objects);
    expect(indexIds(join(objects, 'pack', `${pack!.name}.idx`)).sort()).toEqual(before.map((l) => l.split(' ')[0]).sort());
    expect(everything(dir)).toEqual(before);
    expect(git(dir, 'rev-parse', 'HEAD')).toBe(head);
    git(dir, 'fsck', '--full', '--strict', '--no-dangling');
    // The fan-out folders emptied are gone.
    expect(readdirSync(objects).sort()).toEqual(['info', 'pack']);
    // And read through libgit2 as before.
    expect(await repo.commitAt('HEAD')).toBe(head);
    expect((await repo.read((await repo.objectAt('HEAD', 'note-1.md'))!)).toString()).toContain('# Note 1');
  });

  it('has a version let go of as loose objects are being packed wait for the pack, which would hold it again (1088)', async () => {
    const { dir, objects } = repository();
    git(dir, 'config', 'gc.auto', '6700');
    const one = new LibgitRepository(lg!, dir, {}, GitProgram.at(dir));
    opened.push(one);
    const ids = heavy(dir);
    await one.tidy();
    // git has begun, and has read which there are.
    await new Promise((r) => setTimeout(r, 150));
    expect(await one.dropVersions([ids[7]!])).toBe(1);
    // The pack git was making, there: were they not to take turns, only now.
    await vi.waitFor(() => expect(packsIn(objects)).not.toEqual([]), { timeout: 20_000 });
    await one.stopTidying();
    const left = everything(dir).map((l) => l.split(' ')[0]);
    expect(left).not.toContain(ids[7]);
    expect(ids.filter((id) => !left.includes(id))).toEqual([ids[7]]);
  }, HEAVY_MS);

  it.each(['no git program', 'the git program'])('ends as the repository closes: nothing is written in its folder after, nor begun again (1088), with %s', async (which) => {
    const { dir } = repository();
    git(dir, 'config', 'gc.auto', '6700');
    heavy(dir);
    const before = everything(dir);
    const files = () => readdirSync(join(dir, '.git'), { recursive: true }).map(String).sort();
    // Asked, and closed at once; and closed as the pack is being made.
    for (const ms of [0, 60]) {
      const one = new LibgitRepository(lg!, dir, {}, which === 'the git program' ? GitProgram.at(dir) : null);
      opened.push(one);
      const asked = one.tidy();
      if (ms) await new Promise((r) => setTimeout(r, ms));
      await one.stopTidying();
      const left = files();
      expect(left.filter((f) => /tmp_|\.tmp-|\.lock$/.test(f))).toEqual([]);
      await asked;
      expect(await one.tidy()).toBe(false);
      // Longer than the whole pack takes: what went on would be seen.
      await new Promise((r) => setTimeout(r, 4000 * (Number(process.env.KURAA_TEST_SLOW ?? 1) || 1)));
      expect(files()).toEqual(left);
      expect(everything(dir)).toEqual(before);
    }
    git(dir, 'fsck', '--full', '--strict', '--no-dangling');
  }, HEAVY_MS);

  it.each(['no git program', 'the git program'])('packs loose objects however few once they outweigh the packs (1088), with %s', async (which) => {
    const { dir, objects, repo: alone } = repository();
    const repo = which === 'the git program' ? new LibgitRepository(lg!, dir, {}, GitProgram.at(dir)) : alone;
    if (repo !== alone) opened.push(repo);
    // A large file changed a little at each commit, that no compression makes smaller: loose, each version whole.
    const pages = Array.from({ length: 1000 }, () => randomBytes(1024).toString('base64'));
    const write = (n: number) => {
      pages[n] = 'changed';
      writeFileSync(join(dir, 'list.json'), pages.join('\n'));
      git(dir, 'add', '-A');
      git(dir, 'commit', '-q', '-m', `Change ${n}`);
    };
    for (let i = 0; i < 3; i++) write(i);
    git(dir, 'config', 'gc.auto', '6700');
    await repo.tidy();
    // Under the least: left.
    expect(packsIn(objects)).toEqual([]);
    for (let i = 3; i < 8; i++) write(i);
    const before = everything(dir);
    const weighed = await looseBytes(objects);
    // None where the repository says no housekeeping.
    git(dir, 'config', 'gc.auto', '0');
    await repo.tidy();
    expect(packsIn(objects)).toEqual([]);
    git(dir, 'config', 'gc.auto', '6700');
    await repo.tidy();
    await vi.waitFor(() => expect(looseIds(objects)).toEqual([]), { timeout: 20_000 });
    expect(everything(dir)).toEqual(before);
    // Most of each version was the last one's.
    expect(packsIn(objects)[0]!.size).toBeLessThan(weighed / 3);
    git(dir, 'fsck', '--full', '--strict', '--no-dangling');
    // Not again until as much has come since.
    write(8);
    await repo.tidy();
    expect(looseIds(objects).length).toBeGreaterThan(0);
    expect(packsIn(objects)).toHaveLength(1);
  });

  /** A repository with git's program or without, housekeeping on, and a commit of `mb` megabytes no compression makes smaller. */
  const weighing = (which: string) => {
    const { dir, objects } = repository();
    git(dir, 'config', 'gc.auto', '6700');
    const program = which === 'the git program' ? GitProgram.at(dir) : null;
    const repo = new LibgitRepository(lg!, dir, {}, program);
    opened.push(repo);
    let n = 0;
    const commit = (mb: number) => {
      writeFileSync(join(dir, `big-${++n}.bin`), randomBytes(mb * 1024 * 1024));
      git(dir, 'add', '-A');
      git(dir, 'commit', '-q', '-m', `Big ${n}`);
    };
    /** What was asked for in the background, ended. */
    const ended = () => vi.waitFor(() => expect((repo as unknown as { packingLoose: unknown }).packingLoose).toBeNull(), { timeout: 20_000 });
    return { dir, objects, repo, program, commit, ended };
  };

  it.each(['no git program', 'the git program'])('weighs what is loose against the packs, not by the least alone (1088), with %s', async (which) => {
    const { dir, objects, repo, commit, ended } = weighing(which);
    commit(8);
    git(dir, 'repack', '-q', '-a', '-d');
    // More than the least, less than the pack: left.
    commit(6);
    expect(await looseBytes(objects)).toBeGreaterThan(LOOSE_LEAST);
    await repo.tidy();
    await ended();
    expect(looseIds(objects).length).toBeGreaterThan(0);
    expect(packsIn(objects)).toHaveLength(1);
    // More than the pack: packed, the pack there was left as it is.
    commit(4);
    const before = everything(dir);
    const [had] = packsIn(objects);
    await repo.tidy();
    await ended();
    expect(looseIds(objects)).toEqual([]);
    expect(packsIn(objects)).toHaveLength(2);
    expect(packsIn(objects).map((p) => p.name)).toContain(had!.name);
    expect(everything(dir)).toEqual(before);
    git(dir, 'fsck', '--full', '--strict', '--no-dangling');
  });

  it('does not weigh again what git left loose, as nothing reaches it, but what comes beside it (1088)', async () => {
    const { objects, repo, program, commit, ended } = weighing('the git program');
    const packs = vi.spyOn(program!, 'packLoose');
    await repo.writeBlob(randomBytes(5 * 1024 * 1024));
    for (let i = 0; i < 2; i++) {
      await repo.tidy();
      await ended();
    }
    expect(packs).toHaveBeenCalledTimes(1);
    expect(await looseBytes(objects)).toBeGreaterThan(LOOSE_LEAST);
    commit(5);
    await repo.tidy();
    await ended();
    expect(packs).toHaveBeenCalledTimes(2);
  });

  it.each(['no git program', 'the git program'])('says that it could not be packed, and tries again once as much more has come (1088), with %s', async (which) => {
    const { objects, repo, commit, ended } = weighing(which);
    const said = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const place = join(objects, 'pack');
    const lines = () => said.mock.calls.map((c) => String(c[0])).filter((l) => /could not be packed smaller/.test(l));
    try {
      commit(5);
      // Nothing can be written there.
      rmSync(place, { recursive: true, force: true });
      writeFileSync(place, '');
      for (let i = 0; i < 2; i++) {
        await repo.tidy();
        await ended();
      }
      expect(lines()).toHaveLength(1);
      expect(looseIds(objects).length).toBeGreaterThan(0);
      rmSync(place);
      mkdirSync(place);
      commit(5);
      await repo.tidy();
      await ended();
      expect(looseIds(objects)).toEqual([]);
      expect(lines()).toHaveLength(1);
    } finally {
      said.mockRestore();
    }
  });

  it.each(['no git program', 'the git program'])('packs all but an object whose file is cut short, which it names (1093), with %s', async (which) => {
    const { dir, objects, repo, commit, ended } = weighing(which);
    const said = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      for (let i = 0; i < 6; i++) commit(1);
      const id = git(dir, 'rev-parse', 'HEAD:big-3.bin');
      const file = join(objects, id.slice(0, 2), id.slice(2));
      const whole = readFileSync(file);
      rmSync(file);
      writeFileSync(file, whole.subarray(0, whole.length >> 1));
      const before = everything(dir);
      await repo.tidy();
      await ended();
      expect(looseIds(objects)).toEqual([id]);
      expect(packsIn(objects)).toHaveLength(1);
      expect(everything(dir)).toEqual(before);
      expect(said.mock.calls.map((c) => String(c[0])).filter((l) => l.includes(id) && /left out/.test(l))).toHaveLength(1);
      expect(await repo.commitAt('HEAD')).toBe(git(dir, 'rev-parse', 'HEAD'));
    } finally {
      said.mockRestore();
    }
  });

  it('git’s own word of why it could not, where it fails (1088)', async () => {
    const { dir, program, commit } = weighing('the git program');
    commit(1);
    // A commit whose tree is gone: git's repack stops there.
    const tree = git(dir, 'rev-parse', 'HEAD^{tree}');
    rmSync(join(dir, '.git', 'objects', tree.slice(0, 2), tree.slice(2)), { force: true });
    await expect(program!.packLoose()).rejects.toThrow(tree);
    // Stopped as its repository closes: nothing to say.
    program!.stopTidying();
    await program!.packLoose();
  });

  it('packs one repository at a time, however many ask; one that closes as it waits never begins (0099, 1088)', async () => {
    const all = [0, 1, 2].map(() => weighing('the git program'));
    const begun: number[] = [];
    let go = () => {};
    const held = new Promise<void>((r) => (go = r));
    all.forEach((w, i) => vi.spyOn(w.program!, 'packLoose').mockImplementation(async () => {
      begun.push(i);
      if (i === 0) await held;
    }));
    for (const w of all) {
      w.commit(5);
      await w.repo.tidy();
    }
    await vi.waitFor(() => expect(begun).toEqual([0]));
    await all[1]!.repo.stopTidying();
    // Asked again as it waits: not twice.
    await all[2]!.repo.tidy();
    expect(begun).toEqual([0]);
    go();
    await all[2]!.ended();
    expect(begun).toEqual([0, 2]);
  });

  it('groups loose objects by weight, in the order they were written; one larger left loose (1093)', async () => {
    const { objects, repo } = weighing('no git program');
    for (const id of looseIds(objects)) rmSync(join(objects, id.slice(0, 2), id.slice(2)));
    const ids: string[] = [];
    for (const [i, kb] of [40, 40, 40, 200, 40].entries()) {
      const id = await repo.writeBlob(randomBytes(kb * 1024));
      ids.push(id);
      const at = new Date(Date.UTC(2026, 0, 1 + i));
      utimesSync(join(objects, id.slice(0, 2), id.slice(2)), at, at);
    }
    const [a, b, c, , d] = ids;
    expect(await looseBatches(objects, 100 * 1024)).toEqual([[a, b], [c, d]]);
    expect(outweighsPacks(objects, LOOSE_LEAST)).toBe(false);
    expect(outweighsPacks(objects, LOOSE_LEAST + 1)).toBe(true);
    // Beside packs however large, LOOSE_MOST is enough: a pack of twice that, by its size alone.
    const pack = join(objects, 'pack', `pack-${'a'.repeat(40)}`);
    mkdirSync(join(objects, 'pack'), { recursive: true });
    for (const ext of ['pack', 'idx']) writeFileSync(`${pack}.${ext}`, '');
    truncateSync(`${pack}.pack`, 2 * LOOSE_MOST);
    expect(outweighsPacks(objects, LOOSE_MOST)).toBe(false);
    expect(outweighsPacks(objects, LOOSE_MOST + 1)).toBe(true);
  });

  it('takes away a pack git left half written a day ago, never one being written', async () => {
    const { objects, repo } = weighing('no git program');
    mkdirSync(join(objects, 'pack'), { recursive: true });
    // git's, and libgit2's (1093).
    for (const name of ['tmp_pack_', 'pack_git2_']) {
      const [old, now] = ['aB3dE5', 'xY7zW9'].map((f) => join(objects, 'pack', name + f)) as [string, string];
      for (const f of [old, now]) writeFileSync(f, 'PACK');
      const before = new Date(Date.now() - 25 * 60 * 60 * 1000);
      utimesSync(old, before, before);
      await repo.tidy();
      expect([existsSync(old), existsSync(now)]).toEqual([false, true]);
    }
  });

  it('gathers many packs into one, all but the largest and those kept', async () => {
    const { dir, objects, repo } = repository();
    git(dir, 'repack', '-q', '-a', '-d');
    // Small packs, one after each commit, and one kept.
    for (let i = 0; i < 4; i++) {
      writeFileSync(join(dir, `more-${i}.md`), `More ${i}\n`);
      git(dir, 'add', '-A');
      git(dir, 'commit', '-q', '-m', `More ${i}`);
      git(dir, 'repack', '-q', '-d');
    }
    const packs = packsIn(objects);
    expect(packs.length).toBe(5);
    const kept = packs[0]!;
    writeFileSync(join(objects, 'pack', `${kept.name}.keep`), '');
    const largest = packs.reduce((a, b) => (b.size > a.size ? b : a));
    const before = everything(dir);
    git(dir, 'config', 'gc.autoPackLimit', '2');
    await repo.tidy();
    const after = packsIn(objects).map((p) => p.name);
    expect(after).toContain(kept.name);
    expect(after).toContain(largest.name);
    expect(after.length).toBe(3);
    expect(everything(dir)).toEqual(before);
    git(dir, 'fsck', '--full', '--strict', '--no-dangling');
    // Read through libgit2 after its packs went: opened again.
    expect(await repo.commitAt('HEAD~2')).toBe(git(dir, 'rev-parse', 'HEAD~2'));
  });

  it('says whether packs were taken away, by itself or by the git program, and is opened again then (0613 L21)', async () => {
    const windows = process.platform === 'win32';
    const { dir, objects, repo } = repository();
    git(dir, 'repack', '-q', '-a', '-d');
    for (let i = 0; i < 3; i++) {
      writeFileSync(join(dir, `more-${i}.md`), `More ${i}\n`);
      git(dir, 'add', '-A');
      git(dir, 'commit', '-q', '-m', `More ${i}`);
      git(dir, 'repack', '-q', '-d');
    }
    expect(await repo.commitAt('HEAD')).toBe(git(dir, 'rev-parse', 'HEAD'));
    // Not due: none taken away.
    expect(await repo.tidy()).toBe(false);
    git(dir, 'config', 'gc.autoPackLimit', '2');
    // On Windows a pack libgit2 holds open cannot be taken away: left, and gathered again later (housekeeping.ts).
    expect(await repo.tidy()).toBe(!windows);
    if (!windows) expect(packsIn(objects).length).toBeLessThan(4);
    expect(await repo.commitAt('HEAD~2')).toBe(git(dir, 'rev-parse', 'HEAD~2'));
    // By git's own housekeeping, where there is the program (gc --auto, in the foreground here).
    for (let i = 0; i < 3; i++) {
      writeFileSync(join(dir, `again-${i}.md`), `Again ${i}\n`);
      git(dir, 'add', '-A');
      git(dir, 'commit', '-q', '-m', `Again ${i}`);
      git(dir, 'repack', '-q', '-d');
    }
    git(dir, 'config', 'gc.autoDetach', 'false');
    // (gc.auto 0 turns gc --auto off whole, its pack limit too.)
    git(dir, 'config', 'gc.auto', '100000');
    const withProgram = new LibgitRepository(lg!, dir, {}, GitProgram.at(dir));
    opened.push(withProgram);
    expect(await withProgram.commitAt('HEAD')).toBe(git(dir, 'rev-parse', 'HEAD'));
    git(dir, 'config', 'gc.autoPackLimit', '0');
    expect(await withProgram.tidy()).toBe(false);
    git(dir, 'config', 'gc.autoPackLimit', '2');
    expect(await withProgram.tidy()).toBe(true);
    expect(await withProgram.commitAt('HEAD~2')).toBe(git(dir, 'rev-parse', 'HEAD~2'));
  });

  it('gathers of too many packs the smallest alone, as many as the bound allows, two at least (1157)', () => {
    const { dir, objects, repo } = repository();
    git(dir, 'repack', '-q', '-a', '-d');
    for (let i = 0; i < 4; i++) {
      writeFileSync(join(dir, `more-${i}.bin`), randomBytes(1000 * (i + 1)));
      git(dir, 'add', '-A');
      git(dir, 'commit', '-q', '-m', `More ${i}`);
      git(dir, 'repack', '-q', '-d');
    }
    const before = everything(dir);
    const packs = packsIn(objects);
    const write = (ids: string[]) => writePack(repo, dir, ids);
    // Room for three: the three smallest become one, the others as they were.
    expect(gather({ objects, looseLimit: 0, packLimit: 2, most: packs.slice(0, 3).reduce((n, p) => n + p.size, 0), write })).toMatchObject({ packsRemoved: 3 });
    const after = packsIn(objects).map((p) => p.name);
    expect(after).toHaveLength(packs.length - 2);
    expect(after).toEqual(expect.arrayContaining(packs.slice(3).map((p) => p.name)));
    // Room for none: two all the same, or there would be too many for good.
    expect(gather({ objects, looseLimit: 0, packLimit: 2, most: 1, write })).toMatchObject({ packsRemoved: 2 });
    expect(everything(dir)).toEqual(before);
    git(dir, 'fsck', '--full', '--strict', '--no-dangling');
  });

  it('weighs again only the folders of loose objects that changed (1157)', async () => {
    const objects = mkdtempSync(join(tmpdir(), 'kuraa-weighed-'));
    try {
      const file = (dir: string, n: number, bytes: number) => {
        mkdirSync(join(objects, dir), { recursive: true });
        writeFileSync(join(objects, dir, String(n).padStart(38, '0')), 'x'.repeat(bytes));
      };
      const settled = (dir: string, at: number) => utimesSync(join(objects, dir), at, at);
      file('0a', 1, 100);
      file('0b', 1, 10);
      settled('0a', 1_700_000_000);
      const before = new Map();
      expect(await looseBytes(objects, before)).toBe(110);
      // 0b changed a moment ago: it may yet, within the same tick.
      expect([...before.keys()]).toEqual(['0a']);
      file('0a', 2, 1000);
      file('0b', 2, 1);
      settled('0a', 1_700_000_001);
      expect(await looseBytes(objects, before)).toBe(1111);
      // One whose time says nothing changed is not looked into.
      file('0a', 3, 5000);
      settled('0a', 1_700_000_001);
      expect(await looseBytes(objects, before)).toBe(1111);
    } finally {
      rmSync(objects, { recursive: true });
    }
  });

  it('leaves an object it cannot read where it is, and packs the rest', async () => {
    const { dir, objects, repo } = repository();
    await loose(repo, objects, 300);
    const before = everything(dir);
    // A file cut short: not an object anyone could read, so not one to take away either.
    mkdirSync(join(objects, 'ab'), { recursive: true });
    const broken = join(objects, 'ab', 'cdef0123456789abcdef0123456789abcdef01');
    writeFileSync(broken, Buffer.from([0x78, 0x01]));
    git(dir, 'config', 'gc.auto', '300');
    await repo.tidy();
    expect(existsSync(broken)).toBe(true);
    expect(looseIds(objects)).toEqual(['abcdef0123456789abcdef0123456789abcdef01']);
    rmSync(broken);
    expect(everything(dir)).toEqual(before);
  });

  it('takes away past versions let go of, loose and packed, and nothing else with them (0756)', async () => {
    const { dir, objects, repo } = repository();
    const version = () => {
      writeFileSync(join(dir, 'paper.pdf'), randomBytes(20_000));
      git(dir, 'add', '-A');
      git(dir, 'commit', '-q', '-m', 'Paper');
      return git(dir, 'rev-parse', 'HEAD:paper.pdf');
    };
    const first = version();
    git(dir, 'repack', '-q', '-a', '-d');
    const second = version();
    const now = version();
    const [packed] = packsIn(objects);
    const before = everything(dir);
    expect(await repo.dropVersions([first, second])).toBe(2);
    // Exactly those two gone; the pack that held the first written again without it.
    expect(everything(dir)).toEqual(before.filter((l) => !l.startsWith(first) && !l.startsWith(second)));
    expect(packsIn(objects).map((p) => p.name)).not.toContain(packed!.name);
    expect(() => git(dir, 'cat-file', '-e', first)).toThrow();
    expect(() => git(dir, 'cat-file', '-e', second)).toThrow();
    // The current version, and the history, read through libgit2 after its pack went: opened again.
    expect((await repo.read(now)).length).toBe(20_000);
    expect(await repo.commitAt('HEAD~3')).toBe(git(dir, 'rev-parse', 'HEAD~3'));
    // Asked again: none left to take away.
    expect(await repo.dropVersions([first, second])).toBe(0);
  });

  it('takes away a pack written again by an earlier round without writing it once more (0756)', async () => {
    const { dir, objects, repo } = repository();
    writeFileSync(join(dir, 'paper.pdf'), randomBytes(20_000));
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Paper');
    const paper = git(dir, 'rev-parse', 'HEAD:paper.pdf');
    git(dir, 'repack', '-q', '-a', '-d');
    const [old] = packsIn(objects);
    // The earlier round's pack, of all but the version let go of; the old one left, as Windows leaves one held open.
    const rest = git(dir, 'rev-list', '--objects', '--all').split('\n').map((l) => l.split(' ')[0]!).filter((id) => id !== paper);
    execFileSync('git', ['pack-objects', '-q', join(objects, 'pack', 'pack')], { cwd: dir, input: `${rest.join('\n')}\n` });
    expect(packsIn(objects)).toHaveLength(2);
    const before = everything(dir);
    expect(dropObjects({ objects, drop: new Set([paper]), write: () => { throw new Error('written again'); } })).toEqual({ dropped: 1, packsRewritten: 1, held: [] });
    expect(packsIn(objects).map((p) => p.name)).not.toContain(old!.name);
    expect(everything(dir)).toEqual(before.filter((l) => !l.startsWith(paper)));
    void repo;
  });

  it('takes away the file of a pack it let go of, held open then (0756: Windows), and no other without its index (0832)', () => {
    const { objects } = repository();
    const packDir = join(objects, 'pack');
    mkdirSync(packDir, { recursive: true });
    const letGo = join(packDir, 'pack-0123456789abcdef0123456789abcdef01234567');
    const lost = join(packDir, 'pack-89abcdef0123456789abcdef0123456789abcdef.pack');
    writeFileSync(`${letGo}.pack`, 'PACK');
    writeFileSync(`${letGo}.let-go`, '');
    writeFileSync(lost, 'PACK');
    const hourAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
    utimesSync(lost, hourAgo, hourAgo);
    expect(dropObjects({ objects, drop: new Set(['0'.repeat(40)]), write: () => null }).dropped).toBe(0);
    expect(existsSync(`${letGo}.pack`)).toBe(false);
    expect(existsSync(`${letGo}.let-go`)).toBe(false);
    // One whose index was lost, which nothing here let go of: left, however old (none here to index it again).
    expect(existsSync(lost)).toBe(true);
  });

  it('indexes again a pack whose index was lost, an hour on, so what it holds is read again (0832)', async () => {
    const { dir, objects, repo } = repository();
    git(dir, 'repack', '-q', '-a', '-d');
    const [pack] = packsIn(objects);
    const before = everything(dir);
    const head = git(dir, 'rev-parse', 'HEAD');
    const packFile = join(objects, 'pack', `${pack!.name}.pack`);
    rmSync(join(objects, 'pack', `${pack!.name}.idx`));
    // Just now: as one being written, its index to come.
    await repo.tidy();
    expect(existsSync(join(objects, 'pack', `${pack!.name}.idx`))).toBe(false);
    const hourAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
    utimesSync(packFile, hourAgo, hourAgo);
    await repo.tidy();
    expect(existsSync(packFile)).toBe(true);
    expect(packsIn(objects).map((p) => p.name)).toEqual([pack!.name]);
    expect(everything(dir)).toEqual(before);
    expect(await repo.commitAt('HEAD~2')).toBe(git(dir, 'rev-parse', `${head}~2`));
    git(dir, 'fsck', '--full', '--strict', '--no-dangling');
  });

  it('leaves a kept pack as it is, and says that what it holds is still here (0756)', async () => {
    const { dir, objects, repo } = repository();
    writeFileSync(join(dir, 'paper.pdf'), randomBytes(20_000));
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'Paper');
    const paper = git(dir, 'rev-parse', 'HEAD:paper.pdf');
    git(dir, 'repack', '-q', '-a', '-d');
    const [pack] = packsIn(objects);
    writeFileSync(join(objects, 'pack', `${pack!.name}.keep`), '');
    const before = everything(dir);
    expect(dropObjects({ objects, drop: new Set([paper]), write: () => { throw new Error('nothing to write'); } })).toEqual({ dropped: 0, packsRewritten: 0, held: [] });
    expect(everything(dir)).toEqual(before);
    void repo;
  });

  it('does nothing where neither limit is passed, or where they are 0', () => {
    const { objects } = repository();
    let written = 0;
    const o = { objects, write: () => (written++, null) };
    expect(gather({ ...o, looseLimit: 0, packLimit: 0 })).toBeNull();
    expect(gather(o)).toBeNull();
    expect(written).toBe(0);
  });

  it('takes away loose objects a pack holds too, and nothing else, as git’s prune-packed (0956)', async () => {
    const { dir, objects } = repository();
    const before = everything(dir);
    git(dir, 'repack', '-q');
    const packed = looseIds(objects);
    expect(packed.length).toBeGreaterThan(0);
    // One loose object no pack holds: kept.
    writeFileSync(join(dir, 'loose.txt'), 'only loose\n');
    const extra = git(dir, 'hash-object', '-w', 'loose.txt');
    expect(prunePacked(objects)).toBe(packed.length);
    expect(looseIds(objects)).toEqual([extra]);
    expect(everything(dir).filter((l) => !l.startsWith(extra))).toEqual(before);
    git(dir, 'fsck', '--no-dangling');
  });

  it('gathers packs that hold the same objects again into one, the largest too, a multi-pack index with them (0956)', async () => {
    const { dir, objects, repo } = repository();
    const before = everything(dir);
    git(dir, 'repack', '-q', '-d');
    // The history taken in again, twice, as another device's whole pack is.
    for (const o of [['--window=0'], ['-c', 'pack.compression=0', '--window=0']]) {
      const settings = o[0] === '-c' ? o.slice(0, 2) : [];
      const pack = execFileSync('git', [...settings, 'pack-objects', '--all', '--stdout', '-q', ...o.slice(settings.length)], { cwd: dir, input: '' });
      execFileSync('git', ['index-pack', '--stdin'], { cwd: dir, input: pack });
    }
    expect(packsIn(objects).length).toBeGreaterThan(1);
    git(dir, 'multi-pack-index', 'write');
    expect(packedAgain(objects).again).toBeGreaterThan(0);
    const done = gather({ objects, looseLimit: 0, all: true, write: (ids) => writePack(repo, dir, ids) })!;
    expect(done.packsRemoved).toBeGreaterThan(0);
    expect(packsIn(objects)).toHaveLength(1);
    expect(packedAgain(objects).again).toBe(0);
    expect(readdirSync(join(objects, 'pack')).some((f) => f.startsWith('multi-pack-index'))).toBe(false);
    expect(everything(dir)).toEqual(before);
    git(dir, 'fsck', '--no-dangling');
  });
});

/** A pack of these objects written by git into the pack folder: its name. */
function writePack(_repo: LibgitRepository, dir: string, ids: string[]): string {
  return `pack-${execFileSync('git', ['pack-objects', '-q', join(dir, '.git', 'objects', 'pack', 'pack')], { cwd: dir, input: `${ids.join('\n')}\n`, encoding: 'utf8' }).trim()}`;
}
