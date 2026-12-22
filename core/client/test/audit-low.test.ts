// The audit's small findings in the page (0243), each shown fixed: the mounts kept for panes' tabs bounded, a version
// asked for in a pane gone shown in none, and the peers read once for every section showing them.
import { afterEach, describe, expect, it, vi } from 'vitest';

// TanStack Query (0363) takes a page with no window for a server, and polls nothing there: a window, before it loads,
// that is listened to (the library that drags files, loaded with the versions, listens as it loads).
vi.hoisted(() => {
  (globalThis as { window?: unknown }).window ??= Object.assign(globalThis, { addEventListener: () => undefined, removeEventListener: () => undefined });
});
import { createRenderer, defineComponent, h, ref, shallowRef } from 'vue';
import type { CommitInfo, HostApi, PeersInfo } from '../src/api.js';
import { cachedMount, keepMount, MOUNTS_KEPT } from '../src/mountCache.js';
import { VueQueryPlugin } from '@tanstack/vue-query';
import { makeQueryClient } from '../src/forApi.js';
import { usePeers } from '../src/polling.js';
import { testShellState, withShellState } from '../src/shellState.js';
import { useVersions, type VersionsContext, type Viewing } from '../src/versions.js';

afterEach(() => {
  vi.useRealTimers();
});

describe('the mounts kept for panes’ tabs', () => {
  it('keep the most recently used, not every one made in the session', () => {
    const kept = new Map<string, number>();
    for (let i = 0; i < MOUNTS_KEPT + 10; i++) {
      keepMount(kept, `tab ${i}`, i);
      // The first, still shown, is used again each time the panes are drawn.
      expect(cachedMount(kept, 'tab 0')).toBe(0);
    }
    expect(kept.size).toBe(MOUNTS_KEPT);
    expect(cachedMount(kept, 'tab 0')).toBe(0);
    expect(cachedMount(kept, 'tab 1')).toBeUndefined();
    expect(cachedMount(kept, `tab ${MOUNTS_KEPT + 9}`)).toBe(MOUNTS_KEPT + 9);
  });
});

describe('a version asked for in a pane gone', () => {
  it('is shown in no pane: the fallback every pane not made yet shares is left alone', async () => {
    const noPane = { viewing: null as Viewing | null, viewAsked: 0 };
    const textAt = vi.fn(async () => 'then');
    const state = testShellState({ api: shallowRef({ textAt, fileText: textAt } as unknown as HostApi) });
    const versions = withShellState(state, () => useVersions({
      paneOf: () => noPane,
      noPane,
      pathOf: () => 'notes.md',
    } as unknown as VersionsContext));
    await versions.view({ hash: 'abc', path: 'notes.md' } as CommitInfo);
    expect(noPane.viewing).toBeNull();
    expect(textAt).not.toHaveBeenCalled();
  });
});

/** Vue without a page: components mounted into plain objects, their lifecycle run as in the app. */
function mountBare(component: ReturnType<typeof defineComponent>) {
  type El = { children: El[]; parent: El | null };
  const el = (): El => ({ children: [], parent: null });
  const { createApp } = createRenderer<El, El>({
    insert: (child, parent, anchor) => {
      if (child.parent) child.parent.children = child.parent.children.filter((c) => c !== child);
      child.parent = parent;
      const at = anchor ? parent.children.indexOf(anchor) : -1;
      if (at < 0) parent.children.push(child);
      else parent.children.splice(at, 0, child);
    },
    remove: (child) => {
      if (child.parent) child.parent.children = child.parent.children.filter((c) => c !== child);
      child.parent = null;
    },
    createElement: el,
    createText: el,
    createComment: el,
    setText: () => undefined,
    setElementText: () => undefined,
    parentNode: (node) => node.parent,
    nextSibling: (node) => (node.parent ? (node.parent.children[node.parent.children.indexOf(node) + 1] ?? null) : null),
    patchProp: () => undefined,
  });
  const app = createApp(component);
  // As the page does (index.ts): what Settings reads of a host kept by TanStack Query (0363).
  app.use(VueQueryPlugin, { queryClient: makeQueryClient() });
  app.mount(el());
  return app;
}

describe('the peers, shown in two sections at once', () => {
  it('are read once for both, and no longer once both are gone', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] });
    const info = { devices: [] } as unknown as PeersInfo;
    const peers = vi.fn(async () => info);
    const api = { peers } as unknown as HostApi;
    const seen: (PeersInfo | null)[][] = [[], []];
    const Section = (i: number) => defineComponent({
      setup() {
        const { info: shown } = usePeers(() => api);
        return () => {
          seen[i]!.push(shown.value);
          return h('section');
        };
      },
    });
    const both = ref(true);
    const app = mountBare(defineComponent({ setup: () => () => (both.value ? [h(Section(0)), h(Section(1))] : null) }));
    await vi.advanceTimersByTimeAsync(0);
    expect(peers).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(3000);
    expect(peers).toHaveBeenCalledTimes(2);
    // Both show what was read.
    expect(seen[0]!.at(-1)).toBe(info);
    expect(seen[1]!.at(-1)).toBe(info);
    app.unmount();
    await vi.advanceTimersByTimeAsync(9000);
    expect(peers).toHaveBeenCalledTimes(2);
  });
});
