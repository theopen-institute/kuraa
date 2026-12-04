// A folder's listing as host-bare puts it in under Bare (src/readdir.ts, 0370 step 3), made here of Node's own opendir:
// what Node's readdir gives, in each of its forms. (Under Bare, bare.test.ts runs the host on it.)
import { afterAll, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, opendirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { opendir, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { listing, listingSync, listingWithCallback } from '../src/readdir.js';

const dir = mkdtempSync(join(tmpdir(), 'kuraa-readdir-'));
// More than one request's worth (1,024), a folder among them, and a name not in ASCII.
for (let i = 0; i < 1500; i++) writeFileSync(join(dir, `note-${i}.md`), '');
mkdirSync(join(dir, 'inner'));
writeFileSync(join(dir, 'inner', 'deep.md'), '');
writeFileSync(join(dir, 'Übersicht.md'), '');

afterAll(() => rmSync(dir, { recursive: true, force: true }));

const list = listing(opendir as never, readdir as never);
const listSync = listingSync(opendirSync as never, readdirSync as never);
const sorted = (a: unknown[]) => a.map(String).sort();
const kinds = (a: unknown[]) => (a as { name: string; isDirectory(): boolean }[]).map((e) => `${e.name}${e.isDirectory() ? '/' : ''}`).sort();

describe('a folder listed as Node lists it (0370)', () => {
  it('gives its names, its entries with their kinds, and bytes where asked', async () => {
    expect(sorted(await list(dir))).toEqual(sorted(await readdir(dir)));
    expect(kinds(await list(dir, { withFileTypes: true }))).toEqual(kinds(await readdir(dir, { withFileTypes: true })));
    const bytes = await list(dir, 'buffer');
    expect(bytes.every((b) => Buffer.isBuffer(b))).toBe(true);
    expect(sorted(bytes.map((b) => (b as Buffer).toString()))).toEqual(sorted(await readdir(dir)));
  });

  it('lists waited for as it lists promised', () => {
    expect(sorted(listSync(dir))).toEqual(sorted(readdirSync(dir)));
    expect(kinds(listSync(dir, { withFileTypes: true }))).toEqual(kinds(readdirSync(dir, { withFileTypes: true })));
  });

  it('leaves a recursive listing to the runtime’s own', async () => {
    expect(sorted(await list(dir, { recursive: true }))).toEqual(sorted(await readdir(dir, { recursive: true })));
    expect(sorted(listSync(dir, { recursive: true }))).toEqual(sorted(readdirSync(dir, { recursive: true })));
  });

  it('says a folder is not there as Node does, promised or told to a callback', async () => {
    await expect(list(join(dir, 'gone'))).rejects.toMatchObject({ code: 'ENOENT' });
    expect(() => listSync(join(dir, 'gone'))).toThrow(expect.objectContaining({ code: 'ENOENT' }));
    const withCallback = listingWithCallback(list);
    const told = await new Promise<[Error | null, unknown[] | undefined]>((done) => withCallback(join(dir, 'gone'), (err, names) => done([err, names])));
    expect(told[0]).toMatchObject({ code: 'ENOENT' });
    const names = await new Promise<unknown[]>((done) => withCallback(dir, { withFileTypes: false }, (_err, n) => done(n!)));
    expect(names).toHaveLength(1502);
  });
});
