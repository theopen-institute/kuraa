// Files' hashes remembered from one start to the next (1158): those as they were are not read again; one changed is,
// its size the same or not.
import { afterEach, expect, it } from 'vitest';
import { existsSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { HashedFiles } from '../src/hashedFiles.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

it('reads again only the files changed since, and remembers none just written', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-hashed-'));
  dirs.push(dir);
  const read: string[][] = [];
  const git = { hashFiles: async (paths: string[]) => (read.push(paths), paths.map((p) => (existsSync(join(dir, p)) ? `hash of ${p}, ${read.length}` : null))) };
  const kept = join(dir, 'state', 'hashed.json');
  const files = () => new HashedFiles(git as never, dir, () => kept);
  for (const f of ['a.md', 'b.md']) writeFileSync(join(dir, f), 'one');

  // Just written: they may change again within the disk's tick, so nothing is remembered of them.
  expect(await files().of(['a.md', 'b.md', 'gone.md'])).toEqual(['hash of a.md, 1', 'hash of b.md, 1', null]);
  await files().of(['a.md', 'b.md']);
  expect(read[1]).toEqual(['a.md', 'b.md']);

  await new Promise((r) => setTimeout(r, 2100));
  await files().of(['a.md', 'b.md']);
  expect(await files().of(['a.md', 'b.md'])).toEqual(['hash of a.md, 3', 'hash of b.md, 3']);
  expect(read[3]).toEqual([]);

  // Changed to as many letters, and its time put back: the time of its change says so.
  writeFileSync(join(dir, 'b.md'), 'two');
  utimesSync(join(dir, 'b.md'), new Date(1000), new Date(1000));
  expect(await files().of(['a.md', 'b.md'])).toEqual(['hash of a.md, 3', 'hash of b.md, 5']);
  expect(read[4]).toEqual(['b.md']);
});
