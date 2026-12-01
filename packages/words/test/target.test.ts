// A day's target is yours, kept with your settings (ctx.you, 0205 part 4): it follows you, and what another computer
// of yours sets reaches the panel.
import { describe, expect, it } from 'vitest';
import type { FeatureClientContext, FeatureSettings } from '@kuraa/feature-kit/client';
import { dayTarget, follow, setDayTarget } from '../src/session.js';

/** A context with only what the target needs: its settings for you, and its routes answering nothing. */
function fakeContext(initial: FeatureSettings = {}) {
  let kept = initial;
  const listeners = new Set<(s: FeatureSettings) => void>();
  const you: FeatureClientContext['you'] = {
    get: () => kept,
    set: (s) => {
      kept = s ?? {};
      for (const fn of listeners) fn(kept);
    },
    onChanged: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
  const ctx = { you, request: async () => ({ days: [] }), person: () => ({ name: 'Ada', email: '', color: '#000' }) } as unknown as FeatureClientContext;
  return { ctx, set: (s: FeatureSettings) => you.set(s), kept: () => kept, listeners };
}

describe('a day’s target', () => {
  it('is read from your settings, kept there when set, and follows a change from another computer', () => {
    const f = fakeContext({ target: 500 });
    const stop = follow(f.ctx);
    expect(dayTarget.value).toBe(500);
    setDayTarget(800);
    expect(f.kept()).toEqual({ target: 800 });
    f.set({ target: 1200 });
    expect(dayTarget.value).toBe(1200);
    setDayTarget(null);
    expect(f.kept()).toEqual({});
    stop();
    // Stopped: told nothing more.
    expect(f.listeners.size).toBe(0);
  });

  it('passes over a target that is not a number of words', () => {
    const f = fakeContext({ target: 'lots' });
    const stop = follow(f.ctx);
    expect(dayTarget.value).toBeNull();
    stop();
  });
});
