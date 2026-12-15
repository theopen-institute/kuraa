// The workspace's queue (src/base/serial.ts): one step at a time, in order; and a step asked from inside a step of its
// own queue said once it has waited behind it long (0831 R2), not refused: most are not waited for.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { assertInTurn, serialQueue, STUCK_MS, type SlowStep } from '../src/base/serial.js';

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('a queue (serial.ts)', () => {
  afterEach(() => void vi.useRealTimers());

  it('runs one step at a time, in the order asked, a failure failing its own caller alone', async () => {
    const serial = serialQueue();
    const seen: string[] = [];
    const a = serial(async () => {
      seen.push('a starts');
      await tick();
      seen.push('a ends');
      return 'a';
    });
    const b = serial(async () => {
      seen.push('b');
      throw new Error('b failed');
    });
    const c = serial(async () => (seen.push('c'), 'c'));
    expect(await a).toBe('a');
    await expect(b).rejects.toThrow('b failed');
    expect(await c).toBe('c');
    expect(seen).toEqual(['a starts', 'a ends', 'b', 'c']);
  });

  it('gives each step a turn of its own, to pass on to what must run inside a step', async () => {
    const serial = serialQueue();
    const [a, b] = await Promise.all([serial(async (turn) => turn), serial(async (turn) => turn)]);
    expect(a).toBeTypeOf('object');
    expect(a).not.toBe(b);
  });

  it('knows whether it runs inside one of its steps (tests run from the source)', async () => {
    const serial = serialQueue();
    const other = serialQueue();
    expect(serial.inTurn()).toBe(false);
    expect(await serial(async () => serial.inTurn())).toBe(true);
    expect(await other(async () => serial.inTurn())).toBe(false);
    expect(() => assertInTurn(serial, 'commitPaths')).toThrow(/commitPaths was called outside/);
    await serial(async () => assertInTurn(serial, 'commitPaths'));
  });

  it('runs a step asked inside a step and not waited for by it, once that step ends, and says nothing', async () => {
    const said: SlowStep[] = [];
    const serial = serialQueue({ slowMs: 60_000, said: (s) => said.push(s) });
    const seen: string[] = [];
    let later: Promise<void> | undefined;
    await serial(async () => {
      later = serial(async () => void seen.push('later'));
      await tick();
      seen.push('first');
    });
    await later;
    expect(seen).toEqual(['first', 'later']);
    expect(said).toEqual([]);
  });

  it('says where a step asked inside the step holding the queue has waited STUCK_MS behind it, and where that step was asked', async () => {
    vi.useFakeTimers();
    const said: SlowStep[] = [];
    const serial = serialQueue({ slowMs: 60_000, said: (s) => said.push(s) });
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    // The step holds the queue past STUCK_MS with one asked inside it waiting (were it to wait for that one, it never
    // would end: here it is released).
    let inner: Promise<string> | undefined;
    const outer = serial(async () => {
      inner = serial(async () => 'inner');
      await held;
    });
    await vi.advanceTimersByTimeAsync(STUCK_MS - 1);
    expect(said).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(said).toHaveLength(1);
    expect(said[0]).toMatchObject({ waited: STUCK_MS, ran: 0 });
    expect(said[0]!.from.stack).toMatch(/serial\.test\.ts/);
    expect(said[0]!.inside?.stack).toMatch(/serial\.test\.ts/);
    release();
    await outer;
    expect(await inner).toBe('inner');
  });

  it('says nothing of one asked inside a step that ended before STUCK_MS, nor of one asked from a timer it set going', async () => {
    vi.useFakeTimers();
    const said: SlowStep[] = [];
    const serial = serialQueue({ slowMs: 60_000, said: (s) => said.push(s) });
    const asked: Promise<unknown>[] = [];
    await serial(async () => {
      asked.push(serial(async () => 'after'));
      setTimeout(() => asked.push(serial(async () => 'from a timer')), STUCK_MS / 2);
    });
    await vi.advanceTimersByTimeAsync(3 * STUCK_MS);
    expect(await Promise.all(asked)).toEqual(['after', 'from a timer']);
    expect(said).toEqual([]);
  });
});
