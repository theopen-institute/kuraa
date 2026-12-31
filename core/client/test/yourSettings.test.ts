// The settings of yours this browser keeps too (1000 S8, yourSettings.ts): each a row, kept under the name and in the
// form it always was, its default where nothing of use is kept, taken from another device of yours without being sent.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick, shallowRef } from 'vue';
import type { HubApi, YouSettings } from '../src/api.js';
import { defaultSettings, type Settings } from '../src/settings.js';
import { testShellState, withShellState } from '../src/shellState.js';
import { useYou, walked } from '../src/you.js';
import { makeYourSettings } from '../src/yourSettings.js';

const browser = new Map<string, string>();
beforeEach(() => {
  browser.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => browser.get(k) ?? null, setItem: (k: string, v: string) => void browser.set(k, v), removeItem: (k: string) => void browser.delete(k) });
  return () => vi.unstubAllGlobals();
});

/** Each setting, its default, another value, and that as this browser has always kept it. */
const ROWS = {
  editorsOff: { none: [], some: ['text'], at: 'kuraa:editors-off', kept: '["text"]' },
  editingIn: { none: {}, some: { ws: { text: false } }, at: 'kuraa:editing-in', kept: '{"ws":{"text":false}}' },
  personFeatures: { none: {}, some: { theme: false }, at: 'kuraa:features-person', kept: '{"theme":false}' },
  personFeaturesIn: { none: {}, some: { ws: { theme: true } }, at: 'kuraa:features-person-in', kept: '{"ws":{"theme":true}}' },
  nameInFiles: { none: true, some: false, at: 'kuraa:name-in-files', kept: 'off' },
  workspaceOrder: { none: [], some: ['b', 'a'], at: 'kuraa:workspace-order', kept: '["b","a"]' },
  workspaceHidden: { none: [], some: ['b'], at: 'kuraa:workspace-hidden', kept: '["b"]' },
  noticeKinds: { none: {}, some: { comments: false }, at: 'kuraa:notice-kinds', kept: '{"comments":false}' },
  shortcuts: { none: {}, some: { 'core:help': 'F1' }, at: 'kuraa:shortcuts', kept: '{"core:help":"F1"}' },
};
type Key = keyof typeof ROWS;
const KEYS = Object.keys(ROWS) as Key[];

describe('your settings, a table (1000 S8)', () => {
  it('has every one tried here', () => {
    expect(Object.keys(makeYourSettings({ changed: () => undefined }).value).sort()).toEqual([...KEYS].sort());
  });

  it.each(KEYS)('%s: its default, set, kept as it always was, and read again', (key) => {
    const { none, some, at, kept } = ROWS[key];
    const sent: YouSettings[] = [];
    const yours = makeYourSettings({ changed: (c) => sent.push(c) });
    expect(yours.value[key].value).toEqual(none);
    yours.set({ [key]: some });
    expect(sent).toEqual([{ [key]: some }]);
    expect(browser.get(at)).toBe(kept);
    expect(makeYourSettings({ changed: () => undefined }).value[key].value).toEqual(some);
    browser.set(at, '{nonsense');
    expect(makeYourSettings({ changed: () => undefined }).value[key].value).toEqual(none);
  });

  it.each(KEYS)('%s: taken as another device of yours set it: kept here, not sent', (key) => {
    const { some, at, kept } = ROWS[key];
    const sent: YouSettings[] = [];
    const yours = makeYourSettings({ changed: (c) => sent.push(c) });
    walked(yours.rows).apply({ [key]: some });
    expect(yours.value[key].value).toEqual(some);
    expect(browser.get(at)).toBe(kept);
    expect(sent).toEqual([]);
    expect(walked(yours.rows).local()).toMatchObject({ [key]: some });
  });

  it('are each still as changed here, changed before the hub has answered (C1, Bug 5)', async () => {
    const kept = { ...Object.fromEntries(KEYS.map((k) => [k, ROWS[k].none])), name: 'Ada' } as YouSettings;
    const hub = { yourSettings: { youAsKept: async () => ({ settings: { ...kept }, readOnly: false, setBy: null }), changeYou: async (c: YouSettings) => Object.assign(kept, c) } } as unknown as HubApi;
    const settings = shallowRef<Settings>({ ...defaultSettings(), name: 'Old' });
    const yours = makeYourSettings({ settings, changed: (c) => you.change(c) });
    const you = withShellState(testShellState({ hubApi: shallowRef(hub) }), () => useYou({ owner: () => true, ...walked(yours.rows) }));
    for (const k of KEYS) yours.set({ [k]: ROWS[k].some });
    for (let i = 0; i < 5; i++) await nextTick();
    await new Promise((r) => setTimeout(r, 0));
    for (const k of KEYS) {
      expect(yours.value[k].value, k).toEqual(ROWS[k].some);
      expect(kept[k], k).toEqual(ROWS[k].some);
    }
    // Who you are, a row too: the hub's, and the rest of this browser's as it was.
    expect(settings.value).toMatchObject({ name: 'Ada', hostUrl: defaultSettings().hostUrl });
  });
});
