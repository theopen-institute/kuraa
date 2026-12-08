import { describe, expect, it } from 'vitest';
import type { HubWorkspace } from '../src/api.js';
import { workspaceKeySpec } from '../src/keys.js';
import { cleanOrder, moveTo, numberAt, ordered } from '../src/workspaceKeys.js';

const ws = (id: string, workspace?: string): HubWorkspace => ({ id, name: id, peers: !!workspace, ...(workspace ? { workspace } : {}) });
const notes = ws('notes', 'a'.repeat(32));
const thesis = ws('thesis');
const journal = ws('journal', 'b'.repeat(32));

describe('workspaces’ keys (0394, 0532)', () => {
  it('are ⌘ with the number in an app, ⌃⌘ in a browser on a Mac, none in other browsers', () => {
    expect(workspaceKeySpec(3, false, true)).toBe('Mod-3');
    expect(workspaceKeySpec(3, false, false)).toBe('Mod-3');
    expect(workspaceKeySpec(3, true, true)).toBe('Ctrl-Mod-3');
    expect(workspaceKeySpec(3, true, false)).toBeNull();
  });

  it('are the workspaces’ places in the order, the first 1, to the ninth; none after it (0532)', () => {
    const list = [notes, thesis, journal];
    expect(list.map((w) => numberAt(list, w))).toEqual([1, 2, 3]);
    expect(numberAt(ordered(list, ['b'.repeat(32)]), journal)).toBe(1);
    const many = Array.from({ length: 11 }, (_, i) => ws(`w${i}`));
    expect(many.map((w) => numberAt(many, w))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, null, null]);
    expect(numberAt(list, ws('elsewhere'))).toBeNull();
  });
});

describe('workspaces’ order (0463)', () => {
  const ids = (list: HubWorkspace[]) => list.map((w) => w.id);
  const list = [notes, thesis, journal];

  it('lists them as the list has them until arranged, and those placed in their places first, the rest after', () => {
    expect(ids(ordered(list, []))).toEqual(['notes', 'thesis', 'journal']);
    expect(ids(ordered(list, ['b'.repeat(32), 'notes']))).toEqual(['journal', 'notes', 'thesis']);
    // A workspace placed before it synced is still found by its id on the list.
    expect(ids(ordered(list, ['thesis']))).toEqual(['thesis', 'notes', 'journal']);
  });

  it('moves a workspace to its place, naming each by its own id where it has one', () => {
    expect(moveTo([], list, journal, 0)).toEqual(['b'.repeat(32), 'a'.repeat(32), 'thesis']);
    expect(ids(ordered(list, moveTo([], list, notes, 2)))).toEqual(['thesis', 'journal', 'notes']);
    expect(ids(ordered(list, moveTo([], list, notes, 99)))).toEqual(['thesis', 'journal', 'notes']);
    // Placed before it synced, by its id here: named by its own from then on.
    expect(moveTo(['notes'], list, thesis, 0)).toEqual(['thesis', 'a'.repeat(32), 'b'.repeat(32)]);
  });

  it('keeps the places of the workspaces on your other computers alone', () => {
    // Elsewhere is between notes and thesis; journal moved first, the others take the places those here had.
    const order = ['a'.repeat(32), 'elsewhere', 'thesis', 'b'.repeat(32)];
    expect(moveTo(order, list, journal, 0)).toEqual(['b'.repeat(32), 'elsewhere', 'a'.repeat(32), 'thesis']);
  });

  it('keeps only names, each once', () => {
    expect(cleanOrder(['a', '', 3, 'a', 'b'])).toEqual(['a', 'b']);
    expect(cleanOrder({ 1: 'a' })).toEqual([]);
  });
});
