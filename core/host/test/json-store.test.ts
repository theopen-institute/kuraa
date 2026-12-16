// A JSON file changed in turn (JsonStore, 0338): changes asked at once each take the value the last one left, so none is
// lost; a private one is its owner's alone; a change with nothing to write writes nothing.
import { describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { JsonStore } from '../src/json-store.js';

const listOf = (text: string | null): string[] => {
  try {
    const v = text ? (JSON.parse(text) as unknown) : [];
    return Array.isArray(v) ? (v as string[]) : [];
  } catch {
    return [];
  }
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
});
