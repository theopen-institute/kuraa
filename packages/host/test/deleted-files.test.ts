// A delete held so it can be undone (0397), where its files cannot be moved aside (another disk: EXDEV): copied there,
// then removed, never removed unkept (0832); where they cannot be copied either, the delete stops and nothing goes; and
// a delete given back puts away, never removes, what it could not put back.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const moves = vi.hoisted(() => ({ fail: false }));
vi.mock('../src/base/files.js', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/base/files.js')>();
  return {
    ...real,
    renameOver: async (from: string, to: string) => {
      if (moves.fail) throw Object.assign(new Error('cross-device link not permitted'), { code: 'EXDEV' });
      return real.renameOver(from, to);
    },
  };
});

const { DeletedFiles } = await import('../src/deleted-files.js');

const dirs: string[] = [];
afterEach(() => {
  moves.fail = false;
  for (const d of dirs.splice(0)) {
    try {
      chmodSync(d, 0o755);
    } catch { /* gone */ }
    rmSync(d, { recursive: true, force: true });
  }
});

function setUp() {
  const top = mkdtempSync(join(tmpdir(), 'kuraa-deleted-'));
  dirs.push(top);
  const tree = join(top, 'tree');
  mkdirSync(join(tree, 'notes'), { recursive: true });
  writeFileSync(join(tree, 'notes', 'a.md'), '# A\n');
  // One git ignores: held nowhere else.
  writeFileSync(join(tree, 'notes', 'private.txt'), 'Mine alone.\n');
  const away: string[] = [];
  const deleted = new DeletedFiles(() => join(top, 'held'), (p) => join(tree, p), () => undefined, async (folder) => {
    const to = join(top, 'trash', String(away.length));
    mkdirSync(join(top, 'trash'), { recursive: true });
    const { renameSync } = await import('node:fs');
    renameSync(folder, to);
    away.push(to);
  });
  return { top, tree, deleted, away };
}

describe('a delete held where its files cannot be moved aside (0832)', () => {
  it('copies them aside and removes them, still to be undone', async () => {
    const { tree, deleted } = setUp();
    moves.fail = true;
    const holding = await deleted.begin('notes', null);
    await holding.take('notes');
    const id = await holding.keep();
    expect(existsSync(join(tree, 'notes'))).toBe(false);
    expect(id).not.toBeNull();
    moves.fail = false;
    expect(await deleted.putBack(id!)).toEqual(['notes']);
    expect(readFileSync(join(tree, 'notes', 'private.txt'), 'utf8')).toBe('Mine alone.\n');
  });

  it('removes nothing where they cannot be copied either: the delete stops', async () => {
    const { top, tree, deleted } = setUp();
    moves.fail = true;
    const holding = await deleted.begin('notes', null);
    // The hold's folder written to by no one: no copy can be made there.
    const held = readdirSync(join(top, 'held'))[0]!;
    chmodSync(join(top, 'held', held, 'files'), 0o500);
    dirs.push(join(top, 'held', held, 'files'));
    await expect(holding.take('notes')).rejects.toThrow(/could not be kept aside/);
    await holding.giveBack();
    expect(readFileSync(join(tree, 'notes', 'private.txt'), 'utf8')).toBe('Mine alone.\n');
    expect(readFileSync(join(tree, 'notes', 'a.md'), 'utf8')).toBe('# A\n');
  });

  it('given back, puts what it could not put back away, never removes it', async () => {
    const { tree, deleted, away } = setUp();
    const holding = await deleted.begin('notes', null);
    await holding.take('notes');
    // Something made at its place meanwhile, with a file of the same name: the held one cannot go back over it.
    mkdirSync(join(tree, 'notes'));
    writeFileSync(join(tree, 'notes', 'private.txt'), 'Another.\n');
    await holding.giveBack();
    // What was not there went back into it; the one in the way was put away.
    expect(readFileSync(join(tree, 'notes', 'a.md'), 'utf8')).toBe('# A\n');
    expect(readFileSync(join(tree, 'notes', 'private.txt'), 'utf8')).toBe('Another.\n');
    expect(away).toHaveLength(1);
    expect(readFileSync(join(away[0]!, 'notes', 'private.txt'), 'utf8')).toBe('Mine alone.\n');
  });
});
