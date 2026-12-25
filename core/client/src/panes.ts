// The main area's panes (0178, App.vue's): groups of tabs in a tree of splits (layout.ts), and each group's own beside
// its tabs. The active group's tab shown is what is open; each pane's document, as its surface gives it, is
// documentTabs.ts'.
import { computed, reactive, shallowReactive, shallowRef, watch, type Ref } from 'vue';
import * as L from './layout.js';
import type { RoomStatus } from './types.js';
import type { Viewing } from './versions.js';

/**
 * Each group's own, beside its tabs: a past version shown in its place; its Source view, as the person switched it for
 * the document shown (null: as its format opens, 1019); who may change its file is paneAccess.ts'.
 */
export interface Pane {
  viewing: Viewing | null;
  source: boolean | null;
  viewAsked: number;
}

/**
 * The panes as the window's shared state gives them (0635: ShellState's `panes`), by group: its own (`noPane` for one
 * there is not), its tab shown, that tab's file; and what a tab's place (0178) is kept by.
 */
export interface PaneLookups {
  paneOf: (group: string) => Pane;
  noPane: Pane;
  tabOf: (group: string) => L.Tab | null;
  pathOf: (group: string) => string | null;
  placeKey: (tab: string, t: L.TabTarget) => string;
  placeKeyOf: (t: L.Tab | null) => string | null;
}

/** A pane of its own, nothing shown in its place. */
export const newPane = (): Pane => reactive({ viewing: null, source: null, viewAsked: 0 }) as Pane;

/** The lookups of `layout`'s panes, each group's own given by `paneOf`. */
export function paneLookups(layout: Readonly<Ref<L.Layout>>, paneOf: (group: string) => Pane, noPane: Pane): PaneLookups {
  /** A group's tab shown, and the file it shows (null for a folder's view, or none). */
  const tabOf = (group: string): L.Tab | null => L.shownTab(layout.value.groups[group]);
  /** What a tab's place (0178) is kept by: the tab, and what it shows (0192). */
  const placeKey = (tab: string, t: L.TabTarget): string => `${tab}|${JSON.stringify(L.targetOf(t))}`;
  const placeKeyOf = (t: L.Tab | null): string | null => (t ? placeKey(t.id, t) : null);
  const pathOf = (group: string): string | null => {
    const t = tabOf(group);
    return t?.kind === 'file' ? t.path : null;
  };
  return { paneOf, noPane, tabOf, pathOf, placeKey, placeKeyOf };
}

export interface PanesContext {
  /** A pane's room's standing, by its group, as the core keeps it (rooms.ts): null while it has none open. */
  standing: (group: string) => RoomStatus | null;
  /** Whether a file opens in the Source view, as its format does where you are (1019). */
  opensAsSource: (path: string) => boolean;
}

export function usePanes(ctx: PanesContext) {
  /**
   * The main area's panes (0178): groups of tabs in a tree of splits (layout.ts). The active group's tab shown is
   * what is open: a document (`path`), or a folder in one of the folder views (`mainView`).
   */
  const layout = shallowRef<L.Layout>(L.single());
  const panes = shallowReactive(new Map<string, Pane>());
  /** A group's own: made with it, gone with it. */
  watch(() => Object.keys(layout.value.groups).join('\n'), () => {
    const ids = new Set(Object.keys(layout.value.groups));
    for (const id of ids) if (!panes.has(id)) panes.set(id, newPane());
    for (const id of [...panes.keys()]) if (!ids.has(id)) panes.delete(id);
  }, { immediate: true });
  const NO_PANE = newPane();
  const lookups = paneLookups(layout, (group: string): Pane => panes.get(group) ?? NO_PANE, NO_PANE);
  const { paneOf, tabOf, placeKey, placeKeyOf, pathOf } = lookups;
  const activePane = computed(() => paneOf(layout.value.active));
  /** The open document: the active group's file. */
  const path = computed(() => pathOf(layout.value.active));
  /** The active pane's room's standing, as the core keeps it. */
  const status = computed(() => ctx.standing(layout.value.active));
  /** The active pane's, as one value to read and set. */
  const viewing = computed({ get: () => activePane.value.viewing, set: (v) => (activePane.value.viewing = v) });
  /** A pane's document is shown in the Source view: as the person switched it there, else as its format opens. */
  const sourceIn = (group: string): boolean => {
    const p = pathOf(group);
    return !!p && (paneOf(group).source ?? ctx.opensAsSource(p));
  };
  const showSource = computed({ get: () => sourceIn(layout.value.active), set: (v) => (activePane.value.source = v) });

  // A pane shows another tab: what it had of the one before (a past version, the view it was switched to) goes.
  watch(() => L.groupsShown(layout.value).map((g) => `${g}:${placeKeyOf(tabOf(g)) ?? ''}`).join('\n'), (now, was) => {
    const before = new Set((was ?? '').split('\n'));
    for (const line of now.split('\n')) {
      if (before.has(line)) continue;
      const p = panes.get(line.slice(0, line.indexOf(':')));
      if (!p) continue;
      p.viewing = null;
      p.source = null;
    }
  });

  return { layout, panes, lookups, NO_PANE, paneOf, tabOf, placeKey, placeKeyOf, pathOf, path, status, viewing, sourceIn, showSource };
}
