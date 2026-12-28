// The names a device has seen its people go by (0292): what each was before, where this device saw it change.
import { describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NamesSeen, noteNames } from '../src/peers/namesSeen.js';

describe('names seen (0292)', () => {
  it('keeps a name seen first as it is, and one changed with what it was and when', () => {
    const first = noteNames({}, new Map([['a', 'Peter Graif'], ['b', 'Ada'], ['c', '  ']]), 1);
    expect(first).toEqual({ seen: { a: { name: 'Peter Graif' }, b: { name: 'Ada' } }, changed: true });
    expect(noteNames(first.seen, new Map([['a', 'Peter Graif']]), 2).changed).toBe(false);
    const renamed = noteNames(first.seen, new Map([['a', 'Peter'], ['b', 'Ada']]), 3);
    expect(renamed).toEqual({ seen: { a: { name: 'Peter', from: 'Peter Graif', at: 3 }, b: { name: 'Ada' } }, changed: true });
    // Seen again as it is now: what it was is kept, and since when.
    expect(noteNames(renamed.seen, new Map([['a', 'Peter']]), 4)).toEqual({ seen: renamed.seen, changed: false });
    // Changed again: the name just before.
    expect(noteNames(renamed.seen, new Map([['a', 'P.']]), 5).seen.a).toEqual({ name: 'P.', from: 'Peter', at: 5 });
  });

  it('is kept beside the records, readable by this computer’s user alone, and said only for a change this device saw', async () => {
    const dir = join(mkdtempSync(join(tmpdir(), 'kuraa-names-')), 'kuraa');
    const names = new NamesSeen(dir);
    expect(await names.note(new Map([['a', 'Peter Graif']]), 10)).toEqual(new Map());
    expect(await new NamesSeen(dir).note(new Map([['a', 'Peter']]), 20)).toEqual(new Map([['a', { from: 'Peter Graif', at: 20 }]]));
    expect(JSON.parse(readFileSync(join(dir, 'shared', 'names-seen.json'), 'utf8'))).toEqual({ a: { name: 'Peter', from: 'Peter Graif', at: 20 } });
    if (process.platform !== 'win32') expect(statSync(join(dir, 'shared', 'names-seen.json')).mode & 0o777).toBe(0o600);
  });
});
