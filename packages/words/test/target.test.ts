// A day's target is yours, kept with your settings (ctx.you, 0205 part 4): it follows you, and what another computer
// of yours sets reaches the panel.
import { describe, expect, it } from 'vitest';
import { fakePageContext } from '@kuraa-writer/component-fakes';
import { route, type FeatureSettings } from '@kuraa-writer/feature-kit/host';
import { DAYS_WRITTEN } from '../src/routes.js';
import { dayTarget, follow, setDayTarget } from '../src/session.js';

/** A page with only what the target needs: its settings for you, and its route answering no days. */
const page = (you: FeatureSettings) => fakePageContext({ id: 'words', you, routes: [route(DAYS_WRITTEN, () => ({ days: [] }))] });

describe('a day’s target', () => {
  it('is read from your settings, kept there when set, and follows a change from another computer', () => {
    const ctx = page({ target: 500 });
    const stop = follow(ctx);
    expect(dayTarget.value).toBe(500);
    setDayTarget(800);
    expect(ctx.you.get()).toEqual({ target: 800 });
    ctx.you.set({ target: 1200 });
    expect(dayTarget.value).toBe(1200);
    setDayTarget(null);
    expect(ctx.you.get()).toEqual({});
    stop();
    // Stopped: told nothing more.
    expect(ctx.listening()).toBe(0);
  });

  it('passes over a target that is not a number of words', () => {
    const ctx = page({ target: 'lots' });
    const stop = follow(ctx);
    expect(dayTarget.value).toBeNull();
    stop();
  });
});
