// What any beginning of the log does to what was made beside it and not yet placed (1051).
import { afterEach, describe, expect, it } from 'vitest';
import { clean, found, grant, letIn, meet, role, someone, type Dev } from './policySim.js';

afterEach(clean);

const all = async (devices: Dev[], rounds = 4) => {
  for (let i = 0; i < rounds; i++) {
    for (const a of devices) for (const b of devices) await meet(a, b);
    for (const d of devices) await d.cp.writeNow().catch(() => null);
  }
};

describe('a beginning of the log, and what was not placed yet', () => {
  // Not made again by itself (1051, weighed): the link it came by ended with the log, and three devices would each
  // have to make their part anew. It is said where it was made, and made again by hand.
  it('someone let in by an admin, not yet confirmed as the log is tidied, is not in after it; said to the admin’s device and to theirs', async () => {
    const [ada, bo, dee] = [someone('Ada'), someone('Bo'), someone('Dee')];
    const laptop = await found(ada);
    await laptop.cp.writeNow();
    const bos = (await letIn(laptop, bo))!;
    await grant(laptop, bo, 'admin');
    await laptop.cp.writeNow();
    await all([laptop, bos], 2);
    // The laptop is away as Bo lets Dee in; it tidies the log before it hears.
    const dees = (await letIn(bos, dee))!;
    expect(await role(bos, dee)).toBe('member');
    const begun = await laptop.cp.beginAgain();
    await all([laptop, bos, dees]);
    for (const d of [laptop, bos, dees]) {
      expect(await d.id.pin(), d.label).toBe(begun);
      expect(await role(d, dee), d.label).toBeNull();
    }
    expect(await bos.id.begunSaid()).toMatchObject({ begun: { mine: 1 } });
    expect(await dees.id.begunSaid()).toMatchObject({ begun: { mine: 1 } });
    // Let in again, they are in.
    const again = (await letIn(bos, dee))!;
    await all([laptop, bos, again]);
    expect(await role(laptop, dee)).toBe('member');
  });
});
