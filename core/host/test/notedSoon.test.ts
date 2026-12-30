// When your settings' list of workspaces is looked at (1088): soon after a change, once for what comes together; and one
// that could not be written, not once a second however much changes meanwhile.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AFTER_FAILURE_MS, NotedSoon, TOGETHER_MS } from '../src/notedSoon.js';

describe('your list looked at as something changes', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('once for what comes together, and again for what comes after', () => {
    const note = vi.fn();
    const soon = new NotedSoon(note);
    for (let i = 0; i < 5; i++) {
      soon.changed();
      vi.advanceTimersByTime(TOGETHER_MS / 10);
    }
    expect(note).not.toHaveBeenCalled();
    vi.advanceTimersByTime(TOGETHER_MS);
    expect(note).toHaveBeenCalledTimes(1);
    soon.changed();
    vi.advanceTimersByTime(TOGETHER_MS);
    expect(note).toHaveBeenCalledTimes(2);
  });

  it('where it could not be written, a change brings the next try forward, to a minute on at the soonest', () => {
    let fails = 0;
    const soon: NotedSoon = new NotedSoon(() => soon.failed(AFTER_FAILURE_MS * 2 ** fails++));
    soon.changed();
    // Something changes each second for ten minutes: tried ten times, not six hundred.
    for (let i = 0; i < 600; i++) {
      vi.advanceTimersByTime(1000);
      soon.changed();
    }
    expect(fails).toBeGreaterThanOrEqual(9);
    expect(fails).toBeLessThanOrEqual(11);
    // Nothing changing: as late as was asked.
    const before = fails;
    soon.close();
    vi.advanceTimersByTime(24 * 60 * AFTER_FAILURE_MS);
    expect(fails).toBe(before);
  });

  it('a later look never puts off a sooner one, and none comes once closed', () => {
    const note = vi.fn();
    const soon = new NotedSoon(note);
    soon.changed();
    soon.within(5 * 60_000);
    vi.advanceTimersByTime(TOGETHER_MS);
    expect(note).toHaveBeenCalledTimes(1);
    soon.within(5 * 60_000);
    vi.advanceTimersByTime(5 * 60_000);
    expect(note).toHaveBeenCalledTimes(2);
    soon.changed();
    soon.close();
    soon.changed();
    vi.advanceTimersByTime(60 * 60_000);
    expect(note).toHaveBeenCalledTimes(2);
  });
});
