// How features stand, asked of the host: no answer is not "no features" (0189).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick, ref, shallowRef } from 'vue';
import { contribute, definePage, SHELL_PROVIDERS, SHELL_SURFACES, type FeatureStatus } from '@kuraa/feature-kit/client';
import { useFeatureHost } from '../src/featureHost.js';
import type { HostApi } from '../src/api.js';

const status = (id: string): FeatureStatus => ({ id, label: id, description: '', on: true, host: true, workspace: true, settings: {}, mayChange: true, companions: [], me: null });

describe('the features in use, as the host says', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('stay as they were while the host does not answer, and are asked for again until it does', async () => {
    let answers: (FeatureStatus[] | Error)[] = [[status('a')]];
    let asked = 0;
    const api = shallowRef<HostApi>({
      features: async () => {
        asked++;
        const next = answers.shift() ?? new Error('still down');
        if (next instanceof Error) throw next;
        return next;
      },
    } as unknown as HostApi);
    let started = 0;
    let stopped = 0;
    const a = definePage('a', () => {
      started++;
      return { close: () => void stopped++ };
    });
    const host = useFeatureHost({
      clients: () => ({ a }), api, ready: ref(true), person: () => ({ name: 'Ada', email: '', color: '#000' }), notify: () => undefined,
      window: {} as never, openFile: () => undefined, openMatch: () => undefined, moveFile: async () => undefined, documentShown: () => false, typeOf: () => undefined,
    });
    await vi.runAllTimersAsync();
    await nextTick();
    expect(host.features.value.map((f) => f.feature.id)).toEqual(['a']);
    expect(started).toBe(1);

    // Asked again (a setting saved, say), and the host does not answer: nothing stops, and it is asked again later.
    answers = [new Error('down'), new Error('down')];
    await host.load();
    await nextTick();
    expect(host.features.value.map((f) => f.feature.id)).toEqual(['a']);
    expect(host.known.value).toBe(true);
    expect(stopped).toBe(0);
    const before = asked;
    await vi.advanceTimersByTimeAsync(1000);
    expect(asked).toBe(before + 1);
    // It answers at last: taken, and the feature was never stopped and started again.
    answers = [[status('a')]];
    await vi.advanceTimersByTimeAsync(2000);
    await nextTick();
    expect(host.features.value.map((f) => f.feature.id)).toEqual(['a']);
    expect(started).toBe(1);
    expect(stopped).toBe(0);
    // And it is not asked again for nothing.
    const settled = asked;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(asked).toBe(settled);
    host.dispose();
  });

  it('do not start again at every change after their page function throws, until they go out of use and come back (0189)', async () => {
    let attempts = 0;
    const a = definePage('a', (ctx) => {
      attempts++;
      // Undone with it, though it never got to say how to stop.
      ctx.onMessage(() => undefined);
      throw new Error('cannot start');
    });
    const b = definePage('b', () => ({}));
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let list = [status('a')];
    const api = shallowRef<HostApi>({ features: async () => list } as unknown as HostApi);
    const host = useFeatureHost({
      clients: () => ({ a, b }), api, ready: ref(true), person: () => ({ name: 'Ada', email: '', color: '#000' }), notify: () => undefined,
      window: {} as never, openFile: () => undefined, openMatch: () => undefined, moveFile: async () => undefined, documentShown: () => false, typeOf: () => undefined,
    });
    const settle = async (now: FeatureStatus[]) => {
      list = now;
      await host.load();
      await nextTick();
    };
    await settle([status('a')]);
    expect(attempts).toBe(1);
    // Another feature turned on: not started again.
    await settle([status('a'), status('b')]);
    expect(attempts).toBe(1);
    // Out of use and back: tried again.
    await settle([status('b')]);
    await settle([status('a'), status('b')]);
    expect(attempts).toBe(2);
    expect(errors).toHaveBeenCalled();
    host.dispose();
  });

  it('give the core’s own menu where the navigation surface could not draw itself, not an empty column (0189)', async () => {
    const nav = definePage('nav', () => ({
      contributes: [contribute(SHELL_SURFACES, { id: 'nav.side', label: 'Side', place: { region: 'navigation' }, mount: () => { throw new Error('cannot draw'); } })],
    }), { navigation: true });
    const api = shallowRef<HostApi>({ features: async () => [status('nav')] } as unknown as HostApi);
    const host = useFeatureHost({
      clients: () => ({ nav }), api, ready: ref(true), person: () => ({ name: 'Ada', email: '', color: '#000' }), notify: () => undefined,
      window: {} as never, openFile: () => undefined, openMatch: () => undefined, moveFile: async () => undefined, documentShown: () => false, typeOf: () => undefined,
    });
    await host.load();
    await nextTick();
    expect(host.navigation.value?.active.feature.id).toBe('nav');
    expect(host.fallback.value).toBe(false);
    host.layoutCouldNotDraw('surface:nav.side');
    expect(host.fallback.value).toBe(true);
    host.dispose();
  });
});

