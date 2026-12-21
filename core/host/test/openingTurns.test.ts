import { describe, expect, it } from 'vitest';
import { firstScreen } from '../src/firstScreen.js';
import { openingTurns } from '../src/openingTurns.js';

/** A workspace's opening, ended by hand. */
function opening() {
  let end!: () => void;
  const done = new Promise<void>((r) => (end = r));
  return { done, end };
}

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

describe('the workspaces opened as the hub starts, the one shown first (0741, 0917)', () => {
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

describe('the start\'s other work held back until a page\'s first screen is answered (0986)', () => {
  it('opens the others once the one shown has opened and its page has said its first screen is answered', async () => {
    const a = opening();
    const screen = firstScreen({ graceMs: 60_000, capMs: 60_000 });
    const began: string[] = [];
    const turns = openingTurns(['a', 'b', 'c'], () => a.done, 60_000, () => screen.waited());
    for (const id of ['a', 'b', 'c']) void (turns.turn(id) ?? Promise.resolve()).then(() => began.push(id));
    screen.pageSeen();
    a.end();
    await tick();
    expect(began).toEqual(['a']);
    screen.answered();
    await tick();
    expect(began).toEqual(['a', 'b', 'c']);
  });

  it('waits a short while where no page has asked, the longer one where a page has, and no longer', async () => {
    const none = firstScreen({ graceMs: 10, capMs: 60_000 });
    let noneDone = false;
    void none.waited().then(() => (noneDone = true));
    await new Promise((r) => setTimeout(r, 30));
    expect(noneDone).toBe(true);

    const seen = firstScreen({ graceMs: 10, capMs: 40 });
    let seenDone = false;
    void seen.waited().then(() => (seenDone = true));
    seen.pageSeen();
    await new Promise((r) => setTimeout(r, 25));
    expect(seenDone).toBe(false);
    await new Promise((r) => setTimeout(r, 40));
    expect(seenDone).toBe(true);
  });

  it('runs what is held back one at a time, in order, once the first screen is answered', async () => {
    const screen = firstScreen({ graceMs: 60_000, capMs: 60_000 });
    const said: string[] = [];
    const work = (id: string) => async () => {
      said.push(`${id} begins`);
      await tick();
      said.push(`${id} ends`);
    };
    screen.after(work('a'));
    screen.after(async () => {
      throw new Error('one that fails holds none up');
    });
    screen.after(work('b'));
    await tick();
    expect(said).toEqual([]);
    screen.answered();
    await new Promise((r) => setTimeout(r, 10));
    expect(said).toEqual(['a begins', 'a ends', 'b begins', 'b ends']);
  });

  it('lets everything go as the hub closes', async () => {
    const screen = firstScreen({ graceMs: 60_000, capMs: 60_000 });
    let ran = false;
    screen.after(async () => void (ran = true));
    screen.release();
    await tick();
    await tick();
    expect(ran).toBe(true);
  });
});
