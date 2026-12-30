// The workspace's order (0093, 0270, 0273, 0306; the core's since 0426 H2, given to components by feature-kit's
// /workspace): folders and files in the order people read them, a folder's own text, drafts, and names placed.
import { describe, expect, it } from 'vitest';
import { createdAt, createdStamp, spokenDate } from '../src/filenames.js';
import { buildTree, chooseRows, chosenIn, nudgeName, placeName, shownName, type OrderedFile } from '../src/order.js';

describe('documents without a title (0270)', () => {
  const doc = (path: string, title: string | null = null): OrderedFile => ({ path, title });
  const names = (files: OrderedFile[]) => buildTree(files).children.map((c) => c.file?.path);

  it('come first, the newest made first, those whose name says nothing of when after them', () => {
    const files = [doc('alpha.md', 'Alpha'), doc('untitled-ab12c.md'), doc('untitled-20261203t0900z-aaaaa.md'), { path: 'aaa.bin' }, doc('untitled-20261203t1623z-bbbbb.md'), doc('zeta.md', 'Zeta')];
    expect(names(files)).toEqual(['untitled-20261203t1623z-bbbbb.md', 'untitled-20261203t0900z-aaaaa.md', 'untitled-ab12c.md', 'aaa.bin', 'alpha.md', 'zeta.md']);
  });

  it('come before the folders too, and before what a folder’s order names, unless it names them (0273)', () => {
    const files = [doc('alpha.md', 'Alpha'), doc('notes/n.md', 'N'), doc('untitled-20261203t0900z-aaaaa.md'), doc('untitled-20261203t1623z-bbbbb.md')];
    const shown = (order: string[] | null) => buildTree(files, () => order).children.map((c) => c.name);
    expect(shown(null)).toEqual(['untitled-20261203t1623z-bbbbb.md', 'untitled-20261203t0900z-aaaaa.md', 'notes', 'alpha.md']);
    expect(shown(['alpha.md', 'notes'])).toEqual(['untitled-20261203t1623z-bbbbb.md', 'untitled-20261203t0900z-aaaaa.md', 'alpha.md', 'notes']);
    // What the order does not name before what it names (0306).
    expect(shown(['alpha.md', 'untitled-20261203t0900z-aaaaa.md'])).toEqual(['untitled-20261203t1623z-bbbbb.md', 'notes', 'alpha.md', 'untitled-20261203t0900z-aaaaa.md']);
  });

  it('are shown by when they were made, where their name says so; else by their filename', () => {
    const at = new Date(Date.UTC(2026, 11, 3, 16, 23));
    expect(shownName(doc('notes/untitled-20261203t1623z-bbbbb.md'))).toBe(spokenDate(at));
    expect(shownName(doc('untitled-ab12c.md'))).toBe('untitled-ab12c.md');
    expect(shownName(doc('untitled-20261203t1623z-bbbbb.md', 'Harbour'))).toBe('Harbour');
    expect(shownName({ path: 'untitled-20261203t1623z-bbbbb.png' })).toBe('untitled-20261203t1623z-bbbbb.png');
  });
});

describe('a workspace that lists its newest first (1108)', () => {
  it('has the last changed first in each folder, documents without a title still before them; folders by name', () => {
    const files: OrderedFile[] = [
      { path: 'b.md', title: 'B', modified: 3 }, { path: 'a.md', title: 'A', modified: 1 }, { path: 'c.md', title: 'C', modified: 2 },
      { path: 'zoo/x.md', title: 'X', modified: 9 }, { path: 'art/y.md', title: 'Y', modified: 1 }, { path: 'art/z.md', title: 'Z', modified: 2 }, { path: 'untitled-20261203t0900z-aaaaa.md', title: null, modified: 0 },
    ];
    const tree = buildTree(files);
    expect(tree.children.map((c) => c.name)).toEqual(['untitled-20261203t0900z-aaaaa.md', 'art', 'zoo', 'b.md', 'c.md', 'a.md']);
    expect(tree.folders.get('art')!.children.map((c) => c.name)).toEqual(['z.md', 'y.md']);
  });
});

