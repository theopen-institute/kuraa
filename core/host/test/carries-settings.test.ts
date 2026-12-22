// The carries of your settings that move one of them (1000 B10): a deletion as before 0.37 said under a key of its own.
// Each on the store as it was, carried twice, the second time nothing; what was set since left as it is.
import { afterEach, describe, expect, it } from 'vitest';
import { randomBytes } from 'node:crypto';
import deletionsApart from '../src/carries/deletions-apart.js';
import type { AnyCarry, SettingsStore } from '../src/carries/carry.js';
import { carrySettings, forgetCarried } from '../src/carries/run.js';
import type { Host } from '../src/host.js';
import { seal } from '../src/sealing.js';
import { deletedHeld } from '../src/yourWorkspaces.js';
import { changeWorkspaces, readEntries, readWorkspaces, withLater, workspaceSetting } from '../src/you.js';

afterEach(() => forgetCarried());

/** Your settings in memory, as their keeper gives them to a carry: `taken` is what of the file this computer takes (all, unless said). */
function store(text: string, keys: Buffer[] | null = null, taken: (file: string) => string = (t) => t) {
  const s = { text, writes: 0 };
  const given: SettingsStore = {
    file: async () => s.text,
    taken: async () => taken(s.text),
    keys: async () => keys,
    set: async (settings) => {
      s.writes++;
      s.text = withLater(s.text, settings);
    },
  };
  return { s, run: (c: AnyCarry) => carrySettings({ dir: '/you', host: {} as Host, log: () => undefined, server: false, store: given }, [c]) };
}

describe('a deletion said apart (deletions-apart, 1000 B10)', () => {
  const ID = 'a1'.repeat(16);
  const key = randomBytes(32);
  const before = changeWorkspaces('', { workspaces: { [ID]: seal(key, { deleted: 2000 }, workspaceSetting(ID)) } }, 2000);

  it('is dated as it was, once; not without the settings key, nor one this computer does not take', async () => {
    const waits = store(before);
    expect(await waits.run(deletionsApart)).toEqual([]);
    const untaken = store(before, [key], () => '');
    expect(await untaken.run(deletionsApart)).toEqual([]);

    const { s, run } = store(before, [key]);
    expect(await run(deletionsApart)).toMatchObject([{ id: 'deletions-apart', carried: true }]);
    expect(readEntries(s.text)[`deleted:${ID}`]!.at).toBe(2000);
    expect(deletedHeld(key, readWorkspaces(s.text), [ID])).toEqual([ID]);
    expect(await run(deletionsApart)).toEqual([]);
    expect(s.writes).toBe(1);
  });

  it('is not asked for where the store is not given (as its peer layer starts)', async () => {
    expect(await carrySettings({ dir: '/you', host: {} as Host, log: () => undefined, server: false }, [deletionsApart])).toEqual([]);
  });
});
