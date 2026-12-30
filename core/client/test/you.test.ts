import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { nextTick, ref, shallowRef } from 'vue';
import { ApiError, type HubApi, type YouSettings } from '../src/api.js';
import { testShellState, withShellState } from '../src/shellState.js';
import { fillable, useYou, type YouOptions } from '../src/you.js';

/** Your settings in a window whose hub is `hub` (0635: its shared state's). */
const youOn = (hub: HubApi, o: YouOptions) => withShellState(testShellState({ hubApi: shallowRef(hub) }), () => useYou(o));

/** A hub keeping your settings as the host does (0205): `fill` only where none is set; `readOnly`, only read (0582). */
function fakeHub(kept: YouSettings | null, readOnly = false) {
  const calls: { change: YouSettings; fill: boolean }[] = [];
  const state = { kept };
  const hub = {
    you: async () => state.kept,
    changeYou: async (change: YouSettings, fill = false) => {
      if (!state.kept) throw new ApiError(404, 'This host does not have your settings');
      if (readOnly && !fill) throw new ApiError(409, 'pnpm dev only reads your settings');
      calls.push({ change, fill });
      // Components' settings each on its own, as the host keeps them (changeYou): null, none left.
      const { features, ...rest } = change;
      if (!readOnly && features) {
        const now = { ...state.kept.features };
        for (const [id, v] of Object.entries(features)) if (!fill || !now[id]) now[id] = v;
        state.kept.features = Object.fromEntries(Object.entries(now).filter(([, v]) => v !== null));
      }
      if (!readOnly) for (const [k, v] of Object.entries(rest)) if (!fill || (state.kept as Record<string, unknown>)[k] === undefined) (state.kept as Record<string, unknown>)[k] = v;
      return { ...state.kept };
    },
    youAsKept: async (fill?: YouSettings) => {
      try {
        const settings = fill ? await hub.changeYou(fill, true) : await hub.you();
        return settings ? { settings, readOnly } : null;
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) return null;
        throw e;
      }
    },
  };
  return { hub: { yourSettings: hub } as unknown as HubApi, calls, state };
}

const settle = async () => {
  for (let i = 0; i < 5; i++) await nextTick();
  await new Promise((r) => setTimeout(r, 0));
};

