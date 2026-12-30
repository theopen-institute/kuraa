// The file tree's own (0087, 0150): its rows for the keyboard, and rows chosen together. The order it shows them in
// is the workspace's (the kernel's order.test.ts).
import { describe, expect, it } from 'vitest';
import type { NavigationFile as TreeFile } from '@kuraa-writer/page-kit';
import { buildTree } from '@kuraa-writer/feature-kit/workspace';
import { afterLastRow, afterSections, choose, lineOf, openFolders, placeKept, rowsOf, sectionsAbove, treeKey, visibleItems, type TreeItem } from '../src/tree.js';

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

  it('lists rows as the sidebar shows them: folders first, files by title, nothing in a closed folder', () => {
    expect(items().map((x) => x.path)).toEqual(['notes', 'notes/deep', 'notes/deep/y.md', 'notes/x.md', 'a.md', 'b.md', 'data.bin']);
    expect(items(['notes']).map((x) => x.path)).toEqual(['notes', 'a.md', 'b.md', 'data.bin']);
    expect(items().find((x) => x.path === 'notes/deep/y.md')!.level).toBe(3);
  });

  it('leaves the arrows, Home, End, → and ← to reka-ui’s tree (0512): no key of its own', () => {
    const all = items();
    for (const key of ['ArrowDown', 'ArrowUp', 'Home', 'End', 'ArrowRight', 'ArrowLeft']) expect(treeKey(all, 'notes', key)).toBeNull();
  });

  it('gives reka-ui’s tree each folder’s rows in its order, keyed as rows are chosen, by the names type-ahead finds', () => {
    const rows = rowsOf(buildTree(files));
    expect(rows.map((r) => r.key)).toEqual(['notes/', 'a.md', 'b.md', 'data.bin']);
    expect(rows.map((r) => r.textValue)).toEqual(['notes', 'Alpha', 'Beta', 'data.bin']);
    expect(rows[0]!.children!.map((r) => r.key)).toEqual(['notes/deep/', 'notes/x.md']);
    expect(rows[1]!.children).toBeUndefined();
    // A whole folder (0149) has nothing to open.
    expect(rowsOf(buildTree(files), (f) => f === 'notes')[0]!.children).toBeUndefined();
    // The folders open, by key: all but those closed, inside closed ones too (they open as they were).
    expect(openFolders(buildTree(files), new Set(['notes']))).toEqual(['notes/deep/']);
    expect(openFolders(buildTree(files), new Set())).toEqual(['notes/', 'notes/deep/']);
  });

  it('draws the line a drop lands by on the row it is beside; after an open folder, below the last row shown in it', () => {
    const all = items();
    expect(lineOf(all, { path: 'a.md', side: 'before' })).toEqual({ path: 'a.md', side: 'before', level: 1 });
    expect(lineOf(all, { path: 'notes', side: 'after' })).toEqual({ path: 'notes/x.md', side: 'after', level: 1 });
    expect(lineOf(all, { path: 'notes/deep', side: 'after' })).toEqual({ path: 'notes/deep/y.md', side: 'after', level: 2 });
    expect(lineOf(items(['notes']), { path: 'notes', side: 'after' })).toEqual({ path: 'notes', side: 'after', level: 1 });
    expect(lineOf(all, { path: 'gone.md', side: 'after' })).toBeNull();
    expect(lineOf(all, null)).toBeNull();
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

  it('opens a folder’s own text with Enter (0147), its folding left to → and ←', () => {
    const rows = visibleItems(buildTree([...files, file('notes/index.md', 'Notes')], undefined, (folder) => (folder === 'notes' ? 'index.md' : null)), new Set());
    expect(treeKey(rows, 'notes', 'Enter')).toEqual({ kind: 'open', path: 'notes/index.md' });
    expect(treeKey(rows, 'notes', 'Delete')).toEqual({ kind: 'delete', path: 'notes' });
  });

  it('never opens a folder that is one thing (0149: a document set): shown with Enter or Space', () => {
    const whole = visibleItems(buildTree(files), new Set(), (f) => f === 'notes');
    expect(whole.map((x) => x.path)).toEqual(['notes', 'a.md', 'b.md', 'data.bin']);
    expect(whole[0]).toMatchObject({ folder: true, expanded: false, whole: true });
    expect(treeKey(whole, 'notes', 'Enter')).toEqual({ kind: 'show', path: 'notes' });
    expect(treeKey(whole, 'notes', ' ')).toEqual({ kind: 'show', path: 'notes' });
    // Inside an open folder, only the whole one is shut.
    expect(visibleItems(buildTree(files), new Set(), (f) => f === 'notes/deep').map((x) => x.path)).toEqual(['notes', 'notes/deep', 'notes/x.md', 'a.md', 'b.md', 'data.bin']);
  });

  it('does nothing on a row gone', () => {
    expect(treeKey(items(), 'gone.md', 'Enter')).toBeNull();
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
});

describe('sections (0685)', () => {
  const sections = new Set(['Sociology', 'Sociology/Papers']);
  const section = (f: string) => sections.has(f);
  it('counts the sections a row is in, not the row itself', () => {
    expect(sectionsAbove('Sociology', section)).toBe(0);
    expect(sectionsAbove('Sociology/', section)).toBe(0);
    expect(sectionsAbove('Sociology/9699', section)).toBe(1);
    expect(sectionsAbove('Sociology/Papers/p1.md', section)).toBe(2);
    expect(sectionsAbove('Geography/9696/a.md', section)).toBe(0);
  });
  it('gives room to the row after a section ends, not to a heading, nor to what is still in it', () => {
    const items: TreeItem[] = [
      { path: 'Drama', folder: true, level: 1, expanded: true },
      { path: 'Sociology', folder: true, level: 1, expanded: true },
      { path: 'Sociology/9699', folder: true, level: 2, expanded: true },
      { path: 'Sociology/9699/a.md', folder: false, level: 3, expanded: false },
      { path: 'Sociology/Papers', folder: true, level: 2, expanded: true },
      { path: 'Sociology/Papers/p1.md', folder: false, level: 3, expanded: false },
      { path: 'Sociology/z.md', folder: false, level: 2, expanded: false },
      { path: 'Maths', folder: true, level: 1, expanded: false },
      { path: 'Other', folder: true, level: 1, expanded: false },
    ];
    expect([...afterSections(items, section)]).toEqual(['Sociology/z.md', 'Maths']);
    // A section folded is its own end.
    const folded = [items[1]!, items[7]!];
    expect([...afterSections(folded, section)]).toEqual(['Maths']);
  });
});

describe('a row dropped on the space below the rows (0780)', () => {
  it('goes after the last row of its own folder, which a row there would not take', () => {
    expect(afterLastRow(['a.md', 'b.md', 'c.md'], '', 'a.md', true)).toBe('c.md');
    expect(afterLastRow(['a.md', 'b.md', 'c.md'], '', 'a.md', false)).toBe('c.md');
  });
  it('is after the one before it, where it is the last already', () => {
    expect(afterLastRow(['a.md', 'b.md'], '', 'b.md', true)).toBe('a.md');
  });
  it('goes last into an arranged folder from elsewhere, not first', () => {
    expect(afterLastRow(['a.md', 'b.md'], 'notes', 'x/y.md', true)).toBe('notes/b.md');
  });
  it('leaves a sorted folder to its sort when it comes from elsewhere, and an empty one to the folder', () => {
    expect(afterLastRow(['a.md', 'b.md'], '', 'notes/y.md', false)).toBeNull();
    expect(afterLastRow(['y.md'], 'notes', 'notes/y.md', true)).toBeNull();
  });
});

describe('a file edited alone (0834): drawn in its row, or the tree built again', () => {
  const doc = (path: string, title: string | null): TreeFile => ({ path, type: 'pandoc-markdown', title });
  const root = buildTree([doc('a.md', 'Apple'), doc('c.md', 'Cherry'), doc('e.md', 'Elder'), doc('untitled-20261215t1200z-ab12c.md', null), doc('notes/n.md', 'Notes'), doc('notes/x.md', 'X')], () => null, (folder, names) => (folder === 'notes' && names.includes('n.md') ? 'n.md' : null));
  it('keeps its place while its title stays between those beside it, or did not change', () => {
    expect(placeKept(root, doc('c.md', 'Cherry'), doc('c.md', 'Cherry tree'))).toBe(true);
    expect(placeKept(root, doc('c.md', 'Cherry'), doc('c.md', 'Banana'))).toBe(true);
    expect(placeKept(root, doc('c.md', 'Cherry'), { ...doc('c.md', 'Cherry'), icon: '🍒', conflicts: 1 })).toBe(true);
  });
  it('not where it goes past one beside it, or comes to have a title or no longer has one (0270)', () => {
    expect(placeKept(root, doc('c.md', 'Cherry'), doc('c.md', 'Fig'))).toBe(false);
    expect(placeKept(root, doc('c.md', 'Cherry'), doc('c.md', 'Aardvark'))).toBe(false);
    expect(placeKept(root, doc('c.md', 'Cherry'), doc('c.md', ''))).toBe(false);
    expect(placeKept(root, doc('untitled-20261215t1200z-ab12c.md', null), doc('untitled-20261215t1200z-ab12c.md', 'D'))).toBe(false);
  });
  it('those beside it as last told, not as the tree was built', () => {
    const told = new Map([['e.md', doc('e.md', 'Date')]]);
    const now = (f: TreeFile) => told.get(f.path) ?? f;
    expect(placeKept(root, doc('c.md', 'Cherry'), doc('c.md', 'Dog'), now)).toBe(false);
    expect(placeKept(root, doc('c.md', 'Cherry'), doc('c.md', 'Cranberry'), now)).toBe(true);
  });
  it('a folder’s own text (0147) drawn as its folder, which keeps its place; a file the tree has not, not', () => {
    expect(placeKept(root, doc('notes/n.md', 'Notes'), doc('notes/n.md', 'Zebra'))).toBe(true);
    expect(placeKept(root, doc('gone.md', 'Gone'), doc('gone.md', 'Gone again'))).toBe(false);
  });
});
