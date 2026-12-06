// A part's clocks and queues (0417 §4: `every`, `serial`), as the host keeps them.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SPEND, type Budget } from '@kuraa-writer/feature-kit';
import { partScheduler } from '../src/scheduler.js';

const OFFLINE: Budget = { ...SPEND, online: false };

describe('a part’s rounds', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('runs one after `first`, then every `ms`, and never two at once', async () => {
    const s = partScheduler(() => SPEND, () => undefined);
    let running = 0;
    let most = 0;
    let rounds = 0;
    let finish: (() => void) | null = null;
    s.every({
      ms: 1000,
      first: 100,
      due: () => {
        rounds++;
        most = Math.max(most, ++running);
        return new Promise<void>((r) => (finish = () => (running--, r())));
      },
    });
    await vi.advanceTimersByTimeAsync(100);
    expect(rounds).toBe(1);
    // Rounds asked for while one runs: one, after it.
    await vi.advanceTimersByTimeAsync(3000);
    expect(rounds).toBe(1);
    finish!();
    await vi.advanceTimersByTimeAsync(0);
    expect(rounds).toBe(2);
    expect(most).toBe(1);
    s.end();
  });

  it('keeps to the budget, though news of a change starts one', async () => {
    const s = partScheduler(() => OFFLINE, () => undefined);
    let rounds = 0;
    let looks = 0;
    const r = s.every({ ms: 1000, due: () => void rounds++ });
    s.every({ ms: 1000, paced: false, due: () => void looks++ });
    await vi.advanceTimersByTimeAsync(5000);
    expect(rounds).toBe(0);
    expect(looks).toBe(5);
    r.nudge();
    r.nudge();
    await vi.advanceTimersByTimeAsync(2000);
    expect(rounds).toBe(1);
    s.end();
  });

  it('stops, and logs a round that fails', async () => {
    const logged: string[] = [];
    const s = partScheduler(() => SPEND, (m) => logged.push(m));
    let rounds = 0;
    s.every({
      ms: 1000,
      due: () => {
        rounds++;
        throw new Error('no reply');
      },
    });
    await vi.advanceTimersByTimeAsync(1000);
    expect(logged).toEqual(['a round failed: no reply']);
    s.stopRounds();
    await vi.advanceTimersByTimeAsync(5000);
    expect(rounds).toBe(1);
  });
});

describe('a part’s queue', () => {
  it('runs each once the one before has finished, failed or not, and refuses work once the part has closed', async () => {
    const s = partScheduler(() => SPEND, () => undefined);
    const inTurn = s.serial();
    const seen: string[] = [];
    const a = inTurn(async () => {
      await new Promise((r) => setTimeout(r, 20));
      seen.push('a');
      throw new Error('a failed');
    });
    const b = inTurn(() => (seen.push('b'), 'b'));
    await expect(a).rejects.toThrow('a failed');
    await expect(b).resolves.toBe('b');
    expect(seen).toEqual(['a', 'b']);
    s.end();
    await expect(inTurn(() => 'c')).rejects.toThrow(/closed/);
  });
});
