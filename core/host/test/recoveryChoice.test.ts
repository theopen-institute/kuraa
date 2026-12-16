// Which keys a recovery keeps (0708): only those it is told to, by default those vouched for by an identity key known to
// be the person's; never every key the workspaces know, which may hold whoever had the identity's key's own.
import { describe, expect, it } from 'vitest';
import { chooseKeys, keysToKeep } from '../src/recoveryChoice.js';

const [phone, laptop, theirs, gone] = ['aa', 'bb', 'cc', 'dd'].map((c) => c.repeat(32)) as [string, string, string, string];
const [k0, stolen] = ['11', '22'].map((c) => c.repeat(32)) as [string, string];

describe('a recovery’s choice of keys', () => {
  // The identity's first key (k0) vouched for the phone and laptop; whoever took it moved it to `stolen` and vouched
  // for a key of their own; the laptop was revoked by it.
  const choice = chooseKeys({
    counting: [phone, theirs],
    vouches: [{ key: phone, by: k0 }, { key: laptop, by: k0 }, { key: theirs, by: stolen }, { key: gone, by: k0 }],
    trusted: new Set([k0]),
    revoked: [gone],
  });

  it('offers every key vouched for along the log, and suggests only those a known key vouched for that count now', () => {
    expect(choice.keys.sort()).toEqual([phone, laptop, theirs].sort());
    expect(choice.suggested).toEqual([phone]);
  });

  it('keeps those suggested where nothing is asked, never every key offered', () => {
    expect(keysToKeep(choice)).toEqual([phone]);
  });

  it('keeps those asked for among those offered, and none that is not', () => {
    expect(keysToKeep(choice, [phone, laptop]).sort()).toEqual([phone, laptop].sort());
    expect(keysToKeep(choice, [phone, gone, 'ee'.repeat(32)])).toEqual([phone]);
    expect(keysToKeep(choice, [])).toEqual([]);
  });
});
