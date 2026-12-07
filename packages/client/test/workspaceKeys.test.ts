import { describe, expect, it } from 'vitest';
import type { HubWorkspace } from '../src/api.js';
import { workspaceKeySpec } from '../src/keys.js';
import { assignKey, cleanKeys, cleanOrder, moveTo, numberOf, ordered, workspaceFor } from '../src/workspaceKeys.js';

const ws = (id: string, workspace?: string): HubWorkspace => ({ id, name: id, peers: !!workspace, ...(workspace ? { workspace } : {}) });
const notes = ws('notes', 'a'.repeat(32));
const thesis = ws('thesis');
const journal = ws('journal', 'b'.repeat(32));

describe('workspaces’ keys (0394)', () => {
  it('are ⌘ with the number in an app, ⌃⌘ in a browser on a Mac, none in other browsers', () => {
    expect(workspaceKeySpec(3, false, true)).toBe('Mod-3');
    expect(workspaceKeySpec(3, false, false)).toBe('Mod-3');
    expect(workspaceKeySpec(3, true, true)).toBe('Ctrl-Mod-3');
    expect(workspaceKeySpec(3, true, false)).toBeNull();
  });

  it('name a workspace by its own id where it syncs, else by its id on the list', () => {
    const keys = assignKey(assignKey({}, notes, 1), thesis, 2);
    expect(keys).toEqual({ 1: 'a'.repeat(32), 2: 'thesis' });
  });

  it('give a number to one workspace, and a workspace one number: a number taken moves', () => {
    let keys = assignKey({}, notes, 1);
    keys = assignKey(keys, thesis, 1);
    expect(keys).toEqual({ 1: 'thesis' });
    keys = assignKey(keys, thesis, 4);
    expect(keys).toEqual({ 4: 'thesis' });
    expect(assignKey(keys, thesis, null)).toEqual({});
  });

  it('find the workspace a number opens on this list, its own id first; none where it is not here', () => {
    const list = [notes, thesis, journal];
    const keys = { 1: 'a'.repeat(32), 2: 'thesis', 3: 'c'.repeat(32) };
    expect(workspaceFor(keys, 1, list)).toBe(notes);
    expect(workspaceFor(keys, 2, list)).toBe(thesis);
    expect(workspaceFor(keys, 3, list)).toBeUndefined();
    expect(workspaceFor(keys, 5, list)).toBeUndefined();
    // A workspace whose own id it is comes before one listed by it as its id.
    expect(workspaceFor({ 1: 'notes' }, 1, [ws('other', 'notes'), ws('notes')])!.id).toBe('other');
  });

  it('still know a workspace given a key before it synced, by its id on the list', () => {
    const before = assignKey({}, ws('notes'), 2);
    expect(numberOf(before, notes)).toBe(2);
    expect(workspaceFor(before, 2, [notes])).toBe(notes);
    // Given again, it is named by its own id from then on.
    expect(assignKey(before, notes, 3)).toEqual({ 3: 'a'.repeat(32) });
  });

  it('keep only the numbers 1 to 9, each with a workspace', () => {
    expect(cleanKeys({ 0: 'x', 1: 'a', 10: 'b', 2: '', 3: 4, 9: 'c' })).toEqual({ 1: 'a', 9: 'c' });
    expect(cleanKeys(['a'])).toEqual({});
    expect(cleanKeys(null)).toEqual({});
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
