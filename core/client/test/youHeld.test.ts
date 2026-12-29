// What is changed of your settings while the hub does not have it (1092, 1093): the page against a hub that keeps them
// with the host's own functions for its file, each setting dated, so that what comes late is taken as the host takes it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick, ref, shallowRef, type Ref } from 'vue';
import type { YouStep } from '@kuraa-writer/core-routes';
import { changeYou, readYou, stepYou } from '../../host/src/you.js';
import { ApiError, type HubApi, type YouSettings } from '../src/api.js';
import { testShellState, withShellState } from '../src/shellState.js';
import { useYou, type YouOptions } from '../src/you.js';

const DAY = 86_400_000;
let kept: Map<string, string>;
beforeEach(() => {
  kept = new Map();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const settle = async () => {
  for (let i = 0; i < 20; i++) await nextTick();
};

const NOT_KEPT = 'Your settings are not kept by this host';
const cannot = {
  awaited: () => new ApiError(404, NOT_KEPT, { error: NOT_KEPT, awaited: true }),
  shut: () => new ApiError(503, 'Your settings are not open yet'),
  unreached: () => new ApiError(0, 'Cannot reach the host'),
  paused: () => new ApiError(409, 'Saving is paused while git is busy in this folder'),
  oldCode: () => new ApiError(401, 'Not signed in'),
};

/** A hub as the host is: `asked`, `changing`, why it cannot answer, or take a change, now; `clock`, its own. */
function hostHub(first: YouSettings, baseUrl = 'http://127.0.0.1:4000') {
  const h = { text: changeYou('', first, Date.now() - DAY), asked: null as (() => ApiError) | null, changing: null as (() => ApiError) | null, clock: () => Date.now(), took: 0, sentAgain: 0 };
  const yourSettings = {
    youAsKept: async (fill?: YouSettings) => {
      if (h.asked) {
        const e = h.asked();
        if (e.status === 404) return (e.body as { awaited?: boolean }).awaited ? 'awaited' : null;
        throw e;
      }
      if (fill) h.text = changeYou(h.text, fill, h.clock(), { fill: true });
      return { settings: readYou(h.text), readOnly: false, setBy: null };
    },
    changeYou: async (_change: YouSettings, _fill: boolean, made: { steps: YouStep[]; ago?: number }) => {
      const why = h.changing ?? h.asked;
      if (why) throw why();
      h.took++;
      if (made.ago !== undefined) h.sentAgain++;
      // As it goes over the wire.
      h.text = stepYou(h.text, JSON.parse(JSON.stringify(made.steps)) as YouStep[], h.clock() - (made.ago ?? 0), made.ago !== undefined);
      return readYou(h.text);
    },
  };
  /** The hub under an access code: another HubApi, the same hub. */
  const api = () => ({ baseUrl, yourSettings: { ...yourSettings } }) as unknown as HubApi;
  return { h, api, now: () => readYou(h.text), elsewhere: (c: YouSettings, at = Date.now()) => (h.text = changeYou(h.text, c, at)) };
}

/** A page on `hub`, its settings of yours kept as the app keeps them: changed there, then sent. */
function pageOn(hub: HubApi | Ref<HubApi>, o: Partial<YouOptions> & { has?: YouSettings } = {}) {
  let has: YouSettings = o.has ?? {};
  const refused: string[] = [];
  const you = withShellState(testShellState({ hubApi: 'value' in hub ? (hub as Ref<HubApi>) : shallowRef(hub) }), () =>
    useYou({ owner: () => true, local: () => has, apply: ({ features: _f, featuresIn: _i, ...s }) => (has = { ...has, ...s }), refused: (why) => void refused.push(why), ...o }));
  return { you, refused, has: () => has, set: (c: YouSettings) => {
    has = { ...has, ...c };
    you.change(c);
  } };
}

const HELD = 'kuraa:you-held';

describe('what is changed of your settings while the hub does not have it (1093)', () => {
  it('sends of a list or a map only what was changed of it, over what your other devices changed since', async () => {
    vi.useFakeTimers({ now: Date.UTC(2026, 0, 1), toFake: ['Date'] });
    const { h, api, now, elsewhere } = hostHub({ shortcuts: { 'core:settings': 'Mod-,' }, personFeatures: { words: true }, personFeaturesIn: { w1: { words: false } }, editorsOff: ['a', 'b'], workspaceHidden: ['x'], workspaceOrder: ['x', 'y'] });
    const p = pageOn(api());
    await settle();
    h.asked = cannot.unreached;
    p.set({ shortcuts: { 'core:settings': 'Mod-,', 'core:find': 'Mod-f' }, personFeatures: { words: true, timer: true }, personFeaturesIn: { w1: { words: false, timer: true } }, editorsOff: ['b', 'c'], workspaceHidden: [], workspaceOrder: ['y', 'x'] });
    await settle();
    vi.setSystemTime(Date.now() + 1000);
    // Since then, on another device; and the arrangement, there too, whole as it is.
    elsewhere({ shortcuts: { 'core:settings': 'Mod-;', bold: 'Mod-b' }, personFeatures: { words: false }, personFeaturesIn: { w1: { words: false }, w2: { words: true } }, editorsOff: ['a', 'b', 'd'], workspaceHidden: ['x', 'z'], workspaceOrder: ['z', 'x', 'y'] });
    vi.setSystemTime(Date.now() + 1000);
    h.asked = null;
    await p.you.load();
    await settle();
    expect(now()).toMatchObject({
      shortcuts: { 'core:settings': 'Mod-;', bold: 'Mod-b', 'core:find': 'Mod-f' }, personFeatures: { words: false, timer: true },
      personFeaturesIn: { w1: { words: false, timer: true }, w2: { words: true } }, workspaceHidden: ['z'], workspaceOrder: ['z', 'x', 'y'],
    });
    expect([...now().editorsOff!].sort()).toEqual(['b', 'c', 'd']);
    expect(p.has().shortcuts).toEqual(now().shortcuts);
    expect(kept.has(HELD)).toBe(false);
  });

  it('keeps an exception of this device or of a workspace where it is, whatever is changed before the hub has said', async () => {
    const first = { features: { editor: { smartPunctuation: true, formatBar: true } }, featuresIn: { w1: { editor: { formatBar: false } } } };
    const { h, api, now } = hostHub(first);
    const open = { workspaceKey: () => 'w1' };
    const before = pageOn(api(), open);
    await settle();
    before.you.setFeatureAt('editor', { kind: 'here' }, { smartPunctuation: false, formatBar: true });
    h.asked = cannot.shut;
    const { you } = pageOn(api(), open);
    await settle();
    expect(you.featureSettings('editor')).toEqual({ smartPunctuation: false, formatBar: false });
    // One of your default, one of the workspace's own.
    you.setFeatureSettings('editor', { smartPunctuation: false, formatBar: false, spellCheck: false });
    you.setFeatureSettings('editor', { smartPunctuation: false, formatBar: true, spellCheck: false });
    expect(you.featureSettings('editor')).toEqual({ smartPunctuation: false, formatBar: true, spellCheck: false });
    h.asked = null;
    await you.load();
    await settle();
    expect(now().features).toEqual({ editor: { smartPunctuation: true, formatBar: true, spellCheck: false } });
    expect(now().featuresIn).toBeUndefined();
    expect(you.featuresHere.value).toEqual({ editor: { smartPunctuation: false } });
  });

  it('never takes a list or a name of yours for one changed while yours are awaited; one value is the later word', async () => {
    const { h, api, now } = hostHub({ name: 'Ada', shortcuts: { bold: 'Mod-b' }, features: { references: { libraries: ['mine'], style: 'apa' } } });
    h.asked = cannot.awaited;
    const p = pageOn(api());
    await settle();
    p.you.setFeatureSettings('references', { libraries: ['new'], style: 'mla' });
    p.you.setFeatureSettings('references', { style: 'mla' });
    p.set({ name: 'New Mac', shortcuts: { find: 'Mod-f' } });
    h.asked = null;
    await p.you.load();
    await settle();
    expect(now()).toMatchObject({ name: 'Ada', shortcuts: { bold: 'Mod-b', find: 'Mod-f' }, features: { references: { libraries: ['mine'], style: 'mla' } } });
    expect(p.has().name).toBe('Ada');
    expect(kept.has(HELD)).toBe(false);
  });

  it('sends whole what was on its way as they came to be awaited: it was made knowing them', async () => {
    const { h, api, now } = hostHub({ name: 'Ada', features: { references: { libraries: ['a'] } } });
    const p = pageOn(api());
    await settle();
    h.asked = cannot.awaited;
    p.set({ name: 'Ada L.' });
    p.you.setFeatureSettings('references', { libraries: ['a', 'b'] });
    await settle();
    expect(p.you.kept.value).toBe(false);
    h.asked = null;
    await p.you.load();
    await settle();
    expect(now()).toMatchObject({ name: 'Ada L.', features: { references: { libraries: ['a', 'b'] } } });
  });

  it.each(['paused', 'oldCode', 'shut', 'unreached'] as const)('keeps a change the hub cannot take now (%s), and sends it once it can', async (why) => {
    const { h, api, now } = hostHub({ name: 'Ada' });
    const p = pageOn(api());
    await settle();
    h.changing = cannot[why];
    p.set({ name: 'Bo' });
    await settle();
    expect(kept.has(HELD)).toBe(true);
    expect(p.refused).toEqual([]);
    h.changing = null;
    await p.you.load();
    await settle();
    expect(now().name).toBe('Bo');
    expect(p.has().name).toBe('Bo');
    expect(kept.has(HELD)).toBe(false);
  });

  it('says so, and shows what the hub has, where it will never take a change', async () => {
    const { h, api, now } = hostHub({ features: { words: { target: 5 } } });
    const p = pageOn(api());
    await settle();
    h.changing = () => new ApiError(413, 'Too large');
    p.you.setFeatureSettings('words', { target: 5, notes: 'long' });
    await settle();
    expect(p.refused).toEqual(['Too large']);
    expect(p.you.featureSettings('words')).toEqual({ target: 5 });
    expect(now().features).toEqual({ words: { target: 5 } });
    expect(kept.has(HELD)).toBe(false);
  });

  it.each([[120_000, 'ahead of'], [-120_000, 'behind']])('takes changes in the order they were made with the page’s clock %i ms %s the host’s', async (apart) => {
    vi.useFakeTimers({ now: Date.UTC(2026, 0, 1), toFake: ['Date'] });
    const { h, api, now, elsewhere } = hostHub({ name: 'A', color: '#111111' });
    h.clock = () => Date.now() - apart;
    const p = pageOn(api());
    await settle();
    // The name set here, then again a second later as the host is not reached: the second is the later.
    p.set({ name: 'B' });
    await settle();
    vi.setSystemTime(Date.now() + 1000);
    h.asked = cannot.unreached;
    p.set({ name: 'C', color: '#222222' });
    await settle();
    // The colour then set on another device.
    vi.setSystemTime(Date.now() + 1000);
    elsewhere({ color: '#333333' }, h.clock());
    vi.setSystemTime(Date.now() + 1000);
    h.asked = null;
    await p.you.load();
    await settle();
    expect(now()).toMatchObject({ name: 'C', color: '#333333' });
    expect(p.has()).toMatchObject({ name: 'C', color: '#333333' });
  });

  it('asks again by itself, waiting longer each time, where nothing else would say that yours are here', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { h, api, now } = hostHub({ name: 'Ada' });
    h.asked = cannot.awaited;
    const { you } = pageOn(api());
    await settle();
    you.setFeatureSettings('words', { target: 5 });
    await vi.advanceTimersByTimeAsync(20_000);
    expect(you.kept.value).toBe(false);
    h.asked = null;
    await vi.advanceTimersByTimeAsync(40_000);
    expect(you.kept.value).toBe(true);
    expect(now().features).toEqual({ words: { target: 5 } });
    // Nothing left to ask for.
    expect(vi.getTimerCount()).toBe(0);
  });

  it('is the same host’s under a new access code and port; another host is sent none of it, and it is kept for the first', async () => {
    const one = hostHub({ name: 'Ada', features: { words: { target: 5 } } }, 'https://a.example.org');
    const two = hostHub({ name: 'Two' }, 'https://b.example.org');
    const hub = shallowRef(one.api());
    const p = pageOn(hub);
    await settle();
    one.h.asked = cannot.unreached;
    p.set({ color: '#222222' });
    p.you.setFeatureSettings('words', { target: 9 });
    await settle();
    hub.value = two.api();
    // Before it has said: nothing of the first's is known of it.
    expect(p.you.featureSettings('words')).toEqual({ target: 9 });
    await nextTick();
    await settle();
    expect(two.now().features).toBeUndefined();
    expect(two.h.took).toBe(0);
    expect(p.you.featureSettings('words')).toEqual({});
    one.h.asked = null;
    hub.value = one.api();
    await settle();
    expect(one.now()).toMatchObject({ color: '#222222', features: { words: { target: 9 } } });
    expect(kept.has(HELD)).toBe(false);
    // A new code while a change waits.
    one.h.asked = cannot.oldCode;
    p.set({ name: 'Bo' });
    await settle();
    one.h.asked = null;
    hub.value = one.api();
    await settle();
    expect(one.now().name).toBe('Bo');
  });

  it('holds what is changed before it is known whose the hub is', async () => {
    const { api, now } = hostHub({ color: '#111111', features: { editor: { smartPunctuation: true } } });
    const owner = ref<boolean | null>(null);
    const p = pageOn(api(), { owner: () => owner.value, has: { color: '#111111' } });
    p.set({ color: '#222222' });
    p.you.setFeatureSettings('editor', { smartPunctuation: false });
    expect(p.you.featureSettings('editor')).toEqual({ smartPunctuation: false });
    owner.value = true;
    await settle();
    expect(now()).toMatchObject({ color: '#222222', features: { editor: { smartPunctuation: false } } });
    // Not yours: a component's kept in this browser, as ever.
    const other = ref<boolean | null>(null);
    const q = pageOn(hostHub({}, 'https://c.example.org').api(), { owner: () => other.value });
    q.you.setFeatureSettings('words', { target: 5 });
    other.value = false;
    await settle();
    expect(q.you.featureSettings('words')).toEqual({ target: 5 });
    expect(JSON.parse(kept.get('kuraa:you-feature:words')!)).toEqual({ target: 5 });
    expect(kept.has(HELD)).toBe(false);
  });

  it('keeps what each of two windows holds, and lets go of each as the hub has it', async () => {
    const { h, api, now } = hostHub({ name: 'Ada' });
    const [a, b] = [pageOn(api()), pageOn(api())];
    await settle();
    h.asked = cannot.unreached;
    a.set({ color: '#222222' });
    b.set({ nameInFiles: false });
    await settle();
    expect(JSON.parse(kept.get(HELD)!)).toHaveLength(2);
    h.asked = null;
    await b.you.load();
    await settle();
    expect(JSON.parse(kept.get(HELD)!)).toHaveLength(1);
    // Both closed: the next has the other's.
    pageOn(api());
    await settle();
    expect(now()).toMatchObject({ name: 'Ada', color: '#222222', nameInFiles: false });
    expect(kept.has(HELD)).toBe(false);
  });
});
