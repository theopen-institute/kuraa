import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OPEN_GAP_MS, openInTurn } from '../src/openInTurn.js';

/** Workspaces a, b, c, d: which began, and when each is let open (`finish`). */
function workspaces() {
  const began: string[] = [];
  const finish = new Map<string, () => void>();
  const items = ['a', 'b', 'c', 'd'].map((id) => ({ id }));
  const open = (item: { id: string }, turn: Promise<void>) =>
    turn.then(() => {
      began.push(item.id);
      return new Promise<void>((r) => finish.set(item.id, r));
    });
  return { began, finish, items, open };
}

describe('workspaces opened in turn as the hub starts (0726)', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('opens each once the one before has opened', async () => {
    const w = workspaces();
    openInTurn(w.items, w.open);
    await vi.advanceTimersByTimeAsync(0);
    expect(w.began).toEqual(['a']);
    w.finish.get('a')!();
    await vi.advanceTimersByTimeAsync(0);
    expect(w.began).toEqual(['a', 'b']);
    w.finish.get('b')!();
    await vi.advanceTimersByTimeAsync(0);
    expect(w.began).toEqual(['a', 'b', 'c']);
  });

  it('holds the next one no longer than the gap behind one slow to open', async () => {
    const w = workspaces();
    openInTurn(w.items, w.open);
    await vi.advanceTimersByTimeAsync(OPEN_GAP_MS - 1);
    expect(w.began).toEqual(['a']);
    await vi.advanceTimersByTimeAsync(1);
    expect(w.began).toEqual(['a', 'b']);
    await vi.advanceTimersByTimeAsync(OPEN_GAP_MS * 2);
    expect(w.began).toEqual(['a', 'b', 'c', 'd']);
  });

  it('opens one asked for at once, whatever its place, and the others in turn after', async () => {
    const w = workspaces();
    const turns = openInTurn(w.items, w.open);
    await vi.advanceTimersByTimeAsync(0);
    turns.now('d');
    await vi.advanceTimersByTimeAsync(0);
    expect(w.began).toEqual(['a', 'd']);
    // Asked for again, or once open: nothing more.
    turns.now('d');
    w.finish.get('a')!();
    await vi.advanceTimersByTimeAsync(0);
    expect(w.began).toEqual(['a', 'd', 'b']);
  });

  it('gives every one waiting its turn at once when asked to (the hub closing)', async () => {
    const w = workspaces();
    const turns = openInTurn(w.items, w.open);
    turns.all();
    await vi.advanceTimersByTimeAsync(0);
    expect(w.began.sort()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('goes on past one that could not open', async () => {
    const began: string[] = [];
    openInTurn([{ id: 'a' }, { id: 'b' }], (item, turn) => turn.then(() => {
      began.push(item.id);
      if (item.id === 'a') throw new Error('gone');
    }));
    await vi.advanceTimersByTimeAsync(0);
    expect(began).toEqual(['a', 'b']);
  });
});
