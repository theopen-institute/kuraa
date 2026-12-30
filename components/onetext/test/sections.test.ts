// What a folder as one text show (docs/decisions/0148-a-folder-as-one-text.md): its
// documents all through it, in the tree's order; folders with text by their text,
// folders without by a heading; nothing for a folder with no documents.
import { describe, expect, it } from 'vitest';
import type { NavigationFile } from '@kuraa-writer/page-kit';
import { chosenSections, nextDocument, sections } from '../src/sections.js';

const doc = (path: string, title: string): NavigationFile => ({ path, type: 'pandoc-markdown', title });
const files: NavigationFile[] = [
  doc('novel/index.md', 'The novel'),
  doc('novel/b.md', 'Boats'),
  doc('novel/a.md', 'Arrival'),
  doc('novel/part/index.md', 'Part Two'),
  doc('novel/part/c.md', 'Cliffs'),
  doc('novel/notes/d.md', 'Dunes'),
  { path: 'novel/pictures/map.png', type: null },
  { path: 'novel/data.csv', type: 'text' },
  doc('elsewhere.md', 'Elsewhere'),
];
const texts = (_f: string, names: readonly string[]) => (names.includes('index.md') ? 'index.md' : null);
const isDocument = (p: string) => p.endsWith('.md');
const shown = (folder: string, orders: Record<string, string[]> = {}) =>
  sections(files, folder, (f) => orders[f] ?? null, texts, isDocument).map((s) => (s.kind === 'folder' ? `[${s.name}]` : s.title));

describe('a folder as one text', () => {
  it('are its documents all through it, in the tree’s order: its own text first, folders with text by it, without by a heading', () => {
    expect(shown('novel')).toEqual(['The novel', '[notes]', 'Dunes', 'Part Two', 'Cliffs', 'Arrival', 'Boats']);
    // What the folder's order does not name comes first (0306: what is new in an arranged folder goes at the top).
    expect(shown('novel', { novel: ['b.md', 'part', 'a.md'] })).toEqual(['The novel', '[notes]', 'Dunes', 'Boats', 'Part Two', 'Cliffs', 'Arrival']);
    // A folder with nothing to write in is not shown at all.
    expect(shown('novel')).not.toContain('[pictures]');
    expect(shown('novel/part')).toEqual(['Part Two', 'Cliffs']);
    expect(shown('nowhere')).toEqual([]);
  });

  it('are, for what is chosen in the tree (0150), each document chosen and each folder chosen with all in it, in the tree’s order', () => {
    const chosen = (paths: string[]) => chosenSections(files, paths, () => null, texts, isDocument).map((s) => (s.kind === 'folder' ? `[${s.name}]` : s.title));
    expect(chosen(['novel/b.md', 'elsewhere.md', 'novel/a.md'])).toEqual(['Arrival', 'Boats', 'Elsewhere']);
    expect(chosen(['novel/notes/', 'novel/part/', 'novel/b.md'])).toEqual(['[notes]', 'Dunes', 'Part Two', 'Cliffs', 'Boats']);
    // A folder's own text, chosen as the document it is (a search's results opened together, 1116).
    expect(chosen(['novel/part/index.md', 'elsewhere.md'])).toEqual(['Part Two', 'Elsewhere']);
    // A file that is no document to write in is passed over; a folder with nothing to write in, too.
    expect(chosen(['novel/data.csv', 'novel/pictures/', 'novel/a.md'])).toEqual(['Arrival']);
  });

  it('go from one document to the next and back, over folders’ headings, stopping at either end', () => {
    const list = sections(files, 'novel', () => null, texts, isDocument);
    expect(nextDocument(list, 'novel/index.md', 1)).toBe('novel/notes/d.md');
    expect(nextDocument(list, 'novel/notes/d.md', -1)).toBe('novel/index.md');
    expect(nextDocument(list, 'novel/b.md', 1)).toBeNull();
    expect(nextDocument(list, 'novel/index.md', -1)).toBeNull();
    expect(nextDocument(list, 'gone.md', 1)).toBeNull();
  });
});
