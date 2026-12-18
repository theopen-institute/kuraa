import { describe, expect, it } from 'vitest';
import { openingTurns } from '../src/openingTurns.js';

/** A workspace's opening, ended by hand. */
function opening() {
  let end!: () => void;
  const done = new Promise<void>((r) => (end = r));
  return { done, end };
}

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

describe('the workspaces opened in turn as the hub starts (0916)', () => {
  /** Turns for a, b, c, each opening as its turn comes, which have begun said in `began`. */
  function three(capMs = 60_000) {
    const open = { a: opening(), b: opening(), c: opening() };
    const began: string[] = [];
    const turns = openingTurns(['a', 'b', 'c'], (id) => open[id as 'a'].done, capMs);
    for (const id of ['a', 'b', 'c'] as const) void turns.turn(id)!.then(() => began.push(id));
    return { open, began, turns };
  }

  it('opens each once the one before it has opened, the first at once', async () => {
    const { open, began } = three();
    await tick();
    expect(began).toEqual(['a']);
    open.a.end();
    await tick();
    expect(began).toEqual(['a', 'b']);
    open.b.end();
    await tick();
    expect(began).toEqual(['a', 'b', 'c']);
  });

  it('holds the next up no longer than its limit behind one slow to open', async () => {
    const { began } = three(20);
    await tick();
    expect(began).toEqual(['a']);
    await new Promise((r) => setTimeout(r, 30));
    expect(began).toEqual(['a', 'b']);
  });

  it('gives one a page asks to show its turn at once, the others keeping their order', async () => {
    const { open, began, turns } = three();
    turns.now('c');
    await tick();
    expect(began).toEqual(['a', 'c']);
    open.a.end();
    await tick();
    expect(began).toEqual(['a', 'c', 'b']);
  });

  it('gives every turn at once as the hub closes, and none to a workspace it never had', async () => {
    const { began, turns } = three();
    expect(turns.turn('d')).toBeUndefined();
    turns.all();
    await tick();
    expect(began.sort()).toEqual(['a', 'b', 'c']);
  });
});
