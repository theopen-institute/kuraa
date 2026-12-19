// How far a first copy has come (0925): what its fetches bring of what there is, each thing counted once by its id,
// however many devices it comes from, and for how long nothing has come.
import { describe, expect, it } from 'vitest';
import { CopyProgress } from '../src/peers/copyProgress.js';

describe('a first copy counted as it comes (0925)', () => {
  it('count what is here of what there is, each once, and how long nothing has come', () => {
    let now = 1_000;
    const p = new CopyProgress(() => now);
    expect(p.count()).toBeNull();
    now = 50_000;
    // Quiet counted from when there was first something to fetch.
    p.expect('a', 100);
    p.expect('b', 300, 300);
    expect(p.count()).toEqual({ came: 300, of: 400, quiet: 0 });
    now += 10_000;
    p.got('a', 40);
    // Said again, by another fetch from another device: neither more of it nor less of what came.
    p.expect('a', 100);
    p.got('a', 20);
    expect(p.count()).toEqual({ came: 340, of: 400, quiet: 0 });
    now += 31_000;
    expect(p.count()!.quiet).toBe(31_000);
    p.done('a');
    expect(p.count()).toEqual({ came: 400, of: 400, quiet: 0 });
    // Nothing more than all of it.
    p.got('a', 500);
    expect(p.count()!.came).toBe(400);
  });

  it('count a pack asked again from none, and one not kept neither as come nor as there', () => {
    const p = new CopyProgress(() => 0);
    p.expect('pack:1', 1000);
    p.got('pack:1', 600);
    p.expect('pack:1', 900, 0, true);
    expect(p.count()).toMatchObject({ came: 0, of: 900 });
    p.got('pack:1', 300);
    p.expect('blob', 100, 100);
    p.drop('pack:1');
    expect(p.count()).toMatchObject({ came: 100, of: 100 });
    p.clear();
    expect(p.count()).toBeNull();
  });
});
