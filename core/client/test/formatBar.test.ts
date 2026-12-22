// Whether the formatting bar is shown (0396), a setting of the text editor's for you (1000 M5): read and changed by the
// shell for its command and its menu's line, beside the editor's other settings, on every device of yours.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick, shallowRef } from 'vue';
import type { HubApi, YouSettings } from '../src/api.js';
import { useFormatBar } from '../src/formatBar.js';
import { testShellState, withShellState } from '../src/shellState.js';
import { useYou } from '../src/you.js';

const browser = new Map<string, string>();
beforeEach(() => {
  browser.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => browser.get(k) ?? null, setItem: (k: string, v: string) => void browser.set(k, v), removeItem: (k: string) => void browser.delete(k) });
  return () => vi.unstubAllGlobals();
});
const settle = async () => {
  for (let i = 0; i < 5; i++) await nextTick();
  await new Promise((r) => setTimeout(r, 0));
};
/** The bar in a window whose hub keeps `kept` (null: keeps none). */
function barOn(kept: YouSettings | null) {
  const sent: YouSettings[] = [];
  const hub = { yourSettings: { youAsKept: async () => (kept ? { settings: kept, readOnly: false, setBy: null } : null), changeYou: async (c: YouSettings) => (sent.push(c), { ...kept, ...c }) } } as unknown as HubApi;
  return withShellState(testShellState({ hubApi: shallowRef(hub) }), () => effectScope().run(() => {
    const you = useYou({ owner: () => true, local: () => ({}), apply: () => undefined });
    return { you, sent, bar: useFormatBar(you) };
  })!);
}

describe('the formatting bar, the text editor’s setting (1000 M5)', () => {
  it('is shown unless hidden, kept among the editor’s settings, the others as they are', async () => {
    const { bar, sent } = barOn({ features: { editor: { formatBarFades: false } } });
    await settle();
    expect(bar.shown.value).toBe(true);
    bar.set(false);
    expect(bar.shown.value).toBe(false);
    await settle();
    expect(sent.at(-1)).toEqual({ features: { editor: { formatBarFades: false, formatBar: false } } });
    bar.set(true);
    await settle();
    expect(bar.shown.value).toBe(true);
    expect(sent.at(-1)).toEqual({ features: { editor: { formatBarFades: false } } });
  });

  it('follows your other devices, and a workspace’s own', async () => {
    const { bar, you } = barOn({ features: { editor: { formatBar: false } } });
    await settle();
    expect(bar.shown.value).toBe(false);
    you.placeYou('editor', { kind: 'here' }).set({});
    expect(bar.shown.value).toBe(true);
  });

  it('hidden in this browser before 0.37: hidden still, once, beside the editor’s other settings there', async () => {
    browser.set('kuraa:format-bar', 'hidden');
    browser.set('kuraa:you-feature:editor', '{"smartPunctuation":false}');
    const { bar } = barOn(null);
    await settle();
    expect(bar.shown.value).toBe(false);
    expect(browser.has('kuraa:format-bar')).toBe(false);
    expect(JSON.parse(browser.get('kuraa:you-feature:editor')!)).toEqual({ smartPunctuation: false, formatBar: false });
    bar.set(true);
    expect(JSON.parse(browser.get('kuraa:you-feature:editor')!)).toEqual({ smartPunctuation: false });
  });
});
