// How features stand, asked of the host: no answer is not "no features" (0189).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextTick, ref, shallowRef } from 'vue';
import { defineClientFeature, type FeatureStatus } from '@kuraa/feature-kit/client';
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
    const a = defineClientFeature({ id: 'a', activate: () => { started++; return () => { stopped++; }; } });
    const host = useFeatureHost({
      clients: () => ({ a }), api, ready: ref(true), person: () => ({ name: 'Ada', email: '', color: '#000' }), notify: () => undefined,
      ui: {} as never, openFile: () => undefined, openMatch: () => undefined, moveFile: async () => undefined, documentShown: () => false, typeOf: () => undefined,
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

  it('do not start again at every change after their activate throws, until they go out of use and come back (0189)', async () => {
    let attempts = 0;
    const a = defineClientFeature({
      id: 'a',
      activate: (ctx) => {
        attempts++;
        // Undone with it, though it never got to say how to stop.
        ctx.onMessage(() => undefined);
        throw new Error('cannot start');
      },
    });
    const b = defineClientFeature({ id: 'b' });
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let list = [status('a')];
    const api = shallowRef<HostApi>({ features: async () => list } as unknown as HostApi);
    const host = useFeatureHost({
      clients: () => ({ a, b }), api, ready: ref(true), person: () => ({ name: 'Ada', email: '', color: '#000' }), notify: () => undefined,
      ui: {} as never, openFile: () => undefined, openMatch: () => undefined, moveFile: async () => undefined, documentShown: () => false, typeOf: () => undefined,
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

  it('give the core’s own menu where the layout could not draw itself, not an empty column (0189)', async () => {
    const nav = defineClientFeature({ id: 'nav', layout: { id: 'side', label: 'Side', navigation: true, mount: () => { throw new Error('cannot draw'); } } });
    const api = shallowRef<HostApi>({ features: async () => [status('nav')] } as unknown as HostApi);
    const host = useFeatureHost({
      clients: () => ({ nav }), api, ready: ref(true), person: () => ({ name: 'Ada', email: '', color: '#000' }), notify: () => undefined,
      ui: {} as never, openFile: () => undefined, openMatch: () => undefined, moveFile: async () => undefined, documentShown: () => false, typeOf: () => undefined,
    });
    await host.load();
    await nextTick();
    expect(host.layout.value?.feature.id).toBe('nav');
    expect(host.fallback.value).toBe(false);
    host.layoutCouldNotDraw('nav:side');
    expect(host.fallback.value).toBe(true);
    host.dispose();
  });
});
