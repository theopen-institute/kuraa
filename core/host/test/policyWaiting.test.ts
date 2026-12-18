// Work held back for policy operations this device lacks, bounded (0899, R2: policyWaiting.ts): the wait counted only
// from the first time some device was connected to ask, given up on past the limit, and what Health is told meanwhile.
import { describe, expect, it } from 'vitest';
import { PolicyWaiting } from '../src/peers/policyWaiting.js';

const OP = 'ab'.repeat(32);
const OTHER = 'cd'.repeat(32);

describe('work waiting for the policy (0899, R2)', () => {
  it('is noted with whose and since when, said once, and ends when the work comes in', () => {
    const w = new PolicyWaiting(1000);
    expect(w.waiting('dev/main', 'main', 'dev', [OP], true, 10)).toEqual({ first: true, gaveUp: [] });
    expect(w.waiting('dev/main', 'main', 'dev', [OP], true, 20)).toEqual({ first: false, gaveUp: [] });
    expect(w.list()).toEqual([{ what: 'main', from: 'dev', ops: [OP], since: 10 }]);
    expect(w.devices()).toEqual(['dev']);
    w.done('dev/main');
    expect(w.list()).toEqual([]);
    expect(w.givenUp.size).toBe(0);
  });

  it('counts the wait only from the first time a device was there to ask', () => {
    const w = new PolicyWaiting(1000);
    // Alone: nothing can come, so nothing is counted, however long.
    w.waiting('dev/main', 'main', 'dev', [OP], false, 0);
    expect(w.list()[0]!.since).toBeNull();
    expect(w.waiting('dev/main', 'main', 'dev', [OP], false, 5000).gaveUp).toEqual([]);
    // A device connected and asked: counted from now.
    w.waiting('dev/main', 'main', 'dev', [OP], true, 6000);
    expect(w.list()[0]!.since).toBe(6000);
    expect(w.waiting('dev/main', 'main', 'dev', [OP], true, 6500).gaveUp).toEqual([]);
  });

  it('gives the operations up past the limit, so the work is judged without them, and not again', () => {
    const w = new PolicyWaiting(1000);
    w.waiting('dev/main', 'main', 'dev', [OP], true, 0);
    expect(w.waiting('dev/main', 'main', 'dev', [OP, OTHER], true, 1000)).toEqual({ first: false, gaveUp: [OP, OTHER] });
    expect([...w.givenUp]).toEqual([OP, OTHER]);
    expect(w.has('dev/main')).toBe(false);
    // Another piece of work naming the same operation: judged at once by the caller (givenUp is known), never waited on.
    expect(w.waiting('dev/notes', 'notes', 'dev', [OP], true, 1001).gaveUp).toEqual([]);
    expect(w.list()).toHaveLength(1);
  });

  it('does not give up while no device is there to ask, even past the limit', () => {
    const w = new PolicyWaiting(1000);
    w.waiting('dev/main', 'main', 'dev', [OP], true, 0);
    expect(w.waiting('dev/main', 'main', 'dev', [OP], false, 5000).gaveUp).toEqual([]);
    expect(w.givenUp.size).toBe(0);
  });
});
