import { describe, expect, it } from 'vitest';
import { backupKindOn, changeBackups, changeYou, dismissChange, mergeYouFile, readBackups, readDismissed, readYou, stepYou } from '../src/you.js';

describe('your settings’ file (0205)', () => {
  it('takes a change made earlier only over what was set before it, step by step (1092, 1093)', () => {
    const editor = (smartPunctuation: boolean, formatBar: boolean) => ({ features: { editor: { smartPunctuation, formatBar } } });
    const t = changeYou(changeYou('', { ...editor(true, true), name: 'Ada', color: '#e5484d', shortcuts: { bold: 'Mod-b', find: 'Mod-f' } }, 1000), { ...editor(true, false), color: '#30a46c', shortcuts: { bold: 'Mod-Shift-b', find: 'Mod-f' } }, 3000);
    // Made at 2000: the name and smart punctuation, set at 1000, are changed; the colour and the bar, set at 3000, stay.
    // Of the shortcuts, set at 3000, the one changed then stays, and one it left as it was is changed.
    const late = [
      { path: ['features', 'editor', 'smartPunctuation'], was: true, now: false }, { path: ['features', 'editor', 'formatBar'], was: true },
      { path: ['name'], was: 'Ada', now: 'Ada L.' }, { path: ['color'], was: '#e5484d', now: '#0090ff' },
      { path: ['featuresIn', 'w1w1w1w1', 'editor', 'formatBar'], now: null },
      { path: ['shortcuts', 'bold'], was: 'Mod-b', now: 'Mod-u' }, { path: ['shortcuts', 'find'], was: 'Mod-f', now: 'Mod-g' },
    ];
    const after = stepYou(t, late, 2000, true);
    expect(readYou(after)).toEqual({ name: 'Ada L.', color: '#30a46c', ...editor(false, false), featuresIn: { w1w1w1w1: { editor: { formatBar: null } } }, shortcuts: { bold: 'Mod-Shift-b', find: 'Mod-g' } });
    // The same again changes nothing.
    expect(stepYou(after, late, 2000, true)).toBe(after);
    // Made now: all of it, whatever a computer whose clock is ahead dated.
    expect(readYou(stepYou(t, late, 2500))).toMatchObject({ color: '#0090ff', shortcuts: { bold: 'Mod-u' } });
  });

  it('takes a change made earlier where nobody changed its place, though it is dated later by a clock ahead (1110)', () => {
    const ahead = changeYou('', { name: 'Ada', features: { editor: { formatBar: true } } }, 9000);
    const late = [{ path: ['name'], was: 'Ada', now: 'Ada L.' }, { path: ['features', 'editor', 'formatBar'], was: true, now: false }];
    const after = stepYou(ahead, late, 2000, true);
    expect(readYou(after)).toEqual({ name: 'Ada L.', features: { editor: { formatBar: false } } });
    expect(stepYou(after, late, 2000, true)).toBe(after);
  });

  it('refuses a component’s settings too large to keep, rather than leave them out unsaid (1093)', () => {
    expect(() => stepYou('', [{ path: ['features', 'words', 'notes'], now: 'x'.repeat(70_000) }], 1000)).toThrow(/“words” are too large/);
  });

  it('keeps each setting with when it was set, checked to be of its kind', () => {
    const t = changeYou('', { name: 'Ada', color: '#E5484D', editorsOff: ['rmarkdown', 'rmarkdown', 3], email: 7 }, 1000);
    expect(readYou(t)).toEqual({ name: 'Ada', color: '#e5484d', editorsOff: ['rmarkdown'] });
    expect(JSON.parse(t)).toMatchObject({ name: { value: 'Ada', at: 1000 } });
    expect(readYou(changeYou(t, { color: 'red' }, 2000)).color).toBe('#e5484d');
  });

  it('keeps names for keys no device names, each a key and a name, the rest passed over (0454)', () => {
    const key = 'ab'.repeat(32);
    const t = changeYou('', { keyNames: { [key]: 'Chrome on Windows, on Field server', short: 'x', ['cd'.repeat(32)]: '', ['ef'.repeat(32)]: 7 } }, 1000);
    expect(readYou(t).keyNames).toEqual({ [key]: 'Chrome on Windows, on Field server' });
  });

  it('keeps which server each browser signs in through, a key and a key, the rest passed over (0533)', () => {
    const [browser, serverDevice] = ['ab'.repeat(32), 'cd'.repeat(32)];
    const t = changeYou('', { browserServers: { [browser]: serverDevice, short: serverDevice, ['ef'.repeat(32)]: 'x', ['01'.repeat(32)]: 7 } }, 1000);
    expect(readYou(t).browserServers).toEqual({ [browser]: serverDevice });
  });

  it('keeps the theme you chose, a theme as theme-kit checks one, or the app’s own (0471, step 5)', () => {
    const t = changeYou('', { theme: { from: 'own', id: 'own-ab12', theme: { label: 'Night', dark: { bg: '#101010' } }, extra: 1 } }, 1000);
    expect(readYou(t).theme).toEqual({ from: 'own', id: 'own-ab12', theme: { label: 'Night', dark: { bg: '#101010' } } });
    expect(readYou(changeYou(t, { theme: { from: 'app' } }, 2000)).theme).toEqual({ from: 'app' });
    for (const wrong of [{ from: 'own', id: 'x', theme: { label: 3 } }, { from: 'elsewhere', id: 'x', theme: { label: 'A' } }, { from: 'host', id: '', theme: { label: 'A' } }, 'night']) {
      expect(readYou(changeYou(t, { theme: wrong }, 3000)).theme).toEqual(readYou(t).theme);
    }
  });

  it('keeps the workspaces’ order as ids, each once, and passes over what is not one (0463)', () => {
    const t = changeYou('', { workspaceOrder: ['b2', 'a1', 7, '', 'b2', 'notes'] }, 1000);
    expect(readYou(t).workspaceOrder).toEqual(['b2', 'a1', 'notes']);
    expect(readYou(changeYou(t, { workspaceOrder: [] }, 2000)).workspaceOrder).toEqual([]);
    expect(readYou(changeYou(t, { workspaceOrder: { 1: 'a' } }, 2000)).workspaceOrder).toEqual(['b2', 'a1', 'notes']);
  });

  it('keeps the workspaces hidden from the menu the same way (0880)', () => {
    const t = changeYou('', { workspaceHidden: ['b2', 7, '', 'b2', 'notes'] }, 1000);
    expect(readYou(t).workspaceHidden).toEqual(['b2', 'notes']);
    expect(readYou(changeYou(t, { workspaceHidden: [] }, 2000)).workspaceHidden).toEqual([]);
    expect(readYou(changeYou(t, { workspaceHidden: 'b2' }, 2000)).workspaceHidden).toEqual(['b2', 'notes']);
  });

  it('reads nothing from what is not its file, and passes over entries that are not settings', () => {
    expect(readYou('not json')).toEqual({});
    expect(readYou('[1]')).toEqual({});
    expect(readYou('{"name": "Ada", "color": {"value": "#000000"}, "email": {"value": "a@b", "at": 1}}')).toEqual({ email: 'a@b' });
  });

  it('fills only what it does not have yet, when filling', () => {
    const t = changeYou('', { name: 'Ada' }, 1000);
    expect(readYou(changeYou(t, { name: 'Other', color: '#30a46c' }, 2000, { fill: true }))).toEqual({ name: 'Ada', color: '#30a46c' });
  });

  it('dates a change after what it replaces, whatever this computer’s clock says', () => {
    const t = changeYou('', { name: 'Ada' }, 5000);
    const u = changeYou(t, { name: 'Ada L.' }, 10);
    expect(JSON.parse(u).name).toEqual({ value: 'Ada L.', at: 5001 });
  });

  it('merges by setting, the later change winning, whichever side it is on, the same both ways', () => {
    const base = changeYou('', { name: 'Ada', color: '#e5484d' }, 1000);
    const here = changeYou(base, { color: '#30a46c' }, 3000);
    const there = changeYou(base, { color: '#0090ff', editorsOff: ['text'] }, 2000);
    const one = mergeYouFile(base, here, there);
    expect(one.conflicts).toBe(0);
    expect(readYou(one.text)).toEqual({ name: 'Ada', color: '#30a46c', editorsOff: ['text'] });
    expect(mergeYouFile(base, there, here).text).toBe(one.text);
  });

  it('takes the same value for a tie in time on every device', () => {
    const a = changeYou('', { color: '#30a46c' }, 1000);
    const b = changeYou('', { color: '#0090ff' }, 1000);
    expect(mergeYouFile('', a, b).text).toBe(mergeYouFile('', b, a).text);
  });

  it('keeps each feature’s settings for you apart, merged apart, taken away by null (part 4)', () => {
    const base = changeYou('', { features: { words: { target: 500 }, 'acme.cloud': { size: 2 } } }, 1000);
    expect(readYou(base).features).toEqual({ words: { target: 500 }, 'acme.cloud': { size: 2 } });
    // Changed on two computers apart: each feature its own setting, so neither change is lost.
    const here = changeYou(base, { features: { words: { target: 800 } } }, 2000);
    const there = changeYou(base, { features: { 'acme.cloud': { size: 3 } } }, 3000);
    expect(readYou(mergeYouFile(base, here, there).text).features).toEqual({ words: { target: 800 }, 'acme.cloud': { size: 3 } });
    // Taken away: kept as such, so the later of a change and a taking away wins.
    const gone = changeYou(base, { features: { words: null } }, 4000);
    expect(readYou(gone).features).toEqual({ 'acme.cloud': { size: 2 } });
    expect(readYou(mergeYouFile(base, gone, here).text).features?.words).toBeUndefined();
    // Not a feature's id, not an object, or too large: passed over.
    const odd = changeYou('', { features: { 'Not An Id': { a: 1 }, words: [1] as unknown as Record<string, unknown>, big: { s: 'x'.repeat(70_000) } } }, 1);
    expect(readYou(odd).features).toBeUndefined();
  });

  it('keeps a feature’s settings set otherwise in a workspace, each in each workspace apart, given up by null (0669)', () => {
    const base = changeYou('', { features: { editor: { smartPunctuation: false } }, featuresIn: { 'ws:1': { editor: { smartPunctuation: null } }, 'ws/2': { editor: { formatBarFades: false } } } }, 1000);
    // A null in it (taken away there) kept; a workspace's key with a colon or slash in it kept as it is.
    expect(readYou(base).featuresIn).toEqual({ 'ws:1': { editor: { smartPunctuation: null } }, 'ws/2': { editor: { formatBarFades: false } } });
    // Changed in two workspaces on two computers apart: neither lost.
    const here = changeYou(base, { featuresIn: { 'ws:1': { editor: { smartPunctuation: null, formatBarFades: false } } } }, 2000);
    const there = changeYou(base, { featuresIn: { 'ws/2': { editor: null } } }, 3000);
    expect(readYou(mergeYouFile(base, here, there).text).featuresIn).toEqual({ 'ws:1': { editor: { smartPunctuation: null, formatBarFades: false } } });
    // Given up everywhere: none.
    expect(readYou(changeYou(there, { featuresIn: { 'ws:1': { editor: {} } } }, 4000)).featuresIn).toBeUndefined();
    // Not a feature's id, a workspace's key too long, or too large: passed over.
    const odd = changeYou('', { featuresIn: { w: { 'Not An Id': { a: 1 }, big: { s: 'x'.repeat(70_000) } }, ['x'.repeat(201)]: { editor: { a: 1 } } } }, 1);
    expect(readYou(odd).featuresIn).toBeUndefined();
    // Filling in leaves one set as it is.
    expect(readYou(changeYou(base, { featuresIn: { 'ws:1': { editor: { a: 1 } } } }, 5000, { fill: true })).featuresIn?.['ws:1']).toEqual({ editor: { smartPunctuation: null } });
  });

  it('merges a feature’s settings key by key: two computers changing two keys apart lose neither (0379)', () => {
    const base = changeYou('', { features: { files: { a: ['x'], b: ['y'] } } }, 1000);
    // Each computer sets the feature's settings whole, as ctx.you does, with the other's change not yet come.
    const here = changeYou(base, { features: { files: { a: ['x', 'z'], b: ['y'] } } }, 2000);
    const there = changeYou(base, { features: { files: { a: ['x'] } } }, 3000);
    const merged = mergeYouFile(base, here, there).text;
    expect(readYou(merged).features?.files).toEqual({ a: ['x', 'z'] });
    expect(mergeYouFile(base, there, here).text).toBe(merged);
    // The same key changed on both: the later.
    const later = changeYou(base, { features: { files: { a: ['w'], b: ['y'] } } }, 4000);
    expect(readYou(mergeYouFile(base, here, later).text).features?.files).toEqual({ a: ['w'], b: ['y'] });
    // Only what changed is dated anew.
    expect(JSON.parse(here)['feature:files:b'].at).toBe(1000);
    // Filling in leaves a feature that has settings as it is.
    expect(readYou(changeYou(here, { features: { files: { c: [] } } }, 5000, { fill: true })).features?.files).toEqual({ a: ['x', 'z'], b: ['y'] });
  });

  it('reads a feature’s settings kept whole before (0379), each key changed since the later', () => {
    const before = JSON.stringify({ 'feature:words': { value: { target: 500, days: 3 }, at: 1000 } });
    expect(readYou(before).features).toEqual({ words: { target: 500, days: 3 } });
    const changed = changeYou(before, { features: { words: { target: 800, days: 3 } } }, 900);
    expect(JSON.parse(changed)['feature:words:target'].at).toBe(1001);
    expect(JSON.parse(changed)['feature:words:days']).toBeUndefined();
    expect(readYou(changed).features).toEqual({ words: { target: 800, days: 3 } });
    // The whole set again later (by a Kuraa from before): it is the later for every key.
    const again = JSON.stringify({ ...JSON.parse(changed), 'feature:words': { value: { target: 600 }, at: 2000 } });
    expect(readYou(again).features).toEqual({ words: { target: 600 } });
    // All taken away.
    expect(readYou(changeYou(changed, { features: { words: null } }, 3000)).features).toBeUndefined();
  });

  it('keeps settings of kinds it does not know (a newer Kuraa’s), merged the same way', () => {
    const newer = JSON.stringify({ layout: { value: 'wide', at: 5 } });
    const merged = mergeYouFile('', newer, changeYou('', { name: 'Ada' }, 1));
    expect(JSON.parse(merged.text)).toMatchObject({ layout: { value: 'wide', at: 5 }, name: { value: 'Ada', at: 1 } });
    expect(JSON.parse(changeYou(newer, { name: 'Ada' }, 1))).toHaveProperty('layout');
  });
});

