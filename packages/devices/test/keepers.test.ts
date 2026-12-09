// One Kuraa on this computer keeps a thing in step with a device at a time (0580): a scope held by one process in a
// file of Devices' cache folder, renewed at its rounds, taken over once its holder has gone, let go or lapsed.
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { computerKeepers } from '../src/keepers.js';

const MIN = 60_000;
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** Two processes' keepers, by number, in one folder, on one clock; which of them run, the test's. */
function two() {
  const dir = join(mkdtempSync(join(tmpdir(), 'keepers-')), 'keepers');
  dirs.push(dir);
  let t = 1_000_000;
  const running = new Set([101, 202]);
  const make = (pid: number) => computerKeepers(dir, { pid, now: () => t, alive: (p) => running.has(p), leaseMs: 20 * MIN });
  return { dir, a: make(101), b: make(202), later: (ms: number) => void (t += ms), stops: (pid: number) => void running.delete(pid) };
}

describe('one Kuraa on this computer keeps a thing in step at a time (0580)', () => {
  it('gives a scope to the first to ask, and not to another while it holds it; other scopes to either', () => {
    const r = two();
    expect(r.a.mine('workspace:w1')).toBe(true);
    expect(r.b.mine('workspace:w1')).toBe(false);
    expect(r.a.mine('workspace:w1')).toBe(true);
    expect(r.b.mine('workspace:w2')).toBe(true);
    expect(r.a.mine('workspace:w2')).toBe(false);
  });

  it('keeps it while its holder renews it at its rounds, past the lease', () => {
    const r = two();
    r.a.mine('s');
    for (let i = 0; i < 10; i++) {
      r.later(5 * MIN);
      expect(r.a.mine('s')).toBe(true);
      expect(r.b.mine('s')).toBe(false);
    }
  });

  it('is taken over at once when its holder has stopped, or let it go', () => {
    const r = two();
    r.a.mine('s');
    r.stops(101);
    expect(r.b.mine('s')).toBe(true);
    expect(r.a.mine('s')).toBe(false);
    const q = two();
    q.a.mine('s');
    q.a.release();
    expect(readdirSync(q.dir).filter((f) => f.endsWith('.json'))).toEqual([]);
    expect(q.b.mine('s')).toBe(true);
  });

  it('is taken over once its holder has not renewed it for the lease, though it still runs', () => {
    const r = two();
    r.a.mine('s');
    r.later(19 * MIN);
    expect(r.b.mine('s')).toBe(false);
    r.later(2 * MIN);
    expect(r.b.mine('s')).toBe(true);
    expect(r.a.mine('s')).toBe(false);
  });

  it('lets go only what it holds', () => {
    const r = two();
    r.a.mine('s');
    r.stops(101);
    r.b.mine('s');
    r.a.release();
    expect(r.b.mine('s')).toBe(true);
    expect(readdirSync(r.dir).filter((f) => f.endsWith('.json'))).toHaveLength(1);
  });

  it('keeps on its own where what is kept cannot be read or written', () => {
    const base = mkdtempSync(join(tmpdir(), 'keepers-'));
    dirs.push(base);
    // A file where its folder would be: nothing can be kept there.
    const blocked = join(base, 'keepers');
    writeFileSync(blocked, 'not a folder');
    const k = computerKeepers(blocked, { pid: 101 });
    expect(k.mine('s')).toBe(true);
    expect(() => k.release()).not.toThrow();
  });
});
