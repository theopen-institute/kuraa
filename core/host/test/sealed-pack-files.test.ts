// A sealed pack's files (0804, 16): each its new snapshots hold is here, or accounted for (left out, let go of here),
// or fetched now from a whole copy; only one none can give refuses the pack. The sealed packs' own check, with a
// stand-in for the node around them: no logs, so a file is fetched from the whole copies alone.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { libgit } from '@kuraa-writer/git-native';
import { whenLetGo } from '../src/heldFiles.js';
import { letGoListFor, type FetchVersions, type WholeCopies } from '../src/peers/letGo.js';
import type { Repository } from '../src/repository.js';
import { LibgitRepository } from '../src/repositoryLibgit.js';
import { GitProgram } from '../src/gitProgram.js';
import { checkReached, type FoundAt } from '../src/peers/objectCheck.js';
import { everyoneSpace } from '../src/peers/policy.js';
import { SealedPacks, type SealedPacksContext } from '../src/peers/sealedPacks.js';
import { ProgramRepository } from './programRepository.js';

const lg = libgit();
const dirs: string[] = [];
const opened: Repository[] = [];
afterEach(async () => {
  for (const r of opened.splice(0)) r.close();
  for (const d of dirs.splice(0)) await whenLetGo(() => rm(d, { recursive: true, force: true }));
});

const git = (dir: string, args: string[], input?: string) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', ...(input !== undefined ? { input } : {}) }).trim();
const WORKSPACE = 'a-workspace';
const SPACE = 'abc0'.repeat(8);
const LOST = 'The lost notes.\n';

/** A history whose newest commit names `notes/lost.md` without having it, as a pack that lacked it would leave it. */
function history() {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-sealed-files-'));
  dirs.push(dir);
  git(dir, ['init', '-q', '-b', 'main']);
  git(dir, ['config', 'user.name', 'Ada']);
  git(dir, ['config', 'user.email', 'ada@example.org']);
  git(dir, ['commit', '-q', '--allow-empty', '-m', 'Begin']);
  const had = git(dir, ['rev-parse', 'HEAD']);
  const lost = git(dir, ['hash-object', '--stdin'], LOST);
  const inner = git(dir, ['mktree', '--missing'], `100644 blob ${lost}\tlost.md\n`);
  const root = git(dir, ['mktree', '--missing'], `040000 tree ${inner}\tnotes\n`);
  const tip = git(dir, ['commit-tree', root, '-p', had, '-m', 'Lose a file']);
  const repo = lg ? new LibgitRepository(lg, dir, {}, GitProgram.at(dir)) : ProgramRepository.at(dir);
  opened.push(repo);
  return { dir, had, tip, lost, repo };
}

/** Whole copies that give what `give` says (and are asked what), standing in for transfer.ts's. */
function copies(give: (oid: string) => string | null) {
  const asked: Parameters<FetchVersions>[0] = [];
  const whole: WholeCopies = {
    get: async (wanted) => {
      asked.push(...wanted);
      return new Map(wanted.flatMap((w) => {
        const text = give(w.oid);
        return text === null ? [] : [[w.oid, Buffer.from(text)] as const];
      }));
    },
    prove: async () => new Map(),
  };
  return { whole, asked };
}

/** The sealed packs' check of a space's files, as takePack asks it of checkReached. */
async function filesCheck(repo: Repository, whole: WholeCopies | null, space: string) {
  const state = mkdtempSync(join(tmpdir(), 'kuraa-sealed-state-'));
  dirs.push(state);
  const ctx = { stateDir: () => state, workspace: () => WORKSPACE, git: () => repo, log: () => undefined, wholeCopies: () => whole } as unknown as SealedPacksContext;
  const packs = new SealedPacks(ctx);
  type Check = (absent: string[], where: (oid: string) => FoundAt | undefined) => Promise<string[]>;
  return (packs as unknown as { filesMissing(space: string): Promise<Check> }).filesMissing(space);
}

const here = (dir: string, oid: string) => {
  try {
    git(dir, ['cat-file', '-e', oid]);
    return true;
  } catch {
    return false;
  }
};

describe('a sealed pack\'s files (0804, 16)', () => {
  it('fetches a file it lacks from a whole copy, asked by its space, commit and path, and writes it in', async () => {
    const h = history();
    const c = copies((oid) => (oid === h.lost ? LOST : null));
    expect(await checkReached(h.repo, [h.tip], [h.had], { blobs: await filesCheck(h.repo, c.whole, SPACE) })).toBeNull();
    expect(c.asked).toEqual([{ oid: h.lost, item: { type: 'blob', size: 0, space: SPACE, commit: h.tip, path: 'notes/lost.md' } }]);
    expect(here(h.dir, h.lost)).toBe(true);
  });

  it('asks for one of the everyone-space as the workspace\'s own history (\'\'), as letGo names it', async () => {
    const h = history();
    const c = copies((oid) => (oid === h.lost ? LOST : null));
    expect(await checkReached(h.repo, [h.tip], [h.had], { blobs: await filesCheck(h.repo, c.whole, everyoneSpace(WORKSPACE)) })).toBeNull();
    expect(c.asked[0]!.item.space).toBe('');
  });

  it('refuses the pack where no whole copy gives it, or one gives other bytes, or none is reached', async () => {
    for (const whole of [copies(() => null).whole, copies(() => 'Not the notes.\n').whole, null]) {
      const h = history();
      expect(await checkReached(h.repo, [h.tip], [h.had], { blobs: await filesCheck(h.repo, whole, SPACE) })).toContain(`the file ${h.lost} is not here`);
      expect(here(h.dir, h.lost)).toBe(false);
    }
  });

  it('asks nothing for a file this device let go of, or the pack left out (listed as let go of before it is taken)', async () => {
    const h = history();
    await letGoListFor(join(h.dir, '.git')).add(new Map([[h.lost, { type: 'blob' as const, size: LOST.length, space: SPACE, commit: h.tip, path: 'notes/lost.md' }]]));
    const c = copies(() => null);
    expect(await checkReached(h.repo, [h.tip], [h.had], { blobs: await filesCheck(h.repo, c.whole, SPACE) })).toBeNull();
    expect(c.asked).toEqual([]);
  });
});
