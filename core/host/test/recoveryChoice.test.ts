// Which keys a recovery keeps (0708): only those it is told to, by default every key that counts for the identity now,
// a device added after the identity moved among them; one vouched for once and counting no more is offered, not kept.
import { describe, expect, it } from 'vitest';
import { chooseKeys, keysToKeep } from '../src/recoveryChoice.js';

const [phone, laptop, tablet, gone] = ['aa', 'bb', 'cc', 'dd'].map((c) => c.repeat(32)) as [string, string, string, string];
const [k0, k1] = ['11', '22'].map((c) => c.repeat(32)) as [string, string];

describe('a recovery’s choice of keys', () => {
  // The identity's first key (k0) vouched for the phone and laptop; moved to k1, it vouched for the tablet. The laptop
  // counts no more (a move did not keep it), and `gone` was revoked.
  const choice = chooseKeys({
    counting: [phone, tablet],
    vouches: [{ key: phone, by: k0 }, { key: laptop, by: k0 }, { key: tablet, by: k1 }, { key: gone, by: k0 }],
    revoked: [gone],
  });

  it('offers every key vouched for along the log, and suggests every one that counts now, whichever key vouched for it', () => {
    expect(choice.keys.sort()).toEqual([phone, laptop, tablet].sort());
    expect(choice.suggested.sort()).toEqual([phone, tablet].sort());
  });

  it('keeps those suggested where nothing is asked, never one that counts no more', () => {
    expect(keysToKeep(choice).sort()).toEqual([phone, tablet].sort());
  });

  it('keeps those asked for among those offered, and none that is not', () => {
    expect(keysToKeep(choice, [phone, laptop]).sort()).toEqual([phone, laptop].sort());
    expect(keysToKeep(choice, [phone, gone, 'ee'.repeat(32)])).toEqual([phone]);
    expect(keysToKeep(choice, [])).toEqual([]);
  });
});
