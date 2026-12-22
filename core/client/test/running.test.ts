// What the host runs and its run routes as the core gives them to page parts (`kuraa.running`, 1000 M2,
// featureCoreHost.ts): the Code component's runner asks them, you the one who asks.
import { describe, expect, it } from 'vitest';
import { effectScope, nextTick, ref, shallowRef } from 'vue';
import type { RunInfo } from '@kuraa-writer/page-kit';
import type { HostApi } from '../src/api.js';
import { NO_RUN, useCoreHost } from '../src/featureCoreHost.js';

const R = { id: 'r', label: 'R', handles: ['r'], packages: true };
const ada = { name: 'Ada', email: 'ada@example.org', color: '#d33' };

describe('kuraa.running, the core’s', () => {
  it('asks the open workspace’s host, naming you, and says what it runs as that changes', async () => {
    const asked: unknown[] = [];
    const api = shallowRef({
      run: async (req: unknown) => (asked.push(['run', req]), { id: 'x' }),
      installPackages: async (engine: string, refs: string[], by: unknown) => (asked.push(['install', engine, refs, by]), { ok: true }),
      clearRuns: async (path: string, chunk?: unknown) => (asked.push(['clear', path, chunk]), { ok: true }),
    } as unknown as HostApi);
    const run = ref<RunInfo | undefined>(undefined);
    const scope = effectScope();
    const { coreHost } = scope.run(() => useCoreHost({ api, person: () => ada, runInfo: () => run.value }))!;
    const running = coreHost.running;
    // Nothing runs until the host has said.
    expect(running.info()).toEqual(NO_RUN);
    let told = 0;
    const stop = running.onInfo(() => void told++);
    run.value = { enabled: true, engines: [R], allowInstalls: true, environment: null };
    await nextTick();
    expect(told).toBe(1);
    expect(running.info().engines).toEqual([R]);
    // The workspace refreshed with the same: not told again.
    run.value = { enabled: true, engines: [R], allowInstalls: true, environment: null };
    await nextTick();
    expect(told).toBe(1);
    stop();
    run.value = undefined;
    await nextTick();
    expect(told).toBe(1);
    expect(running.info()).toEqual(NO_RUN);

    await running.run({ path: 'a.Rmd', engine: 'r', code: '1', header: 'r', chunk: { label: null, index: 0, codeHash: 'h' } });
    await running.install('r', ['dplyr']);
    await running.clear('a.Rmd');
    expect(asked).toEqual([
      ['run', { path: 'a.Rmd', engine: 'r', code: '1', header: 'r', chunk: { label: null, index: 0, codeHash: 'h' }, by: ada }],
      ['install', 'r', ['dplyr'], ada],
      ['clear', 'a.Rmd', undefined],
    ]);
    scope.stop();
  });
});