describe('your settings in the page (0205)', () => {
  it('fills the store with only what was set here', () => {
    expect(fillable({ name: '', email: 'a@b', color: '#30a46c', editorsOff: [] })).toEqual({ email: 'a@b', color: '#30a46c', editorsOff: [] });
  });

  it('takes the store’s settings, having filled in what it lacked, and sends each change made here', async () => {
    const { hub, calls } = fakeHub({ name: 'Ada', color: '#30a46c' });
    const applied: YouSettings[] = [];
    const you = youOn(hub, { owner: () => true, local: () => ({ name: 'Old', color: '#e5484d', editorsOff: ['text'] }), apply: (s) => applied.push(s) });
    await settle();
    expect(calls[0]).toEqual({ change: { name: 'Old', color: '#e5484d', editorsOff: ['text'] }, fill: true });
    expect(applied.at(-1)).toEqual({ name: 'Ada', color: '#30a46c', editorsOff: ['text'] });
    expect(you.kept.value).toBe(true);
    you.change({ color: '#0090ff' });
    await settle();
    expect(calls.at(-1)).toEqual({ change: { color: '#0090ff' }, fill: false });
  });

  it('applies what another computer changed when it asks again, and only a change', async () => {
    const { hub, state } = fakeHub({ name: 'Ada' });
    const applied: YouSettings[] = [];
    const you = youOn(hub, { owner: () => true, local: () => ({}), apply: (s) => applied.push(s) });
    await settle();
    await you.load();
    expect(applied).toHaveLength(1);
    state.kept = { name: 'Ada', color: '#8e4ec6' };
    await you.load();
    expect(applied.at(-1)).toEqual({ name: 'Ada', color: '#8e4ec6' });
  });

  it('keeps a setting Only on this device: applied over yours, never sent; off again, yours applies (0201, step 2)', async () => {
    const { hub, calls, state } = fakeHub({ name: 'Ada', color: '#30a46c' });
    let page: YouSettings = { name: 'Ada', color: '#30a46c' };
    const you = youOn(hub, { owner: () => true, local: () => page, apply: (s) => (page = s) });
    await settle();
    you.setHere('color', true);
    expect(you.here.value).toEqual({ color: '#30a46c' });
    // Changed here: kept here alone.
    page = { ...page, color: '#e5484d' };
    you.change({ color: '#e5484d', name: 'Ada L.' });
    await settle();
    expect(you.here.value).toEqual({ color: '#e5484d' });
    expect(calls.at(-1)).toEqual({ change: { name: 'Ada L.' }, fill: false });
    // Changed on another computer: this device's colour still wins here, and theirs is told, to be shown beside it (0241).
    state.kept = { ...state.kept, color: '#0090ff' };
    await you.load();
    expect(page.color).toBe('#e5484d');
    expect(you.everywhere.value.color).toBe('#0090ff');
    expect(you.everywhere.value.name).toBe('Ada L.');
    // Off: yours applies again.
    you.setHere('color', false);
    expect(page.color).toBe('#0090ff');
    expect(you.here.value).toEqual({});
  });

  it('fills the store with nothing that is this device’s alone', async () => {
    const { hub, calls } = fakeHub({});
    let page: YouSettings = { color: '#e5484d' };
    const you = youOn(hub, { owner: () => true, local: () => page, apply: () => undefined });
    await settle();
    you.setHere('color', true);
    page = { color: '#e5484d', name: 'Ada' };
    // Asked again with what this browser has (as after the hub changed): the colour is this device's alone.
    await you.load(true);
    expect(calls.at(-1)).toEqual({ change: { name: 'Ada' }, fill: true });
  });

  it('keeps each feature’s settings for you with yours, telling it when another computer changed them (part 4)', async () => {
    const { hub, calls, state } = fakeHub({ name: 'Ada', features: { words: { target: 500 } } });
    const you = youOn(hub, { owner: () => true, local: () => ({}), apply: () => undefined });
    await settle();
    expect(you.featureSettings('words')).toEqual({ target: 500 });
    const heard: string[] = [];
    you.onFeatureSettings((id) => heard.push(id));
    you.setFeatureSettings('words', { target: 800 });
    await settle();
    expect(calls.at(-1)).toEqual({ change: { features: { words: { target: 800 } } }, fill: false });
    expect(you.featureSettings('words')).toEqual({ target: 800 });
    expect(heard).toEqual(['words']);
    // Changed on another computer: the feature is told; a feature not changed is not.
    state.kept = { ...state.kept, features: { words: { target: 900 }, other: { a: 1 } } };
    await you.load();
    expect(heard).toEqual(['words', 'words', 'other']);
    expect(you.featureSettings('words')).toEqual({ target: 900 });
  });

  it('reads a feature’s settings as the hub last kept them until it answers again, then as it does (0857)', async () => {
    // A browser's storage, for this test alone.
    const kept = new Map<string, string>();
    const storage = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
    Object.assign(globalThis, { localStorage: storage });
    onTestFinished(() => void Reflect.deleteProperty(globalThis, 'localStorage'));
    // Kept once: the file tree's folders closed in a workspace.
    const first = fakeHub({ name: 'Ada', features: { files: { w1: ['drafts'] } } });
    youOn(first.hub, { owner: () => true, local: () => ({}), apply: () => undefined });
    await settle();

    // The page again, its hub not answering yet: the folders closed as they were kept, not all open.
    let answer: (v: { settings: YouSettings; readOnly: boolean } | null) => void = () => undefined;
    const slow = { yourSettings: { youAsKept: () => new Promise((r) => (answer = r)) } } as unknown as HubApi;
    const you = youOn(slow, { owner: () => true, local: () => ({}), apply: () => undefined });
    await settle();
    expect(you.kept.value).toBe(false);
    expect(you.featureSettings('files')).toEqual({ w1: ['drafts'] });
    const heard: string[] = [];
    you.onFeatureSettings((id) => heard.push(id));

    // It answers as it was: nothing to tell.
    answer({ settings: { name: 'Ada', features: { files: { w1: ['drafts'] } } }, readOnly: false });
    await settle();
    expect(heard).toEqual([]);
    expect(you.featureSettings('files')).toEqual({ w1: ['drafts'] });

    // A hub that keeps none: what was kept last is read no more, and the feature told.
    const again = { yourSettings: { youAsKept: async () => null } } as unknown as HubApi;
    const none = youOn(again, { owner: () => true, local: () => ({}), apply: () => undefined });
    const told: string[] = [];
    none.onFeatureSettings((id) => told.push(id));
    await settle();
    expect(told).toEqual(['files']);
    expect(none.featureSettings('files')).toEqual({});
  });

  it('lays a feature’s settings set otherwise in the open workspace and on this device over yours (0669)', async () => {
    const { hub, calls } = fakeHub({ features: { editor: { smartPunctuation: false } } });
    const ws = ref<string | null>('w1');
    const you = youOn(hub, { owner: () => true, local: () => ({}), apply: () => undefined, workspaceKey: () => ws.value });
    await settle();
    const heard: string[] = [];
    you.onFeatureSettings((id) => heard.push(id));
    // On in w1 (absent, where your default has it off): kept there as taken away, sent.
    you.placeYou('editor', { kind: 'in', workspace: 'w1' }).set(null);
    await settle();
    expect(calls.at(-1)).toEqual({ change: { featuresIn: { w1: { editor: { smartPunctuation: null } } } }, fill: false });
    expect(you.featureSettings('editor')).toEqual({});
    expect(you.featureAt('editor', { kind: 'yours' })).toEqual({ smartPunctuation: false });
    expect(you.featureSet('editor')).toEqual({ here: false, in: ['w1'] });
    // Another workspace opened: the component told, your default there.
    heard.length = 0;
    ws.value = 'w2';
    await settle();
    expect(heard).toEqual(['editor']);
    expect(you.featureSettings('editor')).toEqual({ smartPunctuation: false });
    // On this device: over the workspace's and yours, never sent.
    const sent = calls.length;
    you.placeYou('editor', { kind: 'here' }).set({ smartPunctuation: false, formatBarFades: false });
    expect(calls.length).toBe(sent);
    expect(you.featureSettings('editor')).toEqual({ smartPunctuation: false, formatBarFades: false });
    expect(you.featureSet('editor').here).toBe(true);
    // The component's own change: kept where each setting comes from, this device's here, the other in your default.
    you.setFeatureSettings('editor', { smartPunctuation: true, formatBarFades: true });
    await settle();
    expect(calls.at(-1)).toEqual({ change: { features: { editor: { smartPunctuation: true } } }, fill: false });
    expect(you.featuresHere.value.editor).toEqual({ formatBarFades: true });
    // Given up here: your default again.
    you.resetFeatureAt('editor', { kind: 'here' });
    expect(you.featureSettings('editor')).toEqual({ smartPunctuation: true });
    expect(you.featureSet('editor').here).toBe(false);
  });

  it('shows no change of a burst undone by an answer older than it, nor by one given before the hub had it', async () => {
    // A hub that answers each request when told, with what it is told.
    const asked: { change?: YouSettings; answer: (s: YouSettings) => void }[] = [];
    const hub = { yourSettings: {
      you: () => new Promise<YouSettings>((answer) => asked.push({ answer })),
      changeYou: (change: YouSettings) => new Promise<YouSettings>((answer) => asked.push({ change, answer })),
      youAsKept: (fill?: YouSettings) => new Promise((answer) => asked.push({ ...(fill ? { change: fill } : {}), answer: (settings) => answer({ settings, readOnly: false }) })),
    } } as unknown as HubApi;
    let page: YouSettings = {};
    const you = youOn(hub, { owner: () => true, local: () => ({}), apply: (s) => (page = s) });
    await settle();
    asked.shift()!.answer({ name: 'Ada' });
    await settle();
    expect(page).toEqual({ name: 'Ada' });
    // Asked again (another computer's change told), then formatting as you type off for A, then B, the page showing each as made.
    const first = you.load();
    const made = (editorsOff: string[]) => {
      page = { ...page, editorsOff };
      you.change({ editorsOff });
    };
    made(['a']);
    made(['a', 'b']);
    const [ask, changeA, changeB] = asked.splice(0);
    // The answer to asking, sent before both changes: older than them, not shown.
    ask!.answer({ name: 'Ada' });
    await first;
    expect(page.editorsOff).toEqual(['a', 'b']);
    // Asked again, answered before the hub had B: B, not answered yet, laid over it.
    const second = you.load();
    asked.shift()!.answer({ name: 'Ada', editorsOff: ['a'] });
    await second;
    expect(page.editorsOff).toEqual(['a', 'b']);
    // The changes answered, the older last: the newest one's answer stands.
    changeB!.answer({ name: 'Ada', editorsOff: ['a', 'b'] });
    changeA!.answer({ name: 'Ada', editorsOff: ['a'] });
    await settle();
    expect(page.editorsOff).toEqual(['a', 'b']);
    // And another computer's change, in a newest change's answer, is shown.
    made(['a', 'b', 'c']);
    asked.shift()!.answer({ name: 'Ada L.', editorsOff: ['a', 'b', 'c'] });
    await settle();
    expect(page).toEqual({ name: 'Ada L.', editorsOff: ['a', 'b', 'c'] });
  });

  it('shows your settings where the hub only reads them, keeping changes made here in this browser (0582)', async () => {
    const { hub, calls, state } = fakeHub({ name: 'Ada', color: '#30a46c', features: { words: { target: 500 } } }, true);
    let page: YouSettings = {};
    const you = youOn(hub, { owner: () => true, local: () => ({ name: 'Old' }), apply: (s) => (page = s) });
    await settle();
    expect(you.kept.value).toBe(true);
    expect(you.readOnly.value).toBe(true);
    expect(page).toEqual({ name: 'Ada', color: '#30a46c', features: { words: { target: 500 } } });
    // Changed here: shown, never sent but the first fill (which the hub does not take).
    you.change({ color: '#e5484d' });
    you.setFeatureSettings('words', { target: 800 });
    await settle();
    expect(calls.every((c) => c.fill)).toBe(true);
    expect(page.color).toBe('#e5484d');
    expect(you.featureSettings('words')).toEqual({ target: 800 });
    // Changed where they are kept (the app): taken, this browser's changes still over them.
    state.kept = { name: 'Ada L.', color: '#0090ff', features: { words: { target: 500 }, other: { a: 1 } } };
    await you.load();
    expect(page).toEqual({ name: 'Ada L.', color: '#e5484d', features: { words: { target: 800 }, other: { a: 1 } } });
  });

  it('keeps a change made before the hub first answered: laid over its answer, and sent to it then (1000 C3)', async () => {
    const { hub, calls, state } = fakeHub({ name: 'Ada', color: '#30a46c' });
    let page: YouSettings = { name: 'Ada', color: '#30a46c' };
    const you = youOn(hub, { owner: () => true, local: () => page, apply: (s) => (page = s) });
    // The name put in exports turned off at once, the hub not yet answered (the settings it is filled with read before it).
    page = { ...page, nameInFiles: false };
    you.change({ nameInFiles: false });
    expect(you.kept.value).toBe(false);
    await settle();
    expect(you.kept.value).toBe(true);
    expect(page).toMatchObject({ name: 'Ada', nameInFiles: false });
    expect(calls.at(-1)).toEqual({ change: { nameInFiles: false }, fill: false });
    expect(state.kept).toMatchObject({ nameInFiles: false });
  });

  it('keeps a component’s setting changed before the hub first answered too, and what else the hub keeps of it (1000 M5)', async () => {
    const { hub, calls } = fakeHub({ features: { editor: { smartPunctuation: false, formatBar: false } } });
    const you = youOn(hub, { owner: () => true, local: () => ({}), apply: () => undefined });
    // Not known yet what the hub keeps: hidden, then shown again, then a setting taken away that it had.
    you.setFeatureSettings('editor', { formatBarFades: false });
    expect(you.featureSettings('editor')).toEqual({ formatBarFades: false });
    you.setFeatureSettings('editor', { formatBarFades: false, formatBar: true });
    await settle();
    expect(you.featureSettings('editor')).toEqual({ smartPunctuation: false, formatBarFades: false, formatBar: true });
    expect(calls.at(-1)).toEqual({ change: { features: { editor: { smartPunctuation: false, formatBarFades: false, formatBar: true } } }, fill: false });
  });

  it('keeps a component’s setting changed before the hub said it keeps none of yours in this browser', async () => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
    onTestFinished(() => void vi.unstubAllGlobals());
    const you = youOn(fakeHub(null).hub, { owner: () => true, local: () => ({}), apply: () => undefined });
    you.setFeatureSettings('editor', { formatBar: false });
    await settle();
    expect(you.kept.value).toBe(false);
    expect(you.featureSettings('editor')).toEqual({ formatBar: false });
    expect(JSON.parse(kept.get('kuraa:you-feature:editor')!)).toEqual({ formatBar: false });
  });

  it.each([[503, 'Your settings are not open yet'], [0, 'Cannot reach the host']])('shows your settings as last known, and keeps a change made, until a hub that answered %i says whether it keeps them (1090)', async (status, why) => {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
    onTestFinished(() => void vi.unstubAllGlobals());
    // Smart punctuation off, as this page last knew it.
    youOn(fakeHub({ features: { editor: { smartPunctuation: false } } }).hub, { owner: () => true, local: () => ({}), apply: () => undefined });
    await settle();

    // The app started again: the page asks before the host has opened them.
    const { hub, calls, state } = fakeHub({ features: { editor: { smartPunctuation: false } } });
    const yourSettings = hub.yourSettings as unknown as { youAsKept: (fill?: YouSettings) => Promise<unknown> };
    const opened = yourSettings.youAsKept;
    yourSettings.youAsKept = async () => { throw new ApiError(status, why); };
    let page: YouSettings = { name: 'Ada', color: '#30a46c' };
    const you = youOn(hub, { owner: () => true, local: () => page, apply: (s) => (page = { ...page, ...s }) });
    await settle();
    expect(you.featureSettings('editor')).toEqual({ smartPunctuation: false });
    // Changed meanwhile: a component's setting, and one of the page's.
    you.setFeatureSettings('editor', { smartPunctuation: false, formatBar: false });
    page = { ...page, color: '#0090ff' };
    you.change({ color: '#0090ff' });
    expect(you.featureSettings('editor')).toEqual({ smartPunctuation: false, formatBar: false });
    expect(calls).toEqual([]);

    // Open: told, it asks again. Filled in with what this browser had, as at first, and the changes sent.
    yourSettings.youAsKept = opened;
    await you.load();
    await settle();
    expect(calls[0]).toMatchObject({ change: { name: 'Ada' }, fill: true });
    expect(state.kept).toMatchObject({ name: 'Ada', color: '#0090ff', features: { editor: { smartPunctuation: false, formatBar: false } } });
    expect(you.featureSettings('editor')).toEqual({ smartPunctuation: false, formatBar: false });
    expect([...kept.keys()]).not.toContain('kuraa:you-feature:editor');
  });

  /** A browser's storage, for this test alone. */
  function browser(): Map<string, string> {
    const kept = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
    onTestFinished(() => void vi.unstubAllGlobals());
    return kept;
  }

  it('keeps a change the hub never had past the page’s closing, and sends the next page’s hub it, with when it was made (1092)', async () => {
    const kept = browser();
    const { hub, state } = fakeHub({ name: 'Ada', color: '#30a46c', features: { editor: { smartPunctuation: true, formatBar: false } } });
    const yourSettings = hub.yourSettings as unknown as { youAsKept: (fill?: YouSettings) => Promise<unknown>; changeYou: (c: YouSettings, fill?: boolean, made?: { ago?: number }) => Promise<YouSettings> };
    const { youAsKept, changeYou } = yourSettings;
    /** How long before each was made. */
    const at: (number | undefined)[] = [];
    yourSettings.changeYou = (c, fill, made) => {
      if (!fill) at.push(made?.ago);
      return changeYou(c, fill);
    };
    const page = () => youOn(hub, { owner: () => true, local: () => ({}), apply: () => undefined });
    // Changed before the hub first answered, and the page closed.
    yourSettings.youAsKept = async () => { throw new ApiError(503, 'Your settings are not open yet'); };
    page().setFeatureSettings('editor', { smartPunctuation: false });
    await settle();
    yourSettings.youAsKept = youAsKept;
    const next = page();
    await settle();
    expect(next.featureSettings('editor')).toEqual({ smartPunctuation: false, formatBar: false });
    expect(state.kept!.features).toEqual({ editor: { smartPunctuation: false, formatBar: false } });
    expect(at).toHaveLength(1);
    expect(at[0]).toBeGreaterThanOrEqual(0);
    expect(kept.has('kuraa:you-held')).toBe(false);

    // And one that did not reach a hub that keeps them.
    const reached = yourSettings.changeYou;
    yourSettings.changeYou = async () => { throw new ApiError(0, 'Cannot reach the host'); };
    next.change({ color: '#0090ff' });
    await settle();
    expect(kept.has('kuraa:you-held')).toBe(true);
    yourSettings.changeYou = reached;
    page();
    await settle();
    expect(state.kept!.color).toBe('#0090ff');
    expect(at).toHaveLength(2);
    expect(at[1]).toBeGreaterThanOrEqual(0);
    expect(kept.has('kuraa:you-held')).toBe(false);
  });

  it('holds a component’s setting changed while yours are awaited from another device, and never replaces a list of yours (1092)', async () => {
    const kept = browser();
    const { hub, calls, state } = fakeHub({ name: 'Ada', shortcuts: { bold: 'Mod-b' }, features: { editor: { smartPunctuation: true, formatBar: false }, references: { libraries: ['mine', 'ours'] } } });
    const yourSettings = hub.yourSettings as unknown as { youAsKept: (fill?: YouSettings) => Promise<unknown> };
    const { youAsKept } = yourSettings;
    yourSettings.youAsKept = async () => 'awaited';
    const page = () => youOn(hub, { owner: () => true, local: () => ({}), apply: () => undefined });
    const you = page();
    await settle();
    expect(you.kept.value).toBe(false);
    you.setFeatureSettings('editor', { smartPunctuation: false });
    you.setFeatureSettings('references', { libraries: ['new'], recent: ['a'] });
    you.change({ shortcuts: {} });
    expect(you.featureSettings('editor')).toEqual({ smartPunctuation: false });
    expect(you.featureSettings('references')).toEqual({ libraries: ['new'], recent: ['a'] });
    expect(calls).toEqual([]);
    expect(kept.has('kuraa:you-feature:editor')).toBe(false);

    // The app closed and opened again, and yours here now: the value changed is the later word; your list, your shortcuts, yours.
    yourSettings.youAsKept = youAsKept;
    const next = page();
    await settle();
    expect(next.featureSettings('editor')).toEqual({ smartPunctuation: false, formatBar: false });
    expect(next.featureSettings('references')).toEqual({ libraries: ['mine', 'ours'], recent: ['a'] });
    expect(state.kept!.shortcuts).toEqual({ bold: 'Mod-b' });
    expect(calls.filter((c) => !c.fill).flatMap((c) => Object.keys(c.change.features ?? {})).sort()).toEqual(['editor', 'references']);
    expect(kept.has('kuraa:you-held')).toBe(false);
  });

  it('goes on showing your settings where they come to be awaited while the page is open, and holds a change refused so (1092)', async () => {
    browser();
    const { hub, state } = fakeHub({ features: { editor: { smartPunctuation: false } } });
    const yourSettings = hub.yourSettings as unknown as { youAsKept: () => Promise<unknown>; changeYou: () => Promise<unknown> };
    const { youAsKept, changeYou } = yourSettings;
    const you = youOn(hub, { owner: () => true, local: () => ({}), apply: () => undefined });
    await settle();
    // Your store being taken anew from another device.
    yourSettings.youAsKept = async () => 'awaited';
    yourSettings.changeYou = async () => { throw new ApiError(404, 'Your settings are not kept by this host', { error: '', awaited: true }); };
    you.setFeatureSettings('editor', { smartPunctuation: false, formatBar: false });
    await settle();
    expect(you.kept.value).toBe(false);
    expect(you.featureSettings('editor')).toEqual({ smartPunctuation: false, formatBar: false });
    Object.assign(yourSettings, { youAsKept, changeYou });
    await you.load();
    await settle();
    expect(state.kept!.features).toEqual({ editor: { smartPunctuation: false, formatBar: false } });
  });

  it('keeps a change that did not reach the hub, laid over its answer, and sends it again as it next answers; not one it refused (1000 S8)', async () => {
    const { hub, calls, state } = fakeHub({ name: 'Ada', nameInFiles: true });
    const yourSettings = hub.yourSettings as unknown as { changeYou: (c: YouSettings, fill?: boolean) => Promise<YouSettings> };
    const reached = yourSettings.changeYou;
    let page: YouSettings = {};
    const you = youOn(hub, { owner: () => true, local: () => page, apply: (s) => (page = s) });
    await settle();
    const change = (c: YouSettings) => {
      page = { ...page, ...c };
      you.change(c);
    };
    yourSettings.changeYou = async () => { throw new ApiError(0, 'Cannot reach the host'); };
    change({ nameInFiles: false, color: '#0090ff', features: { words: { target: 5 } } });
    await settle();
    // Set again since, and reached: the older one, sent again, does not undo it.
    yourSettings.changeYou = reached;
    change({ color: '#e5484d' });
    await settle();
    expect(page).toMatchObject({ nameInFiles: false, color: '#e5484d' });
    await you.load();
    await settle();
    expect(calls.at(-1)).toEqual({ change: { nameInFiles: false, features: { words: { target: 5 } } }, fill: false });
    expect(state.kept).toMatchObject({ name: 'Ada', nameInFiles: false, color: '#e5484d', features: { words: { target: 5 } } });
    expect(page).toMatchObject({ name: 'Ada', nameInFiles: false, color: '#e5484d' });
    // Sent once; and one refused is let go of: the hub's value again.
    const sent = calls.length;
    await you.load();
    yourSettings.changeYou = async () => { throw new ApiError(400, 'No'); };
    change({ name: 'Bo' });
    await settle();
    yourSettings.changeYou = reached;
    await you.load();
    await settle();
    expect(calls).toHaveLength(sent);
    expect(page.name).toBe('Ada');
  });

  it('keeps your settings in the page where the hub does not keep them, or is not yours', async () => {
    const none = fakeHub(null);
    const a = youOn(none.hub, { owner: () => true, local: () => ({ name: 'Ada' }), apply: () => undefined });
    await settle();
    expect(a.kept.value).toBe(false);
    a.change({ name: 'Bo' });
    expect(none.calls).toEqual([]);

    const owner = ref(false);
    const other = fakeHub({ name: 'Ada' });
    const b = youOn(other.hub, { owner: () => owner.value, local: () => ({}), apply: () => undefined });
    await settle();
    expect(b.kept.value).toBe(false);
    expect(other.calls).toEqual([]);
  });
});
