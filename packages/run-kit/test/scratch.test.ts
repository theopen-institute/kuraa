// A scratch folder is a process's to write: whatever it left there, the next
// process starts with an empty one (0136).
import { afterEach, describe, expect, it } from 'vitest';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { emptiedDir, emptyDir } from '../src/index.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) {
    // What a test closed is opened again, so it can be removed.
    try {
      chmodSync(join(d, 'scratch'), 0o700);
      chmodSync(join(d, 'scratch', 'a'), 0o700);
    } catch { /* not there */ }
    rmSync(d, { recursive: true, force: true });
  }
});

function scratch(): string {
  const base = mkdtempSync(join(tmpdir(), 'kuraa-scratch-'));
  dirs.push(base);
  return join(base, 'scratch');
}

/** Folders a process cannot close to its owner: Windows, and whoever may read everything. */
const CANNOT_CLOSE = process.platform === 'win32' || process.getuid?.() === 0;

describe('a scratch folder', () => {
  it('is made if it is not there, and emptied if it is, staying the same folder', async () => {
    const dir = scratch();
    expect(await emptiedDir(dir)).toBe(dir);
    mkdirSync(join(dir, 'plots'));
    writeFileSync(join(dir, 'plots', 'a.png'), 'x');
    writeFileSync(join(dir, 'notes'), 'x');
    expect(await emptiedDir(dir)).toBe(dir);
    expect(readdirSync(dir)).toEqual([]);
  });

  it.skipIf(CANNOT_CLOSE)('is emptied of folders a process closed to everyone, itself among them', async () => {
    const dir = scratch();
    mkdirSync(join(dir, 'a', 'b'), { recursive: true });
    writeFileSync(join(dir, 'a', 'b', 'file'), 'x');
    chmodSync(join(dir, 'a'), 0o000);
    expect(await emptiedDir(dir)).toBe(dir);
    expect(readdirSync(dir)).toEqual([]);
    mkdirSync(join(dir, 'a'));
    chmodSync(dir, 0o000);
    await emptyDir(dir);
    expect(readdirSync(dir)).toEqual([]);
  });

  it('that cannot be emptied is left for a fresh one beside it, and fresh ones of before are removed', async () => {
    const dir = scratch();
    mkdirSync(dir);
    writeFileSync(join(dir, 'stuck'), 'x');
    const cannot = async () => {
      throw Object.assign(new Error('EPERM: operation not permitted'), { code: 'EPERM' });
    };
    const first = await emptiedDir(dir, cannot);
    expect(dirname(first)).toBe(dirname(dir));
    expect(basename(first)).toMatch(/^scratch\.[0-9a-f]{8}$/);
    expect(readdirSync(first)).toEqual([]);
    writeFileSync(join(first, 'plot.png'), 'x');
    const second = await emptiedDir(dir, cannot);
    expect(second).not.toBe(first);
    expect(existsSync(first)).toBe(false);
    // Once it can be emptied again, it is the folder again.
    expect(await emptiedDir(dir)).toBe(dir);
    expect(readdirSync(dirname(dir))).toEqual(['scratch']);
  });
});
