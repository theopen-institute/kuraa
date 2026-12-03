// Easing off when reMarkable's cloud asks (0287): a 429 pauses every request, for the cloud's Retry-After or a
// minute doubling to fifteen; requests asked for meanwhile not made; fewer at once for an hour after. And a fresh
// listing shared by the calls of a round, made stale by the device's news.
import { describe, expect, it } from 'vitest';
import type { Client } from 'rmapi-js/lazy';
import { Pace, retryAfter, sharedRefresh, type PaceLimits } from '../src/index.js';

const LIMITS: PaceLimits = { first: 60_000, most: 15 * 60_000, mostAsked: 60 * 60_000, slowFor: 60 * 60_000, slow: 2 };
const MIN = 60_000;

/** A cloud answering with `status()` a moment later, counting what reached it; a clock of the test's own. */
function rig(limits = LIMITS) {
  let t = 1_000_000;
  const reached: string[] = [];
  let inFlight = 0;
  let peak = 0;
  let answer: () => Response = () => new Response('ok');
  const send = async (url: string) => {
    reached.push(url);
    inFlight++;
    peak = Math.max(peak, inFlight);
    await new Promise((r) => setTimeout(r, 2));
    inFlight--;
    return answer();
  };
  const pace = new Pace(send, limits, () => t);
  const lines: string[] = [];
  pace.log = (l) => lines.push(l);
  return {
    pace, reached, lines,
    get peak() { return peak; },
    resetPeak: () => void (peak = 0),
    answers: (f: () => Response) => void (answer = f),
    later: (ms: number) => void (t += ms),
    now: () => t,
    ask: (url = 'u') => pace.fetch(url, {}),
  };
}
const tooMany = (headers: Record<string, string> = {}) => () => new Response('{"message":"Too Many Requests"}', { status: 429, headers });

describe('pacing requests to reMarkable’s cloud (0287)', () => {
  it('pauses every request after a 429, making none meanwhile, and says so once for a burst', async () => {
    const r = rig();
    r.answers(tooMany());
    // A burst: three at once, all refused.
    const burst = await Promise.all([r.ask('a'), r.ask('b'), r.ask('c')]);
    expect(burst.map((x) => x.status)).toEqual([429, 429, 429]);
    expect(r.lines).toHaveLength(1);
    expect(r.lines[0]).toMatch(/asked Kuraa to slow down/);
    expect(r.pace.until).toBe(r.now() + MIN);
    // Meanwhile: answered here, nothing sent.
    r.answers(() => new Response('ok'));
    const meanwhile = await r.ask('d');
    expect(meanwhile.status).toBe(429);
    expect(await meanwhile.text()).toMatch(/not sent/);
    expect(r.reached).toEqual(['a', 'b', 'c']);
    // After it: sent again.
    r.later(MIN);
    expect((await r.ask('e')).status).toBe(200);
    expect(r.reached).toEqual(['a', 'b', 'c', 'e']);
  });

  it('doubles the pause with each 429 that follows one, to fifteen minutes, and starts again after an answer', async () => {
    const r = rig();
    r.answers(tooMany());
    const pauses: number[] = [];
    for (let i = 0; i < 6; i++) {
      await r.ask();
      pauses.push(r.pace.until - r.now());
      r.later(r.pace.until - r.now());
    }
    expect(pauses.map((p) => p / MIN)).toEqual([1, 2, 4, 8, 15, 15]);
    r.answers(() => new Response('ok'));
    await r.ask();
    r.answers(tooMany());
    await r.ask();
    expect(r.pace.until - r.now()).toBe(MIN);
  });

  it('waits as long as the cloud’s Retry-After says, in seconds or as a date, and no less than its own pause', async () => {
    expect(retryAfter('120', 0)).toBe(120_000);
    expect(retryAfter(new Date(90_000).toUTCString(), 0)).toBe(90_000);
    expect(retryAfter('soon', 0)).toBeUndefined();
    expect(retryAfter(null, 0)).toBeUndefined();
    const r = rig();
    r.answers(tooMany({ 'retry-after': '300' }));
    await r.ask();
    expect(r.pace.until - r.now()).toBe(5 * MIN);
    r.later(5 * MIN);
    r.answers(tooMany({ 'retry-after': '5' }));
    await r.ask();
    // Its own second pause, two minutes, is longer than the cloud's five seconds.
    expect(r.pace.until - r.now()).toBe(2 * MIN);
  });

  it('sends fewer requests at once for an hour after a 429, then as many as the library asks', async () => {
    const r = rig();
    await Promise.all(Array.from({ length: 6 }, () => r.ask()));
    expect(r.peak).toBe(6);
    r.answers(tooMany());
    await r.ask();
    r.later(MIN);
    r.answers(() => new Response('ok'));
    r.resetPeak();
    const slow = await Promise.all(Array.from({ length: 6 }, () => r.ask()));
    expect(slow.every((x) => x.status === 200)).toBe(true);
    expect(r.peak).toBe(LIMITS.slow);
    // An hour with no 429: as many at once as asked again.
    r.later(60 * MIN);
    r.resetPeak();
    await Promise.all(Array.from({ length: 6 }, () => r.ask()));
    expect(r.peak).toBe(6);
  });

  it('gives up a request waiting for its turn when the library stops waiting for it', async () => {
    const r = rig();
    r.answers(tooMany());
    await r.ask();
    r.later(MIN);
    r.answers(() => new Response('ok'));
    const going = [r.ask(), r.ask()];
    const ac = new AbortController();
    const waiting = r.pace.fetch('w', { signal: ac.signal });
    ac.abort(new Error('timed out'));
    await expect(waiting).rejects.toThrow(/timed out/);
    await Promise.all(going);
    expect(r.reached).not.toContain('w');
  });
});

describe('a fresh listing shared by the calls of a round (0287)', () => {
  const rigRefresh = () => {
    let t = 0;
    let refreshes = 0;
    let gate: (() => void) | null = null;
    let hold = false;
    const client = { refresh: async () => {
      refreshes++;
      if (hold) await new Promise<void>((r) => (gate = r));
    } } as unknown as Client;
    const refresh = sharedRefresh(async () => client, 10_000, () => t);
    return {
      refresh,
      get refreshes() { return refreshes; },
      later: (ms: number) => void (t += ms),
      hold: () => void (hold = true),
      release: () => { hold = false; gate?.(); gate = null; },
    };
  };

  it('asks once for calls at once and calls soon after, and again once the time has passed', async () => {
    const r = rigRefresh();
    await Promise.all([r.refresh(), r.refresh(), r.refresh()]);
    expect(r.refreshes).toBe(1);
    r.later(5_000);
    await r.refresh();
    expect(r.refreshes).toBe(1);
    r.later(5_000);
    await r.refresh();
    expect(r.refreshes).toBe(2);
  });

  it('asks again where the device said it changed, even while one is going', async () => {
    const r = rigRefresh();
    await r.refresh();
    r.refresh.stale();
    await r.refresh();
    expect(r.refreshes).toBe(2);
    // One going when the news comes: waited for, then one more.
    r.later(20_000);
    r.hold();
    const first = r.refresh();
    r.refresh.stale();
    const second = r.refresh();
    r.release();
    await Promise.all([first, second]);
    expect(r.refreshes).toBe(4);
  });
});
