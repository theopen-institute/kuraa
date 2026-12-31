// The file actions' undo and redo (docs/decisions/0397-undo-for-files.md): each step undone by its opposite, which
// does it again.
import { describe, expect, it } from 'vitest';
import { FileUndo, togetherStep, type FileStep } from '../src/fileUndo.js';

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

  it('asked to undo while something is being done, undoes that once it is, and nothing where nothing came of it (1118)', async () => {
    const files = new Set<string>();
    const undo = new FileUndo();
    undo.push(toggle(files, 'a'));
    let finish!: () => void;
    /** Something done that takes until `finish`: its step pushed then, or none. */
    const doing = (step?: FileStep) => void undo.during((push) => new Promise<void>((r) => (finish = r)).then(() => step && push(step)));
    doing(toggle(files, 'b', 'move b'));
    const undone = undo.step();
    // One at a time, as ever.
    expect(undo.can()).toBe(false);
    finish();
    expect(await undone).toEqual({ said: 'move b', undone: true });
    expect([...files]).toEqual(['b']);

    // Refused: the one before it stays done.
    doing();
    const none = undo.step();
    finish();
    expect(await none).toBeNull();
    expect(await undo.step()).toEqual({ said: 'delete a', undone: true });

    // Another workspace opened meanwhile: nothing of either.
    doing();
    const left = undo.step();
    undo.clear();
    undo.push(toggle(files, 'c'));
    finish();
    expect(await left).toBeNull();
    expect(undo.can()).toBe(true);
  });

  it('undoes last what was asked for first, though the host answered it last', async () => {
    const files = new Set<string>();
    const undo = new FileUndo();
    /** Something being done, which gives its step as the test says it is done. */
    const doing = (said: string) => {
      let finish!: () => void;
      void undo.during((push) => new Promise<void>((r) => (finish = r)).then(() => push(toggle(files, said, said))));
      return finish;
    };
    const first = doing('first');
    const second = doing('second');
    second();
    await Promise.resolve();
    // The first still being done: waited for, and what was asked for after it undone.
    const undone = undo.step();
    first();
    expect(await undone).toEqual({ said: 'second', undone: true });
    expect(await undo.step()).toEqual({ said: 'first', undone: true });

    const third = doing('third');
    const fourth = doing('fourth');
    fourth();
    third();
    await new Promise((r) => setTimeout(r, 0));
    expect((await undo.step())?.said).toBe('fourth');
    expect((await undo.step())?.said).toBe('third');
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

// Several deleted or moved together, undone together (1000 A15): one that fails no longer loses the rest.
describe('steps done together, undone', () => {
  const notUndone = (said: string[], why: string) => `Not undone: ${said.join(', ')}. ${why}`;
  const say = (n: number) => `delete ${n}`;
  /** A step putting `name` back into `files`, failing while `refused` has it; done again, taking it out. */
  function deleted(files: Set<string>, refused: Set<string>, name: string): FileStep {
    return {
      said: `delete ${name}`,
      back: async () => {
        if (refused.has(name)) throw new Error(`${name}: its place is taken.`);
        files.add(name);
        return { said: `delete ${name}`, back: async () => (files.delete(name), deleted(files, refused, name)) };
      },
    };
  }

  it('undoes each, keeps those that failed to try again and those undone to redo, and says which failed', async () => {
    const files = new Set<string>();
    const refused = new Set(['c', 'd']);
    const undo = new FileUndo();
    undo.push(togetherStep(say, ['a', 'b', 'c', 'd', 'e'].map((n) => deleted(files, refused, n)), notUndone));
    await expect(undo.step()).rejects.toThrow('Not undone: delete c, delete d. d: its place is taken.');
    // The others are back, though c and d failed before a and b were come to.
    expect([...files].sort()).toEqual(['a', 'b', 'e']);
    // The two that failed: a step to try again, as two.
    refused.clear();
    expect(await undo.step()).toEqual({ said: 'delete 2', undone: true });
    expect([...files].sort()).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(undo.can()).toBe(false);
    // Redone: the last undone first (c and d), then the three, as one.
    expect(await undo.step(true)).toEqual({ said: 'delete 2', undone: false });
    expect(await undo.step(true)).toEqual({ said: 'delete 3', undone: false });
    expect([...files]).toEqual([]);
  });

  it('keeps one that failed alone as itself, and nothing to redo where none was undone', async () => {
    const files = new Set<string>();
    const undo = new FileUndo();
    undo.push(togetherStep(say, [deleted(files, new Set(['a']), 'a')], notUndone));
    await expect(undo.step()).rejects.toThrow('Not undone: delete a. a: its place is taken.');
    expect(undo.can()).toBe(true);
    expect(undo.can(true)).toBe(false);
  });
});