describe('lines of Health you dismissed (1157)', () => {
  it('are kept for each workspace, and two devices’ dismissed at once are both kept', () => {
    const [ws, other] = ['ab'.repeat(16), 'cd'.repeat(16)];
    const [a, b] = ['1'.repeat(64), '2'.repeat(64)];
    const mac = dismissChange('', ws, a, 1);
    const phone = dismissChange(dismissChange('', ws, b, 1), other, a, 1);
    const both = mergeYouFile('', mac, phone).text;
    expect(readDismissed(both, ws).sort()).toEqual([a, b]);
    expect(readDismissed(both, other)).toEqual([a]);
    // Again, or not a change's ID: as it was.
    expect(dismissChange(both, ws, a, 9)).toBe(both);
    expect(dismissChange(both, ws, '../x', 9)).toBe(both);
  });
});

describe('your backups (0422)', () => {
  const ws = 'ab'.repeat(16);
  it('keep which repository Kuraa made, by its site and the id it gave (0544); one not as they look, left out', () => {
    const text = changeBackups('', [
      { workspace: ws, name: 'online-ada-notes', backup: { kind: 'sync-git.git', url: 'https://github.com/ada/notes.git', made: { site: 'github.com', id: '4242' } } },
      { workspace: ws, name: 'online-ada-pasted', backup: { kind: 'sync-git.git', url: 'https://github.com/ada/pasted.git' } },
      { workspace: ws, name: 'online-ada-odd', backup: { kind: 'sync-git.git', url: 'https://github.com/ada/odd.git', made: { site: 'github.com/x', id: '../1' } } },
    ], 1);
    expect(readBackups(text)).toEqual([
      { workspace: ws, name: 'online-ada-notes', kind: 'sync-git.git', url: 'https://github.com/ada/notes.git', made: { site: 'github.com', id: '4242' } },
      { workspace: ws, name: 'online-ada-odd', kind: 'sync-git.git', url: 'https://github.com/ada/odd.git' },
      { workspace: ws, name: 'online-ada-pasted', kind: 'sync-git.git', url: 'https://github.com/ada/pasted.git' },
    ]);
  });

  it('of a component from elsewhere (acme.words) are kept, and not copied from where you turned it off (1000 K1)', () => {
    const text = changeBackups('', [{ workspace: ws, name: 'words', backup: { kind: 'acme.words.git', url: 'https://example.org/words.git' } }], 1);
    expect(readBackups(text).map((b) => b.kind)).toEqual(['acme.words.git']);
    const on = backupKindOn({ person: { 'acme.words': false, acme: true } });
    expect([on('acme.words.git'), on('sync-git.git')]).toEqual([false, true]);
    expect(backupKindOn({ person: { 'sync-git': false } })('sync-git.git')).toBe(false);
  });

  it('are copied from as the page reads your switch (1000 R7): its manifest’s default, the server’s word, one it is listed with', () => {
    const features = [{ id: 'acme.words', onByDefault: false }, { id: 'sync-git', onByDefault: true }, { id: 'acme.more', listedWith: 'sync-git' }];
    // Never switched: as its manifest says, where it is here; on, where it is not (nothing here says otherwise).
    expect(['acme.words.git', 'sync-git.git', 'other.git'].map(backupKindOn({ person: {} }, features))).toEqual([false, true, true]);
    // Switched as the feature it is listed with (0667).
    expect(backupKindOn({ person: { 'sync-git': false } }, features)('acme.more.git')).toBe(false);
    // The server keeping your identity fixing it, over your own switch (0699).
    expect(backupKindOn({ person: { 'sync-git': true }, server: { 'sync-git': { on: false, fixed: true } } }, features)('sync-git.git')).toBe(false);
  });
});
