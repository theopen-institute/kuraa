// A folder copied while its host goes on writing in it (1070): Duplicate… and a fork made beside failed where a file was
// replaced just as it was copied.
import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { copyInUse, writeAtomic } from '../src/base/files.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const folder = () => {
  const d = mkdtempSync(join(tmpdir(), 'kuraa-in-use-'));
  dirs.push(d);
  const from = join(d, 'notes');
  mkdirSync(join(from, '.git', 'objects', 'ab'), { recursive: true });
  return { d, from };
};
const copy = (from: string, to: string) => copyInUse(from, to, join(from, '.git'));

describe('a folder copied while it is in use', () => {
  it('is copied whole, however often a file in it is replaced', async () => {
    const { d, from } = folder();
    for (let i = 0; i < 20; i++) writeFileSync(join(from, '.git', `f${i}`), 'x'.repeat(5000));
    await writeAtomic(join(from, '.git', 'records.json'), '[]');
    let stop = false;
    const writing = (async () => {
      while (!stop) await writeAtomic(join(from, '.git', 'records.json'), '[1]');
    })();
    try {
      for (let i = 0; i < 40; i++) {
        await copy(from, join(d, `to${i}`));
        expect(readdirSync(join(d, `to${i}`, '.git')).sort()).toEqual([...Array.from({ length: 20 }, (_, k) => `f${k}`), 'objects', 'records.json'].sort());
        expect(['[]', '[1]']).toContain(readFileSync(join(d, `to${i}`, '.git', 'records.json'), 'utf8'));
      }
    } finally {
      stop = true;
      await writing;
    }
  });

  it('leaves out what git is writing in its own folder, and no file of the person’s of such a name', async () => {
    const { d, from } = folder();
    const mine = ['yarn.lock', 'tmp_notes.md', 'a_git2_b', '.hidden.md'];
    for (const f of mine) writeFileSync(join(from, f), f);
    for (const f of ['config', 'config.lock', join('objects', 'ab', 'cd'), join('objects', 'ab', 'tmp_obj_1'), join('objects', 'ab', 'x_git2_1')]) writeFileSync(join(from, '.git', f), f);
    mkdirSync(join(from, '.git', 'objects', 'incoming-M9kZpn'));
    writeFileSync(join(from, '.git', 'objects', 'incoming-M9kZpn', 'pack'), '');
    const to = join(d, 'to');
    await copy(from, to);
    for (const f of mine) expect(readFileSync(join(to, f), 'utf8')).toBe(f);
    expect(existsSync(join(to, '.git', 'config'))).toBe(true);
    expect(existsSync(join(to, '.git', 'config.lock'))).toBe(false);
    expect(readdirSync(join(to, '.git', 'objects', 'ab'))).toEqual(['cd']);
    expect(readdirSync(join(to, '.git', 'objects'))).toEqual(['ab']);
    // Never into a folder that is there.
    await expect(copy(from, to)).rejects.toMatchObject({ code: 'EEXIST' });
    expect(readFileSync(join(to, 'yarn.lock'), 'utf8')).toBe('yarn.lock');
  });

  it('is begun again where a pack is replaced by another meanwhile: every one in the copy is whole', async () => {
    const { d, from } = folder();
    const packs = join(from, '.git', 'objects', 'pack');
    mkdirSync(packs);
    for (let i = 0; i < 60; i++) writeFileSync(join(packs, `old${i}.pack`), 'x'.repeat(3000));
    // All of them made one, as they are copied: the new one written first, the old ones then taken away.
    const copying = copy(from, join(d, 'to'));
    await writeAtomic(join(packs, 'all.pack'), 'whole');
    for (let i = 0; i < 60; i++) rmSync(join(packs, `old${i}.pack`));
    await copying;
    const got = readdirSync(join(d, 'to', '.git', 'objects', 'pack'));
    expect(got.includes('all.pack') || got.length === 60).toBe(true);
  });
});
