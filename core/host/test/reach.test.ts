// Finding the workspace's devices again (reach.ts): the network back, they are looked up at once (lookNow), not at
// the schedule's next look, which after a while offline is 8 minutes on.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Reaching, type ReachContext } from '../src/peers/reach.js';

function reaching() {
  const joinPeer = vi.fn();
  const dialKnown = vi.fn(async () => undefined);
  const ctx = {
    swarm: () => ({ joinPeer, leavePeer: vi.fn() }),
    closing: () => false,
    myKey: () => 'a'.repeat(64),
    workspace: () => 'w',
    links: () => new Map(),
    identity: { members: async () => [{ key: 'a'.repeat(64) }, { key: 'b'.repeat(64) }] },
    hints: () => ({ seen: { ['b'.repeat(64)]: Date.now() }, tcp: {} }),
    log: () => undefined,
    dialMs: () => 1000,
    lookupsMs: () => undefined,
    joining: () => false,
    // A member under its own key on the DHT (a server's; a device of the week has others, 0677).
    dhtKeysOf: (k: string) => [k],
    tunnelAfterMs: () => undefined,
    dialKnown,
    sayOnLan: () => undefined,
    live: () => false,
    tunnelTo: () => undefined,
    discoveries: () => new Map(),
    retopic: async () => undefined,
  } as unknown as ReachContext;
  return { r: new Reaching(ctx), joinPeer, dialKnown };
}

describe('Reaching', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('looks the workspace up at once when the network is back, then on the schedule from its start', async () => {
    const { r, joinPeer, dialKnown } = reaching();
    // Offline a while: the schedule at its longest wait.
    r.lookAgain();
    for (const ms of [15_000, 60_000, 120_000, 240_000]) await vi.advanceTimersByTimeAsync(ms * 1.25 + 1000);
    expect(dialKnown).toHaveBeenCalledTimes(4);
    joinPeer.mockClear();
    dialKnown.mockClear();

    r.lookNow();
    await vi.advanceTimersByTimeAsync(0);
    expect(joinPeer).toHaveBeenCalledWith(Buffer.from('b'.repeat(64), 'hex'));
    expect(dialKnown).toHaveBeenCalledTimes(1);
    // The next look is the schedule's first again (15 s, up to a quarter more), not 8 minutes on.
    await vi.advanceTimersByTimeAsync(15_000 * 1.25 + 1000);
    expect(dialKnown).toHaveBeenCalledTimes(2);
    r.close();
  });

  // 1032: a server let a laptop in, the laptop told it to go, and the server looked for it as for a device lost, two
  // seconds on: some 780 times in 22 minutes.
  it('looks for a device that turned this one away less and less often, and for one lost in a moment', async () => {
    const { r, dialKnown } = reaching();
    const refuser = 'b'.repeat(64);
    // Met at each look, and told to go at once.
    dialKnown.mockImplementation(async () => {
      r.lookOn(refuser);
      return undefined;
    });
    r.lookOn(refuser);
    await vi.advanceTimersByTimeAsync(22 * 60_000);
    // 15 s, then 1, 2, 4 and 8 minutes on, each up to a quarter more.
    expect(dialKnown.mock.calls.length).toBeGreaterThanOrEqual(4);
    expect(dialKnown.mock.calls.length).toBeLessThanOrEqual(6);
    // Turned away by it again a day later: from the schedule's start.
    r.stopLooking();
    await vi.advanceTimersByTimeAsync(24 * 3600_000);
    dialKnown.mockReset();
    r.lookOn(refuser);
    await vi.advanceTimersByTimeAsync(15_000 * 1.25 + 1000);
    expect(dialKnown).toHaveBeenCalledTimes(1);
    // Lost, not turned away: in a moment.
    dialKnown.mockClear();
    r.lookSoon(2000);
    await vi.advanceTimersByTimeAsync(3100);
    expect(dialKnown).toHaveBeenCalledTimes(1);
    r.close();
  });
});
