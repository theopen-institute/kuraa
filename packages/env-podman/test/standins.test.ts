// Folders holding a hidden file, shown as folders of their own (0137), without Podman: what each stand-in holds, what
// is mounted from the workspace and what still covered, and each made again as the workspace changes. A container
// shown them is in podman-hidden.test.ts.
import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DEFAULT_POLICY } from '@kuraa-writer/run-kit';
import { runArgs } from '../src/index.js';
import { showHidden, type Shown } from '../src/standins.js';

const made: string[] = [];
const shown: Shown[] = [];
afterEach(async () => {
  for (const s of shown.splice(0)) await s.remove();
  for (const d of made.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** A workspace: finance/ holding budget.md, notes.md, pay.csv and a folder 2024/ with q1.csv; private/; .git a pointer. */
function workspace(): { ws: string; state: string } {
  const ws = mkdtempSync(join(tmpdir(), 'kuraa-shown-'));
  made.push(ws);
  mkdirSync(join(ws, 'finance', '2024'), { recursive: true });
  writeFileSync(join(ws, 'finance', 'budget.md'), 'budget');
  writeFileSync(join(ws, 'finance', 'notes.md'), 'notes');
  writeFileSync(join(ws, 'finance', 'pay.csv'), 'secret');
  writeFileSync(join(ws, 'finance', '2024', 'q1.csv'), 'q1');
  mkdirSync(join(ws, 'private'));
  writeFileSync(join(ws, 'private', 'diary.md'), 'secret');
  writeFileSync(join(ws, '.git'), 'gitdir: /elsewhere\n');
  writeFileSync(join(ws, 'readme.md'), 'hello');
  return { ws, state: join(ws, '..', `${ws.split('/').pop()}-state`) };
}

async function show(ws: string, state: string, hide: string[]): Promise<Shown> {
  made.push(state);
  const s = await showHidden(ws, hide, state);
  shown.push(s);
  return s;
}

const host = (s: Shown, rel: string) => s.standIns.find((x) => x.rel === rel)!.host;

describe('a folder holding a hidden file', () => {
  it('is a stand-in of what may be seen: its files linked, its folders to be mounted, the hidden left out', async () => {
    const { ws, state } = workspace();
    const s = await show(ws, state, ['.git', 'finance/pay.csv', 'private']);
    expect(s.standIns.map((x) => x.rel)).toEqual(['finance']);
    expect(readdirSync(host(s, 'finance')).sort()).toEqual(['2024', 'budget.md', 'notes.md']);
    // The files are the workspace's own (hard links), the folder an empty one for a mount to go on.
    expect(lstatSync(join(host(s, 'finance'), 'budget.md')).ino).toBe(lstatSync(join(ws, 'finance', 'budget.md')).ino);
    expect(readdirSync(join(host(s, 'finance'), '2024'))).toEqual([]);
    expect(s.folders).toEqual(['finance/2024']);
    // A folder hidden whole, and the history's pointer, are covered as before.
    expect(s.covered.sort()).toEqual(['.git', 'private']);
  });

  it('leaves out the hidden file however it is named: a hard link to it under another name too', async () => {
    const { ws, state } = workspace();
    linkSync(join(ws, 'finance', 'pay.csv'), join(ws, 'finance', 'PAY-copy.csv'));
    const s = await show(ws, state, ['finance/pay.csv']);
    expect(readdirSync(host(s, 'finance')).sort()).toEqual(['2024', 'budget.md', 'notes.md']);
  });

  it('keeps a link as a link, and leaves out a hidden folder in it', async () => {
    const { ws, state } = workspace();
    symlinkSync('budget.md', join(ws, 'finance', 'latest.md'));
    mkdirSync(join(ws, 'finance', 'hr'));
    const s = await show(ws, state, ['finance/pay.csv', 'finance/hr']);
    const there = host(s, 'finance');
    expect(readdirSync(there).sort()).toEqual(['2024', 'budget.md', 'latest.md', 'notes.md']);
    expect(lstatSync(join(there, 'latest.md')).isSymbolicLink()).toBe(true);
    // In the stand-in nothing of it: no cover needed.
    expect(s.covered).toEqual([]);
  });

  it('at the top makes the top a stand-in, the pointer left out of it; the pointer alone does not', async () => {
    const { ws, state } = workspace();
    const alone = await show(ws, state, ['.git']);
    expect(alone.standIns).toEqual([]);
    expect(alone.covered).toEqual(['.git']);
    const s = await show(ws, `${state}2`, ['.git', 'readme.md']);
    expect(s.standIns.map((x) => x.rel)).toEqual(['']);
    expect(readdirSync(host(s, '')).sort()).toEqual(['finance', 'private']);
    expect(s.folders.sort()).toEqual(['finance', 'private']);
    expect(s.covered).toEqual([]);
  });

  it('in a folder of a stand-in has a stand-in of its own, mounted on the first', async () => {
    const { ws, state } = workspace();
    writeFileSync(join(ws, 'finance', '2024', 'bonus.csv'), 'secret');
    const s = await show(ws, state, ['finance/pay.csv', 'finance/2024/bonus.csv']);
    expect(s.standIns.map((x) => x.rel).sort()).toEqual(['finance', 'finance/2024']);
    expect(readdirSync(host(s, 'finance/2024'))).toEqual(['q1.csv']);
    // Shown by its stand-in, not mounted from the workspace.
    expect(s.folders).toEqual([]);
  });

  it('is made again before each run: a file saved, added or taken away is seen; the hidden one replaced is not', async () => {
    const { ws, state } = workspace();
    const s = await show(ws, state, ['finance/pay.csv']);
    const there = host(s, 'finance');
    // Saved as the app saves: a new file renamed over the old.
    writeFileSync(join(ws, 'finance', 'budget.tmp'), 'budget 2');
    renameSync(join(ws, 'finance', 'budget.tmp'), join(ws, 'finance', 'budget.md'));
    writeFileSync(join(ws, 'finance', 'plan.md'), 'plan');
    unlinkSync(join(ws, 'finance', 'notes.md'));
    writeFileSync(join(ws, 'finance', 'pay.tmp'), 'secret 2');
    renameSync(join(ws, 'finance', 'pay.tmp'), join(ws, 'finance', 'pay.csv'));
    expect(readFileSync(join(there, 'budget.md'), 'utf8')).toBe('budget');
    expect(await s.refresh()).toBe(true);
    expect(readdirSync(there).sort()).toEqual(['2024', 'budget.md', 'plan.md']);
    expect(readFileSync(join(there, 'budget.md'), 'utf8')).toBe('budget 2');
  });

  it('says a new container is needed when a folder beside the hidden file is added or taken away', async () => {
    const { ws, state } = workspace();
    const s = await show(ws, state, ['finance/pay.csv']);
    expect(await s.refresh()).toBe(true);
    mkdirSync(join(ws, 'finance', '2025'));
    expect(await s.refresh()).toBe(false);
  });

  it('is taken away with its container, and what a process that has ended left is taken away by the next', async () => {
    const { ws, state } = workspace();
    const s = await show(ws, state, ['finance/pay.csv']);
    const there = host(s, 'finance');
    await s.remove();
    expect(existsSync(there)).toBe(false);
    // A process long gone (no such id) left its stand-ins.
    mkdirSync(join(state, 'shown-999999999-abc', '0'), { recursive: true });
    await show(ws, state, ['finance/pay.csv']);
    expect(readdirSync(state).filter((n) => n.startsWith('shown-999999999-'))).toEqual([]);
  });
});

describe('podman run arguments with stand-ins', () => {
  it('mount each stand-in read-only over its folder, the folders in it from the workspace, deepest last', async () => {
    const { ws, state } = workspace();
    const s = await show(ws, state, ['.git', 'finance/pay.csv', 'private']);
    const args = runArgs({
      name: 'n', tag: 't', policy: { ...DEFAULT_POLICY, workspace: 'read-write', hide: ['.git', 'finance/pay.csv', 'private'] },
      workspace: ws, scratch: join(ws, 's'), files: join(ws, 'f'), argv: ['sh'], cwd: '/work', shown: s,
    });
    const mounts = args.filter((a) => a.startsWith('--volume=') || a.startsWith('--mount='));
    expect(mounts.slice(0, 5)).toEqual([
      `--volume=${ws}:/work:rw`,
      `--mount=type=bind,source=${host(s, 'finance')},destination=/work/finance,readonly`,
      '--mount=type=bind,source=/dev/null,destination=/work/.git,readonly',
      '--mount=type=tmpfs,destination=/work/private,tmpfs-size=4k,tmpfs-mode=0,notmpcopyup',
      // The workspace's access: written where the policy lets code write.
      `--mount=type=bind,source=${join(ws, 'finance/2024')},destination=/work/finance/2024`,
    ]);
    // Nothing covers the hidden file by its name: it is not there.
    expect(args.some((a) => a.includes('pay.csv'))).toBe(false);
  });

  it('mount the top stand-in in the workspace’s place', async () => {
    const { ws, state } = workspace();
    const s = await show(ws, state, ['.git', 'readme.md']);
    const args = runArgs({
      name: 'n', tag: 't', policy: { ...DEFAULT_POLICY, hide: ['.git', 'readme.md'] },
      workspace: ws, scratch: join(ws, 's'), files: join(ws, 'f'), argv: ['sh'], cwd: '/work', shown: s,
    });
    expect(args).toContain(`--mount=type=bind,source=${host(s, '')},destination=/work,readonly`);
    expect(args).toContain(`--mount=type=bind,source=${join(ws, 'finance')},destination=/work/finance,readonly`);
    expect(args.some((a) => a.startsWith(`--volume=${ws}:`))).toBe(false);
  });
});
