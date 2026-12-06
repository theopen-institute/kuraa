import { describe, expect, it } from 'vitest';
import type { NavigationFile as TreeFile } from '@kuraa-writer/feature-kit/client';
import { createdAt, createdStamp, spokenDate } from '@kuraa-writer/kernel';
import { buildTree, choose, nudgeName, placeName, shownName, treeKey, visibleItems, type TreeItem } from '../src/tree.js';

describe('documents without a title (0270)', () => {
  const doc = (path: string, title: string | null = null): TreeFile => ({ path, type: 'pandoc-markdown', title });
  const names = (files: TreeFile[]) => buildTree(files).children.map((c) => c.file?.path);

  it('come first, the newest made first, those whose name says nothing of when after them', () => {
    const files = [doc('alpha.md', 'Alpha'), doc('untitled-ab12c.md'), doc('untitled-20261203t0900z-aaaaa.md'), { path: 'aaa.bin', type: null }, doc('untitled-20261203t1623z-bbbbb.md'), doc('zeta.md', 'Zeta')];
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

describe('rows chosen together (0150)', () => {
  const order = ['notes/', 'notes/x.md', 'a.md', 'b.md', 'c.md'];
  it('chooses none with a plain click, which starts a range there', () => {
    expect(choose(order, ['a.md', 'b.md'], null, 'c.md', 'plain')).toEqual({ chosen: [], anchor: 'c.md' });
  });
  it('adds a row or takes it away with ⌘, from the row open where none is chosen yet, in the tree’s order', () => {
    expect(choose(order, [], null, 'c.md', 'toggle', 'a.md')).toEqual({ chosen: ['a.md', 'c.md'], anchor: 'c.md' });
    expect(choose(order, ['a.md', 'c.md'], 'c.md', 'notes/', 'toggle')).toEqual({ chosen: ['notes/', 'a.md', 'c.md'], anchor: 'notes/' });
    expect(choose(order, ['a.md', 'c.md'], 'c.md', 'a.md', 'toggle')).toEqual({ chosen: ['c.md'], anchor: 'a.md' });
    expect(choose(order, [], null, 'b.md', 'toggle')).toEqual({ chosen: ['b.md'], anchor: 'b.md' });
  });
  it('chooses a range with Shift, from where it began to the row, either way, keeping where it began', () => {
    expect(choose(order, [], 'notes/x.md', 'b.md', 'range')).toEqual({ chosen: ['notes/x.md', 'a.md', 'b.md'], anchor: 'notes/x.md' });
    expect(choose(order, ['a.md', 'b.md'], 'b.md', 'notes/', 'range')).toEqual({ chosen: ['notes/', 'notes/x.md', 'a.md', 'b.md'], anchor: 'b.md' });
    // From the row open, where nothing began one.
    expect(choose(order, [], null, 'c.md', 'range', 'a.md')).toEqual({ chosen: ['a.md', 'b.md', 'c.md'], anchor: 'a.md' });
  });
});

describe('the file tree for the keyboard', () => {
  const file = (path: string, title?: string): TreeFile => ({ path, type: 'pandoc-markdown', title: title ?? null });
  const files = [file('b.md', 'Beta'), file('a.md', 'Alpha'), file('notes/x.md', 'X'), file('notes/deep/y.md', 'Y'), { path: 'data.bin', type: null }];
  const items = (collapsed: string[] = []): TreeItem[] => visibleItems(buildTree(files), new Set(collapsed));

  it('keeps a folder’s own text apart from what is in it, where the core names one (0147); the top level has none', () => {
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

  it('lists rows as the sidebar shows them: folders first, files by title, nothing in a closed folder', () => {
    expect(items().map((x) => x.path)).toEqual(['notes', 'notes/deep', 'notes/deep/y.md', 'notes/x.md', 'a.md', 'b.md', 'data.bin']);
    expect(items(['notes']).map((x) => x.path)).toEqual(['notes', 'a.md', 'b.md', 'data.bin']);
    expect(items().find((x) => x.path === 'notes/deep/y.md')!.level).toBe(3);
  });

  it('moves with the arrows, Home and End, and stops at the ends', () => {
    const all = items();
    expect(treeKey(all, 'a.md', 'ArrowDown')).toEqual({ kind: 'focus', path: 'b.md' });
    expect(treeKey(all, 'a.md', 'ArrowUp')).toEqual({ kind: 'focus', path: 'notes/x.md' });
    expect(treeKey(all, 'b.md', 'Home')).toEqual({ kind: 'focus', path: 'notes' });
    expect(treeKey(all, 'a.md', 'End')).toEqual({ kind: 'focus', path: 'data.bin' });
    expect(treeKey(all, 'data.bin', 'ArrowDown')).toBeNull();
    expect(treeKey(all, 'notes', 'ArrowUp')).toBeNull();
  });

  it('opens and closes folders with → and ←, and goes in and up', () => {
    expect(treeKey(items(['notes']), 'notes', 'ArrowRight')).toEqual({ kind: 'expand', path: 'notes' });
    expect(treeKey(items(), 'notes', 'ArrowRight')).toEqual({ kind: 'focus', path: 'notes/deep' });
    expect(treeKey(items(), 'notes', 'ArrowLeft')).toEqual({ kind: 'collapse', path: 'notes' });
    expect(treeKey(items(), 'notes/deep/y.md', 'ArrowLeft')).toEqual({ kind: 'focus', path: 'notes/deep' });
    expect(treeKey(items(), 'notes/x.md', 'ArrowLeft')).toEqual({ kind: 'focus', path: 'notes' });
    expect(treeKey(items(), 'a.md', 'ArrowLeft')).toBeNull();
    expect(treeKey(items(), 'a.md', 'ArrowRight')).toBeNull();
  });

  it('opens, renames, deletes and shows the menu', () => {
    const all = items();
    expect(treeKey(all, 'a.md', 'Enter')).toEqual({ kind: 'open', path: 'a.md' });
    expect(treeKey(all, 'notes', 'Enter')).toEqual({ kind: 'collapse', path: 'notes' });
    expect(treeKey(all, 'data.bin', 'F2')).toEqual({ kind: 'rename', path: 'data.bin' });
    expect(treeKey(all, 'data.bin', 'Delete')).toEqual({ kind: 'delete', path: 'data.bin' });
    expect(treeKey(all, 'a.md', 'F10', true)).toEqual({ kind: 'menu', path: 'a.md' });
    expect(treeKey(all, 'a.md', 'F10')).toBeNull();
    expect(treeKey(all, 'a.md', 'ContextMenu')).toEqual({ kind: 'menu', path: 'a.md' });
    expect(treeKey(all, 'a.md', 'x')).toBeNull();
  });

  it('never opens a folder that is one thing (0149: a document set): shown with Enter, → does nothing', () => {
    const whole = visibleItems(buildTree(files), new Set(), (f) => f === 'notes');
    expect(whole.map((x) => x.path)).toEqual(['notes', 'a.md', 'b.md', 'data.bin']);
    expect(whole[0]).toMatchObject({ folder: true, expanded: false, whole: true });
    expect(treeKey(whole, 'notes', 'Enter')).toEqual({ kind: 'show', path: 'notes' });
    expect(treeKey(whole, 'notes', ' ')).toEqual({ kind: 'show', path: 'notes' });
    expect(treeKey(whole, 'notes', 'ArrowRight')).toBeNull();
    expect(treeKey(whole, 'notes', 'ArrowLeft')).toBeNull();
    // Inside an open folder, only the whole one is shut.
    expect(visibleItems(buildTree(files), new Set(), (f) => f === 'notes/deep').map((x) => x.path)).toEqual(['notes', 'notes/deep', 'notes/x.md', 'a.md', 'b.md', 'data.bin']);
  });

  it('lands on the first row when the row with focus has gone', () => {
    expect(treeKey(items(), 'gone.md', 'ArrowDown')).toEqual({ kind: 'focus', path: 'notes' });
  });

  it('moves a row up and down its folder with Alt+↑ and Alt+↓', () => {
    expect(treeKey(items(), 'a.md', 'ArrowUp', false, true)).toEqual({ kind: 'up', path: 'a.md' });
    expect(treeKey(items(), 'notes', 'ArrowDown', false, true)).toEqual({ kind: 'down', path: 'notes' });
    expect(treeKey(items(), 'a.md', 'Enter', false, true)).toBeNull();
  });
});

describe('the file tree in an order of its own (0093)', () => {
  const file = (path: string, title?: string): TreeFile => ({ path, type: 'pandoc-markdown', title: title ?? null });
  const files = [file('b.md', 'Beta'), file('a.md', 'Alpha'), file('notes/x.md', 'X'), file('notes/w.md', 'W'), file('c.md', 'Gamma')];

  it('shows what a folder’s order does not name first, by name; then what it names, as it names it, files and folders together (0306)', () => {
    const orders = (f: string) => ({ '': ['c.md', 'notes', 'gone.md'], notes: ['x.md'] } as Record<string, string[]>)[f] ?? null;
    expect(visibleItems(buildTree(files, orders), new Set()).map((x) => x.path)).toEqual(['a.md', 'b.md', 'c.md', 'notes', 'notes/w.md', 'notes/x.md']);
  });

  it('puts a name before another, or at the end, and nudges one up or down', () => {
    expect(placeName(['a', 'b', 'c'], 'c', 'a')).toEqual(['c', 'a', 'b']);
    expect(placeName(['a', 'b', 'c'], 'a', null)).toEqual(['b', 'c', 'a']);
    expect(placeName(['a', 'b'], 'new', 'b')).toEqual(['a', 'new', 'b']);
    expect(nudgeName(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c']);
    expect(nudgeName(['a', 'b', 'c'], 'c', 1)).toBeNull();
  });
});
