// A JSON file changed in turn (JsonStore, 0338): changes asked at once each take the value the last one left, so none is
// lost; a private one is its owner's alone; a change with nothing to write writes nothing; one that is not what it should
// hold is set aside before a change writes there (0809), and the file's writes from elsewhere in the process wait their
// turn too (1000 S6: the one store, the one queue).
import { describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JsonStore } from '../src/json-store.js';
import { writePrivate } from '../src/base/keys.js';

/** A list, or none; what is not one thrown (the store sets it aside). */
const listOf = (text: string | null): string[] => {
  const v = text ? (JSON.parse(text) as unknown) : [];
  if (!Array.isArray(v)) throw new Error('not a list');
  return v as string[];
};

describe('a JSON file changed in turn', () => {
  it('keeps every change asked at once, each after the one before', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-json-store-'));
    const store = new JsonStore(() => join(dir, 'deep', 'list.json'), { read: listOf });
    // Each change waits a moment between reading and writing, as one made of other work (a link signed) would.
    await Promise.all(Array.from({ length: 20 }, (_, i) => store.change(async (now) => {
      await new Promise((r) => setTimeout(r, Math.random() * 5));
      return [...now, `item ${i}`];
    })));
    const after = await store.get();
    expect(after).toHaveLength(20);
    expect(new Set(after).size).toBe(20);
    // Nothing left beside it.
    expect(readdirSync(join(dir, 'deep'))).toEqual(['list.json']);
  });

  it('writes a private file readable by its owner alone, and nothing where a change has nothing to write', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-json-store-'));
    const file = join(dir, 'kept.json');
    const store = new JsonStore(() => file, { read: listOf, private: true });
    expect(await store.change(() => undefined)).toEqual([]);
    expect(existsSync(file)).toBe(false);
    await store.change((now) => [...now, 'a']);
    if (process.platform !== 'win32') expect(statSync(file).mode & 0o777).toBe(0o600);
    // A change that fails writes nothing, and the next is still made.
    await expect(store.change(() => {
      throw new Error('no');
    })).rejects.toThrow('no');
    expect(await store.change((now) => [...now, 'b'])).toEqual(['a', 'b']);
  });

  it('sets aside a file that is not what it should hold before a change writes there, and reads it as none meanwhile', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-json-store-'));
    const file = join(dir, 'list.json');
    writeFileSync(file, '{ not a list');
    const store = new JsonStore(() => file, { read: listOf });
    expect(await store.get()).toEqual([]);
    // Read, nothing set aside: only a write would lose it.
    expect(readdirSync(dir)).toEqual(['list.json']);
    expect(await store.change((now) => [...now, 'a'])).toEqual(['a']);
    const aside = readdirSync(dir).filter((f) => f.startsWith('list.json.unreadable-'));
    expect(aside).toHaveLength(1);
    expect(readFileSync(join(dir, aside[0]!), 'utf8')).toBe('{ not a list');
    expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual(['a']);
  });

  it('takes a whole write of the same file made elsewhere in the process in its turn: neither lost half-way', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-json-store-'));
    const file = join(dir, 'kept.json');
    const store = new JsonStore(() => file, { read: listOf, private: true });
    let wrote = false;
    // A change under way while a whole write of the file is asked: the write waits for the change, and comes after it.
    const changing = store.change(async (now) => {
      await new Promise((r) => setTimeout(r, 20));
      expect(wrote).toBe(false);
      return [...now, 'changed'];
    });
    const writing = writePrivate(file, JSON.stringify(['written'])).then(() => (wrote = true));
    await Promise.all([changing, writing]);
    expect(await store.get()).toEqual(['written']);
  });
});
