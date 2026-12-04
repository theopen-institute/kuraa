import { describe, expect, it } from 'vitest';
import type { HubWorkspace } from '../src/api.js';
import { workspaceKeySpec } from '../src/keys.js';
import { assignKey, cleanKeys, numberOf, workspaceFor } from '../src/workspaceKeys.js';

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