describe("a menu of the page's drawn another way (0369, step 4)", () => {
  afterEach(() => vi.restoreAllMocks());

  it('is drawn by the first feature in use that draws it; the page draws it where none does', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const api = shallowRef<HostApi>({ features: async () => [status('a'), status('b'), status('c')] } as unknown as HostApi);
    const drawers = { a: () => null as Promise<string | null> | null, b: (): Promise<string | null> | null => { throw new Error('no'); }, c: (): Promise<string | null> | null => Promise.resolve('1') };
    const clients = {
      a: definePage('a', () => ({ contributes: [contribute(SHELL_PROVIDERS, { popupMenus: { draw: () => drawers.a() } })] })),
      b: definePage('b', () => ({ contributes: [contribute(SHELL_PROVIDERS, { popupMenus: { draw: () => drawers.b() } })] })),
      c: definePage('c', () => ({ contributes: [contribute(SHELL_PROVIDERS, { popupMenus: { draw: () => drawers.c() } })] })),
    };
    const host = useFeatureHost({
      clients: () => clients, api, ready: ref(true), person: () => ({ name: 'Ada', email: '', color: '#000' }), notify: () => undefined,
      window: {} as never, openFile: () => undefined, openMatch: () => undefined, moveFile: async () => undefined, documentShown: () => false, typeOf: () => undefined,
    });
    await vi.waitFor(() => expect(host.features.value.length).toBe(3));
    const menu = { at: { x: 1, y: 2 }, items: [{ id: '0', label: 'Cut' }, { id: '1', label: 'Copy' }] };
    // a draws none, b fails (said, and passed over): c's.
    expect(await host.drawMenu(menu)).toBe('1');
    expect(console.error).toHaveBeenCalledTimes(1);
    drawers.c = () => null;
    expect(host.drawMenu(menu)).toBeNull();
  });
});

describe('moments a person may feel (0369, step 4)', () => {
  afterEach(() => vi.restoreAllMocks());

  it('are told to every feature in use that hears them, one that fails passed over, as the core or a feature says them', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const api = shallowRef<HostApi>({ features: async () => [status('a'), status('b'), status('c')] } as unknown as HostApi);
    const heard: string[] = [];
    const clients = {
      a: definePage('a', (ctx) => ({ close: ctx.onMoment((m) => void heard.push(`a ${m}`)) })),
      b: definePage('b', (ctx) => ({ close: ctx.onMoment(() => { throw new Error('no'); }) })),
      c: definePage('c', (ctx) => ({ close: ctx.onMoment((m) => void heard.push(`c ${m}`)) })),
    };
    const host = useFeatureHost({
      clients: () => clients, api, ready: ref(true), person: () => ({ name: 'Ada', email: '', color: '#000' }), notify: () => undefined,
      window: {} as never, openFile: () => undefined, openMatch: () => undefined, moveFile: async () => undefined, documentShown: () => false, typeOf: () => undefined,
    });
    await vi.waitFor(() => expect(host.features.value.length).toBe(3));
    host.moment('menu');
    host.features.value[0]!.ctx.moment('dropped');
    expect(heard).toEqual(['a menu', 'c menu', 'a dropped', 'c dropped']);
    expect(console.error).toHaveBeenCalledTimes(2);
  });
});
