import { describe, expect, it } from 'vitest';
import { openingTurns } from '../src/openingTurns.js';

/** A workspace's opening, ended by hand. */
function opening() {
  let end!: () => void;
  const done = new Promise<void>((r) => (end = r));
  return { done, end };
}

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

describe('the workspaces opened as the hub starts, the one shown first (0741, 0916)', () => {
  /** Turns for a (shown), b and c, which have begun said in `began`. */
  function three(capMs = 60_000) {
    const a = opening();
    const began: string[] = [];
    const turns = openingTurns(['a', 'b', 'c'], () => a.done, capMs);
    for (const id of ['a', 'b', 'c']) void (turns.turn(id) ?? Promise.resolve()).then(() => began.push(id));
    return { a, began, turns };
  }

  it('opens the others together once the one shown has opened', async () => {
    const { a, began } = three();
    await tick();
    expect(began).toEqual(['a']);
    a.end();
    await tick();
    expect(began).toEqual(['a', 'b', 'c']);
  });

  it('holds them up no longer than its limit behind one shown that is slow to open', async () => {
    const { began } = three(20);
    await tick();
    expect(began).toEqual(['a']);
    await new Promise((r) => setTimeout(r, 30));
    expect(began).toEqual(['a', 'b', 'c']);
  });

  it('opens one a page asks to show at once, the others still waiting', async () => {
    const { began, turns } = three();
    turns.now('c');
    await tick();
    expect(began).toEqual(['a', 'c']);
  });

  it('gives every turn at once as the hub closes, and none to a workspace it never had', async () => {
    const { began, turns } = three();
    expect(turns.turn('d')).toBeUndefined();
    turns.all();
    await tick();
    expect(began).toEqual(['a', 'b', 'c']);
  });

  it('gives none where no workspace was shown: all open at once', () => {
    const turns = openingTurns([], () => Promise.resolve(), 60_000);
    expect(turns.turn('a')).toBeUndefined();
  });
});
