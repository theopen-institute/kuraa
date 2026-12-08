// A join's first copy (peers/join.ts, 0518): from the first device to let it in,
// and where that copy stops, from another that let it in or is connected, or
// from the same one again once none other comes.
import { describe, expect, it } from 'vitest';
import { Arrivals, copyFromAny } from '../src/peers/join.js';

type Source = { from: string };
const quiet = { log: () => undefined, pauseMs: 0 };

describe('a join’s first copy (0518)', () => {
  it('comes from the next device that let it in when the first one’s copy stops', async () => {
    const welcomes = new Arrivals<Source>();
    welcomes.push({ from: 'wittgenstein' });
    welcomes.push({ from: 'laptop' });
    const tried: string[] = [];
    const got = await copyFromAny((ms) => welcomes.next(ms), async (s) => {
      tried.push(s.from);
      return s.from === 'wittgenstein' ? 'the stream ended before its frame' : null;
    }, { waitMs: 50, ...quiet });
    expect(got.from).toBe('laptop');
    expect(tried).toEqual(['wittgenstein', 'laptop']);
  });

  it('waits a while for another device to let it in, and copies from that one', async () => {
    const welcomes = new Arrivals<Source>();
    welcomes.push({ from: 'first' });
    const tried: string[] = [];
    const got = await copyFromAny((ms) => welcomes.next(ms), async (s) => {
      tried.push(s.from);
      if (s.from === 'first') {
        setTimeout(() => welcomes.push({ from: 'later' }), 20);
        return 'stopped';
      }
      return null;
    }, { waitMs: 2000, ...quiet });
    expect(got.from).toBe('later');
    expect(tried).toEqual(['first', 'later']);
  });

  it('tries the one device again once no other comes, and says the last failure if that fails too', async () => {
    const welcomes = new Arrivals<Source>();
    welcomes.push({ from: 'only' });
    let tries = 0;
    const got = await copyFromAny((ms) => welcomes.next(ms), async () => (++tries === 1 ? 'stopped' : null), { waitMs: 10, ...quiet });
    expect(got.from).toBe('only');
    expect(tries).toBe(2);

    const alone = new Arrivals<Source>();
    alone.push({ from: 'only' });
    let n = 0;
    await expect(copyFromAny((ms) => alone.next(ms), async () => `failed ${++n}`, { waitMs: 10, ...quiet })).rejects.toThrow('failed 2');
    expect(n).toBe(2);
  });
});
