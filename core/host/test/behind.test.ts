// Since when a device has lacked this device's latest work (0896): from when it first did, and once it is seen to take
// more in, from the oldest head it still lacks; never sooner than before.
import { describe, expect, it } from 'vitest';
import { Behind, type Head } from '../src/peers/behind.js';

/** A device holding this device's heads up to `upTo` (their commits in order), as a server taking work in does. */
function device(order: string[]) {
  let upTo = -1;
  return {
    takeTo: (commit: string) => (upTo = order.indexOf(commit)),
    holdsOne: (h: Head) => Promise.resolve(order.indexOf(h.commit) <= upTo),
    mark: () => String(upTo),
  };
}

describe('since when a device lacks this device’s work', () => {
  it('starts again from the oldest head it lacks once it takes more in, not from when it first lacked any', async () => {
    let now = 1_000;
    const behind = new Behind(() => now);
    const s = device(['a', 'b', 'c', 'd']);
    // Typed at 1000: the server lacks it.
    behind.noteHead({ branch: 'main', commit: 'a' });
    expect(await behind.seen('server', false, s.mark(), 'main', s.holdsOne)).toBe(true);
    expect(behind.since.get('server')).toBe(1_000);
    // Typed again at 2000 and 3000; the server has taken a in by 3000, not b nor c: behind since b.
    now = 2_000;
    behind.noteHead({ branch: 'main', commit: 'b' });
    now = 3_000;
    behind.noteHead({ branch: 'main', commit: 'c' });
    s.takeTo('a');
    expect(await behind.seen('server', false, s.mark(), 'main', s.holdsOne)).toBe(true);
    expect(behind.since.get('server')).toBe(2_000);
    // Seen again having taken nothing more: as it was.
    now = 9_000;
    expect(await behind.seen('server', false, s.mark(), 'main', s.holdsOne)).toBe(false);
    expect(behind.since.get('server')).toBe(2_000);
    // All but the newest, as while someone types: behind since the newest came.
    behind.noteHead({ branch: 'main', commit: 'd' });
    s.takeTo('c');
    expect(await behind.seen('server', false, s.mark(), 'main', s.holdsOne)).toBe(true);
    expect(behind.since.get('server')).toBe(9_000);
    // Holding it all: not behind.
    s.takeTo('d');
    expect(await behind.seen('server', true, s.mark(), 'main', s.holdsOne)).toBe(true);
    expect(behind.since.has('server')).toBe(false);
  });

  it('is never sooner than before: an older head it lacks, kept, does not take it back', async () => {
    let now = 5_000;
    const behind = new Behind(() => now);
    behind.noteHead({ branch: 'main', commit: 'a' });
    await behind.seen('server', false, '0', 'main', () => Promise.resolve(false));
    expect(behind.since.get('server')).toBe(5_000);
    now = 6_000;
    // It moved (another mark), yet lacks even the oldest head kept, seen at 5000: still 5000.
    expect(await behind.seen('server', false, '1', 'main', () => Promise.resolve(false))).toBe(false);
    expect(behind.since.get('server')).toBe(5_000);
  });

  it('forgets a device let go of', async () => {
    const behind = new Behind(() => 1);
    await behind.seen('x', false, '', 'main', () => Promise.resolve(false));
    expect(behind.forget('x')).toBe(true);
    expect(behind.forget('x')).toBe(false);
    expect(behind.since.size).toBe(0);
  });
});
