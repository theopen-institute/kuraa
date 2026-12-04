// The file actions' undo and redo (docs/decisions/0396-undo-for-files.md): each step undone by its opposite, which
// does it again.
import { describe, expect, it } from 'vitest';
import { FileUndo, type FileStep } from '../src/fileUndo.js';

/** A step toggling `name` in `files`: undone, out (or in again); redone, the other way. */
function toggle(files: Set<string>, name: string, said = `delete ${name}`): FileStep {
  return {
    said,
    back: async () => {
      if (files.has(name)) files.delete(name);
      else files.add(name);
      return toggle(files, name, said);
    },
  };
}

describe('the file actions’ undo', () => {
  it('undoes the last first, redoes in turn, and forgets what was undone once something else is done', async () => {
    const files = new Set<string>();
    const undo = new FileUndo();
    expect(await undo.step()).toBeNull();
    undo.push(toggle(files, 'a'));
    undo.push(toggle(files, 'b'));
    expect(await undo.step()).toEqual({ said: 'delete b', undone: true });
    expect([...files]).toEqual(['b']);
    expect(await undo.step()).toEqual({ said: 'delete a', undone: true });
    expect([...files].sort()).toEqual(['a', 'b']);
    expect(undo.can()).toBe(false);
    expect(await undo.step(true)).toEqual({ said: 'delete a', undone: false });
    expect([...files]).toEqual(['b']);
    undo.push(toggle(files, 'c'));
    expect(undo.can(true)).toBe(false);
  });

  it('lets go of a step that fails, and of the oldest beyond what it keeps', async () => {
    const undo = new FileUndo(2);
    const files = new Set<string>();
    undo.push(toggle(files, 'a'));
    undo.push(toggle(files, 'b'));
    undo.push({ said: 'fails', back: () => Promise.reject(new Error('gone')) });
    await expect(undo.step()).rejects.toThrow('gone');
    expect(await undo.step()).toEqual({ said: 'delete b', undone: true });
    // 'a' went when the third was done.
    expect(undo.can()).toBe(false);
  });

  it('takes one step at a time, and says which was last', async () => {
    const undo = new FileUndo();
    let finish!: () => void;
    const slow: FileStep = { said: 'slow', back: () => new Promise((r) => (finish = () => r(null))) };
    undo.push({ said: 'first', back: async () => null });
    undo.push(slow);
    expect(undo.isLast(slow)).toBe(true);
    const going = undo.step();
    expect(undo.can()).toBe(false);
    expect(await undo.step()).toBeNull();
    finish();
    await going;
    expect(undo.can()).toBe(true);
  });
});