describe('when a new document was made, in its name (0270)', () => {
  it('is stamped in UTC to the minute and read back', () => {
    const at = new Date(Date.UTC(2026, 5, 23, 16, 23, 45));
    expect(createdStamp(at)).toBe('20260623t1623z');
    expect(createdAt(`notes/untitled-${createdStamp(at)}-ab12c.md`)?.toISOString()).toBe('2026-06-23T16:23:00.000Z');
    expect(createdAt(`untitled-${createdStamp(at)}-ab12c-2.md`)?.toISOString()).toBe('2026-06-23T16:23:00.000Z');
    expect(createdAt('untitled-ab12c.md')).toBeNull();
    expect(createdAt('untitled-20261340t1623z-ab12c.md')).toBeNull();
    expect(createdAt('harbour-20260623t1623z-ab12c.md')).toBeNull();
  });

  it('is said by how far it is from now, in local time (0273)', () => {
    const now = new Date(2026, 11, 3, 17, 0); // a Thursday
    expect(spokenDate(new Date(2026, 11, 3, 14, 30), now)).toBe('Today, 2:30pm');
    expect(spokenDate(new Date(2026, 11, 2, 9, 0), now)).toBe('Yesterday, 9am');
    expect(spokenDate(new Date(2026, 11, 1, 11, 0), now)).toBe('Tuesday, 11am');
    expect(spokenDate(new Date(2026, 10, 29, 0, 5), now)).toBe('Sunday, 12:05am');
    expect(spokenDate(new Date(2026, 10, 27, 9, 0), now)).toBe('Last Friday, 9am');
    expect(spokenDate(new Date(2026, 10, 24, 12, 0), now)).toBe('November 24th, 12pm');
    expect(spokenDate(new Date(2025, 5, 23, 16, 23), now)).toBe('June 23rd, 2025, 4:23pm');
    expect(spokenDate(new Date(2026, 11, 4, 9, 30), now)).toBe('Tomorrow, 9:30am');
  });
});

describe('folders (0147)', () => {
  const file = (path: string, title?: string): OrderedFile => ({ path, title: title ?? null });
  const files = [file('b.md', 'Beta'), file('a.md', 'Alpha'), file('notes/x.md', 'X'), file('notes/deep/y.md', 'Y'), { path: 'data.bin' }];

  it('keep a folder’s own text apart from what is in it, where the core names one; the top level has none', () => {
    const texts = (folder: string, names: readonly string[]) => (names.includes('index.md') ? 'index.md' : null);
    const tree = buildTree([...files, file('notes/index.md', 'Notes, the chapter'), file('index.md', 'Top')], () => null, texts);
    const notes = tree.folders.get('notes')!;
    expect(notes.text?.path).toBe('notes/index.md');
    expect(notes.children.map((c) => c.name)).toEqual(['deep', 'x.md']);
    expect(tree.text).toBeUndefined();
    expect(tree.children.map((c) => c.name)).toContain('index.md');
    // Without the core naming one, it is a file like any other.
    expect(buildTree([...files, file('notes/index.md', 'N')]).folders.get('notes')!.children.map((c) => c.name)).toContain('index.md');
  });

  it('give back the files as they were given, whatever else they carry', () => {
    const given = [{ path: 'notes/x.md', title: 'X', type: 'pandoc-markdown' }];
    expect(buildTree(given).folders.get('notes')!.files[0]).toBe(given[0]);
  });
});

