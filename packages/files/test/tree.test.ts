// The file tree's own (0087, 0150): its rows for the keyboard, and rows chosen together. The order it shows them in
// is the workspace's (the kernel's order.test.ts).
import { describe, expect, it } from 'vitest';
import type { NavigationFile as TreeFile } from '@kuraa-writer/feature-kit/client';
import { buildTree } from '@kuraa-writer/feature-kit/workspace';
import { choose, treeKey, visibleItems, type TreeItem } from '../src/tree.js';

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
});
