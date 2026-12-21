import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HostApi } from '../src/hostApi.js';
import { startMark, tellStart } from '../src/startMarks.js';

/** A host that takes the start, each told in `told`. */
function host() {
  const told: Record<string, number>[] = [];
  const api = { started: async (_origin: number, marks: Record<string, number>) => void told.push(marks) } as unknown as HostApi;
  return { api, told };
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('the page tells its host how its start went (0981), once its first screen is answered (0986)', () => {
  afterEach(() => {
    performance.clearMarks();
    vi.useRealTimers();
  });

  it('waits, the editor ready, until nothing it asked is on its way, and says so as a step', async () => {
    const { api, told } = host();
    let asking = 2;
    tellStart(() => api, () => asking);
    startMark('editor');
    await wait(400);
    expect(told).toEqual([]);
    asking = 0;
    await wait(400);
    expect(told).toHaveLength(1);
    expect(told[0]!.answered).toBeGreaterThanOrEqual(told[0]!.editor!);
  });

  it('tells what there is, unanswered, once it has waited long enough', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
    const { api, told } = host();
    tellStart(() => api, () => 1);
    startMark('editor');
    await vi.advanceTimersByTimeAsync(5_200);
    expect(told).toHaveLength(1);
    expect(told[0]!.answered).toBeUndefined();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(told).toHaveLength(1);
  });
});
