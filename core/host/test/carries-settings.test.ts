// The carries of your settings that move one of them: a deletion as before 0.37 said under a key of its own (1000 B10);
// whether the formatting bar is shown, among the text editor's settings for you (1000 M5).
// Each on the store as it was, carried twice, the second time nothing; what was set since left as it is.
import { afterEach, describe, expect, it } from 'vitest';
import { randomBytes } from 'node:crypto';
import deletionsApart from '../src/carries/deletions-apart.js';
import formatBarTheEditors from '../src/carries/format-bar-the-editors.js';
import type { AnyCarry, SettingsStore } from '../src/carries/carry.js';
import { carrySettings, forgetCarried } from '../src/carries/run.js';
import type { Host } from '../src/host.js';
import { seal } from '../src/sealing.js';
import { deletedHeld } from '../src/yourWorkspaces.js';
import { changeWorkspaces, changeYou, entriesText, mergeYouFile, readEntries, readWorkspaces, readYou, withLater, workspaceSetting } from '../src/you.js';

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

describe('the formatting bar among the editor’s settings (format-bar-the-editors, 1000 M5)', () => {
  /** Your settings as a Kuraa before 0.37 kept them: the bar chosen at `at`, over `text`. */
  const chosen = (value: boolean, at: number, text = '') => entriesText({ ...readEntries(text), formatBar: { value, at } });
  const editor = (text: string) => readYou(text).features?.editor;

  it('is moved as it was chosen, beside the editor’s others, once', async () => {
    const { s, run } = store(chosen(false, 2000, changeYou('', { features: { editor: { smartPunctuation: false } } }, 1000)));
    expect(await run(formatBarTheEditors)).toMatchObject([{ id: 'format-bar-the-editors', carried: true }]);
    expect(editor(s.text)).toEqual({ smartPunctuation: false, formatBar: false });
    expect(readEntries(s.text)['feature:editor:formatBar']!.at).toBe(2000);
    expect(await run(formatBarTheEditors)).toEqual([]);
    expect(s.writes).toBe(1);
  });

  it('is the later of the two where both are there, whichever computer carried', async () => {
    // Shown again on an updated computer (taken away: shown) after it was hidden on one not updated yet: shown.
    const hidden = chosen(false, 2000);
    const shown = changeYou(changeYou('', { features: { editor: { formatBar: false } } }, 1000), { features: { editor: null } }, 3000);
    const later = store(mergeYouFile('', hidden, shown).text);
    expect(await later.run(formatBarTheEditors)).toEqual([]);
    expect(editor(later.s.text)).toBeUndefined();
    // Hidden there since: hidden, the same carried on two computers.
    const both = mergeYouFile('', chosen(false, 4000), shown).text;
    const [a, b] = [store(both), store(both)];
    await a.run(formatBarTheEditors);
    await b.run(formatBarTheEditors);
    expect(editor(a.s.text)).toEqual({ formatBar: false });
    expect(mergeYouFile(both, a.s.text, b.s.text).text).toBe(a.s.text);
  });

  it('is not hidden by the editor’s settings kept whole, as before 0379, nor taken where this computer does not take it', async () => {
    const whole = entriesText({ 'feature:editor': { value: { smartPunctuation: false }, at: 5000 }, formatBar: { value: false, at: 2000 } });
    const { s, run } = store(whole);
    await run(formatBarTheEditors);
    expect(editor(s.text)).toEqual({ smartPunctuation: false, formatBar: false });
    expect(await store(whole, null, () => '').run(formatBarTheEditors)).toEqual([]);
  });
});