describe('a folder’s names arranged (0093)', () => {
  it('puts a name before another, or at the end, and nudges one up or down', () => {
    expect(placeName(['a', 'b', 'c'], 'c', 'a')).toEqual(['c', 'a', 'b']);
    expect(placeName(['a', 'b', 'c'], 'a', null)).toEqual(['b', 'c', 'a']);
    expect(placeName(['a', 'b'], 'new', 'b')).toEqual(['a', 'new', 'b']);
    expect(nudgeName(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c']);
    expect(nudgeName(['a', 'b', 'c'], 'c', 1)).toBeNull();
  });

  it('puts several before another, in the order they had, whatever order they are named in (1117)', () => {
    expect(placeName(['a', 'b', 'c', 'd', 'e'], ['d', 'b'], 'a')).toEqual(['b', 'd', 'a', 'c', 'e']);
    expect(placeName(['a', 'b', 'c', 'd', 'e'], ['a', 'c'], null)).toEqual(['b', 'd', 'e', 'a', 'c']);
    expect(placeName(['a', 'b'], ['b', 'new'], 'a')).toEqual(['b', 'new', 'a']);
  });

  it('nudges several a place each, those at the end staying, until none can go further (1117)', () => {
    expect(nudgeName(['a', 'b', 'c', 'd'], ['b', 'c'], -1)).toEqual(['b', 'c', 'a', 'd']);
    expect(nudgeName(['a', 'b', 'c', 'd'], ['b', 'c'], 1)).toEqual(['a', 'd', 'b', 'c']);
    expect(nudgeName(['a', 'b', 'c', 'd'], ['a', 'd'], -1)).toEqual(['a', 'b', 'd', 'c']);
    expect(nudgeName(['a', 'b', 'c', 'd'], ['a', 'b'], -1)).toBeNull();
    expect(nudgeName(['a', 'b'], ['gone'], 1)).toBeNull();
  });
});

describe('rows chosen together (0150)', () => {
  const order = ['notes/', 'notes/x.md', 'a.md', 'b.md', 'c.md'];
  it('chooses none with a plain click, which starts a range there', () => {
    expect(chooseRows(order, ['a.md', 'b.md'], null, 'c.md', 'plain')).toEqual({ chosen: [], anchor: 'c.md' });
  });
  it('adds a row or takes it away with ⌘, from the row open where none is chosen yet, in the tree’s order', () => {
    expect(chooseRows(order, [], null, 'c.md', 'toggle', 'a.md')).toEqual({ chosen: ['a.md', 'c.md'], anchor: 'c.md' });
    expect(chooseRows(order, ['a.md', 'c.md'], 'c.md', 'notes/', 'toggle')).toEqual({ chosen: ['notes/', 'a.md', 'c.md'], anchor: 'notes/' });
    expect(chooseRows(order, ['a.md', 'c.md'], 'c.md', 'a.md', 'toggle')).toEqual({ chosen: ['c.md'], anchor: 'a.md' });
    expect(chooseRows(order, [], null, 'b.md', 'toggle')).toEqual({ chosen: ['b.md'], anchor: 'b.md' });
  });
  it('chooses a range with Shift, from where it began to the row, either way, keeping where it began', () => {
    expect(chooseRows(order, [], 'notes/x.md', 'b.md', 'range')).toEqual({ chosen: ['notes/x.md', 'a.md', 'b.md'], anchor: 'notes/x.md' });
    expect(chooseRows(order, ['a.md', 'b.md'], 'b.md', 'notes/', 'range')).toEqual({ chosen: ['notes/', 'notes/x.md', 'a.md', 'b.md'], anchor: 'b.md' });
    // From the row open, where nothing began one.
    expect(chooseRows(order, [], null, 'c.md', 'range', 'a.md')).toEqual({ chosen: ['a.md', 'b.md', 'c.md'], anchor: 'a.md' });
  });
  it('are found in the order shown, wherever they are, a folder whole and nothing in it twice (1117)', () => {
    const files: OrderedFile[] = ['a.md', 'notes/index.md', 'notes/x.md', 'notes/deep/y.md', 'other/z.md'].map((path) => ({ path, title: path }));
    const tree = buildTree(files, () => null, (_f, names) => (names.includes('index.md') ? 'index.md' : null));
    const found = (...keys: string[]) => chosenIn(tree, keys).map((c) => c.file?.path ?? `${c.folder!.path}/`);
    expect(found('a.md', 'other/z.md', 'notes/x.md')).toEqual(['notes/x.md', 'other/z.md', 'a.md']);
    expect(found('a.md', 'notes/', 'notes/x.md', 'notes/deep/y.md')).toEqual(['notes/', 'a.md']);
    // A folder's own text, chosen as the document it is (a search's results opened together, 1116).
    expect(found('notes/index.md', 'a.md')).toEqual(['notes/index.md', 'a.md']);
    expect(found('gone.md')).toEqual([]);
  });
});
