// Where you were in each tab, kept per workspace (0178, tabPlaces.ts): not lost to switching workspace (0613 L16).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, nextTick, ref, shallowRef } from 'vue';
import type { Json } from '@kuraa-writer/page-kit';
import type { HostApi } from '../src/api.js';
import * as L from '../src/layout.js';
import { useJoinedPanes } from '../src/joinedPanes.js';
import { useTabPlaces } from '../src/tabPlaces.js';
import { testShellState, withShellState } from '../src/shellState.js';

/** A page's storage and events, as much as the panes' keeping reads. */
function aPage() {
  const store = () => {
    const kept = new Map<string, string>();
    return {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => void kept.set(k, String(v)),
      removeItem: (k: string) => void kept.delete(k),
      key: (i: number) => [...kept.keys()][i] ?? null,
      get length() {
        return kept.size;
      },
    };
  };
  const events = { addEventListener: () => undefined, removeEventListener: () => undefined };
  Object.assign(globalThis, { localStorage: store(), sessionStorage: store(), window: { ...events }, document: { ...events, visibilityState: 'visible' } });
}

const placeKey = (tab: string, t: L.TabTarget) => `${tab}|${JSON.stringify(L.targetOf(t))}`;

describe('where you were in an open document', () => {
  beforeEach(() => {
    aPage();
    // onBeforeUnmount outside a component: said, and nothing else.
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('is kept for its workspace as another is opened, and put back on coming back to it (0613 L16)', async () => {
    vi.useFakeTimers();
    const w1 = L.single({ kind: 'file', path: 'a.md' });
    localStorage.setItem('kuraa:layout:w1', JSON.stringify(w1));
    localStorage.setItem('kuraa:layout:w2', JSON.stringify(L.single({ kind: 'file', path: 'b.md' })));
    const tab = w1.groups[w1.active]!.tabs[0]!.id;
    const api = shallowRef({ baseUrl: 'http://host' } as HostApi);
    const chosen = ref<string | null>('w1');
    // The open document's editor: says where it is only when asked (documentTabs' keepNow), or as it changes.
    let editorAt: Json = { anchor: 5 };
    const scope = effectScope();
    const places = scope.run(() => withShellState(testShellState({ api, chosen }), () => {
      const p = useTabPlaces({
        tabOf: () => null,
        placeKey,
        placeKeyOf: (t) => (t ? placeKey(t.id, t) : null),
        keepPlaces: () => p.keepDocumentPlace(tab, 'a.md', editorAt),
      });
      return p;
    }))!;
    expect(places.panesOf.value).toBe('w1');
    // Moved a moment ago: told, and not yet written.
    places.keepDocumentPlace(tab, 'a.md', { anchor: 3 });
    editorAt = { anchor: 9 };

    // Another workspace opened: the one left as its scope is let go of, then the next one's panes read (1000 A14).
    chosen.value = 'w2';
    api.value = { baseUrl: 'http://host' } as HostApi;
    await nextTick();
    expect(places.panesOf.value).toBe('w2');
    await vi.advanceTimersByTimeAsync(1000);
    const key = placeKey(tab, { kind: 'file', path: 'a.md' });
    expect(JSON.parse(localStorage.getItem('kuraa:tab-places:w1') ?? '{}')[key]).toEqual({ editor: { anchor: 9 } });
    expect(JSON.parse(localStorage.getItem('kuraa:tab-places:w2') ?? '{}')[key]).toBeUndefined();

    // Back: where it was.
    chosen.value = 'w1';
    api.value = { baseUrl: 'http://host' } as HostApi;
    await nextTick();
    expect(places.placeOf(tab, 'a.md', true)).toEqual({ anchor: 9 });
    scope.stop();
  });
});

describe('panes joined where one is seen at a time (0443)', () => {
  beforeEach(() => {
    aPage();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => vi.restoreAllMocks());

  it('are the open workspace\'s: another\'s panes are not made from them, and its own are beside again on coming back (1000 R6)', async () => {
    const two = L.splitEdge(L.single({ kind: 'file', path: 'x.md' }), 'right', { kind: 'file', path: 'y.md' });
    localStorage.setItem('kuraa:layout:w1', JSON.stringify(two));
    localStorage.setItem('kuraa:layout:w2', JSON.stringify(L.single({ kind: 'file', path: 'z.md' })));
    const api = shallowRef({ baseUrl: 'http://host' } as HostApi);
    const chosen = ref<string | null>('w1');
    const narrow = ref(true);
    const state = testShellState({ api, chosen });
    const open = async (id: string) => {
      chosen.value = id;
      api.value = { baseUrl: 'http://host' } as HostApi;
      await nextTick();
      await nextTick();
    };
    // Each pane's files, in order of panes; in a pane, by name (joined, the pane last worked in has its own first).
    const paths = () => L.groupOrder(state.layout.value).map((g) => state.layout.value.groups[g]!.tabs.map((t) => (t.kind === 'file' ? t.path : t.kind)).sort());
    const scope = effectScope();
    scope.run(() => withShellState(state, () => {
      useTabPlaces({ tabOf: () => null, placeKey, placeKeyOf: (t) => (t ? placeKey(t.id, t) : null), keepPlaces: () => undefined });
      useJoinedPanes(() => narrow.value);
    }));
    await nextTick();
    // Narrow: the first workspace's two panes are one; kept as two.
    expect(paths()).toEqual([['x.md', 'y.md']]);
    expect(L.groupOrder(L.parse(localStorage.getItem('kuraa:layout:w1'))!)).toHaveLength(2);

    // Another workspace, then room for two: its pane is as it was, nothing of the first's made in it.
    await open('w2');
    expect(paths()).toEqual([['z.md']]);
    narrow.value = false;
    await nextTick();
    expect(paths()).toEqual([['z.md']]);

    // Narrow again, back to the first: joined as it is read, and beside again with room for two.
    narrow.value = true;
    await nextTick();
    await open('w1');
    expect(paths()).toEqual([['x.md', 'y.md']]);
    narrow.value = false;
    await nextTick();
    expect(paths()).toEqual([['x.md'], ['y.md']]);
    scope.stop();
  });
});
