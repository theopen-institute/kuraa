// The panes and where you were in each tab, kept for you in this browser per workspace (0178, App.vue's): read as a
// workspace is shown, written as they change, followed through a rename or move, and put back as a tab is shown.
import { nextTick, onBeforeUnmount, shallowRef, watch } from 'vue';
import { browserStorage, type Json } from '@kuraa-writer/page-kit';
import { joinedIn } from './joinedPanes.js';
import * as L from './layout.js';
import { useShellState } from './shellState.js';

/** The file this tab had open, per workspace, before the main area had panes: opened as the first tab, once. */
const OPEN_KEY = 'kuraa:open-file';
/** The main area's panes, per workspace, kept for you in this browser (0178). */
const LAYOUT_KEY = 'kuraa:layout';

/**
 * Where you were in each tab (0178), by tab and what it showed (0192: a tab goes back to where it was): a document's
 * place (as its surface keeps it, 0423 §3: the editor's selection, where the focus was, how far it was scrolled), or how
 * far a folder's view was scrolled. Put back as the tab
 * shows it again, in its pane, by Back, or after a reload; kept for you in this browser, per workspace, beside the
 * panes.
 */
export type TabPlace = { editor?: Json; scroll?: number; shown?: unknown };
const PLACES_KEY = 'kuraa:tab-places';

/**
 * The window's shared state (0635) gives the rest: the host, the workspace chosen (whose panes these are), the panes; the
 * new documents with no file yet (not kept, 0097), the renames not yet answered (kept as made), and the file list told the
 * panes were read as kept from before (it closes the tabs of files gone since), late-bound.
 */
export interface TabPlacesContext {
  /** Each pane's document's place kept now, before a rename moves its tab (documentTabs.ts). */
  keepPlaces: () => void;
  /** This window was opened for one thing (1016): its panes, and where you were in them, are its own, not the workspace's. */
  own?: { id: string; workspace?: string; shows: L.TabTarget } | null;
  /** Told once the tabs have followed a file or folder renamed or moved: what they show is as it was, under another name. */
  followed?: () => void;
}

/** Gives the window's shared state the tabs following a rename and the panes kept (followRename, keepLayout). */
export function useTabPlaces(ctx: TabPlacesContext) {
  const state = useShellState();
  const { api, chosen, layout } = state;
  const { tabOf, placeKey, placeKeyOf } = state.panes;

  /** Where the panes and their places are kept: this browser, for the workspace; a window of its own's, in its tab. */
  const store = () => (ctx.own ? browserStorage().tab : browserStorage().local);
  const mine = (key: string) => (ctx.own ? `${key}:window:${ctx.own.id}` : key);

  let tabPlaces = new Map<string, TabPlace>();
  function readPlaces(key: string): Map<string, TabPlace> {
    try {
      const kept = JSON.parse(store().get(mine(key)) ?? '{}') as Record<string, TabPlace>;
      return new Map(Object.entries(kept));
    } catch {
      return new Map();
    }
  }
  let placesTimer: ReturnType<typeof setTimeout> | undefined;
  /** A tab's place, as told; kept a moment later (only the tabs there still are). */
  function keepPlace(key: string, place: TabPlace) {
    tabPlaces.set(key, { ...tabPlaces.get(key), ...place });
    clearTimeout(placesTimer);
    placesUnsaved = true;
    placesTimer = setTimeout(savePlaces, 400);
  }
  let placesUnsaved = false;
  /** The tabs' places written for this browser: a moment after the last change, or at once as the page is left (0214). */
  function savePlaces() {
    clearTimeout(placesTimer);
    if (layoutOf !== layoutKey()) return;
    writePlaces();
  }
  /** The same, under the key of the workspace whose panes are shown (`layoutOf`), as they are left too. */
  function writePlaces() {
    if (!placesUnsaved || !layoutOf) return;
    placesUnsaved = false;
    // Only for what the tabs there are show, or may go back or forward to.
    const keys = new Set(Object.values(layout.value.groups).flatMap((g) => g.tabs.flatMap((t) => [t, ...(t.back ?? []), ...(t.forward ?? [])].map((x) => placeKey(t.id, x)))));
    for (const k of [...tabPlaces.keys()]) if (!keys.has(k)) tabPlaces.delete(k);
    store().set(mine(`${PLACES_KEY}:${layoutOf.slice(LAYOUT_KEY.length + 1)}`), JSON.stringify(Object.fromEntries(tabPlaces)));
  }
  // Left (reloaded, closed, hidden): what was kept a moment ago is not lost to the wait.
  const placesOnHide = () => savePlaces();
  window.addEventListener('pagehide', placesOnHide);
  const placesOnHidden = () => {
    if (document.visibilityState === 'hidden') savePlaces();
  };
  document.addEventListener('visibilitychange', placesOnHidden);
  onBeforeUnmount(() => {
    clearTimeout(placesTimer);
    window.removeEventListener('pagehide', placesOnHide);
    document.removeEventListener('visibilitychange', placesOnHidden);
  });
  /** A tab's place, as kept, by its key. */
  const tabPlace = (key: string): TabPlace | undefined => tabPlaces.get(key);
  /**
   * The tabs follow a file or folder renamed or moved (L.renamed), and where the person was in each with them (kept by
   * what the tab shows): the documents shown tell where they are first, as a renamed one's editor is a new one, opened
   * where its tab says.
   */
  function followRename(from: string, to: string, skip?: (t: L.Tab) => boolean) {
    const was = layout.value;
    ctx.keepPlaces();
    layout.value = L.renamed(was, from, to, skip);
    for (const m of L.movedTargets(was, layout.value)) {
      const key = placeKey(m.tab, m.from);
      const place = tabPlaces.get(key);
      if (!place) continue;
      tabPlaces.delete(key);
      keepPlace(placeKey(m.tab, m.to), place);
    }
    ctx.followed?.();
  }
  /**
   * A document's place to put back as its tab shows it: the focus with it only in the active pane, which is the one
   * worked in (an editor's place says where the focus was, `focus`).
   */
  function placeOf(tab: string, path: string, active: boolean): Json | null {
    const p = tabPlaces.get(placeKey(tab, { kind: 'file', path }))?.editor;
    if (p === undefined || p === null) return null;
    return active || typeof p !== 'object' || Array.isArray(p) ? p : { ...p, focus: null };
  }
  /** A document's place, as its surface keeps it for its tab. */
  const keepDocumentPlace = (tab: string, path: string, place: Json) => keepPlace(placeKey(tab, { kind: 'file', path }), { editor: place });
  /** A folder view's scroll put back as its tab is shown (0178): once what it shows is tall enough, or after a second and a half. */
  function restoreFolderScroll(group: string, key: string) {
    const want = tabPlaces.get(key)?.scroll;
    if (!want) return;
    const started = Date.now();
    const tryIt = () => {
      if (placeKeyOf(tabOf(group)) !== key) return;
      const el = document.querySelector<HTMLElement>(`[data-group="${group}"] .folder-view`);
      if (el && el.scrollHeight - el.clientHeight >= want) el.scrollTop = want;
      else if (Date.now() - started < 1500) requestAnimationFrame(tryIt);
      else if (el) el.scrollTop = want;
    };
    requestAnimationFrame(tryIt);
  }
  // A pane shows a folder's view: its scroll as it was.
  watch(() => Object.values(layout.value.groups).map((g) => `${g.id}:${placeKeyOf(L.shownTab(g)) ?? ''}`).join('\n'), (now, was) => {
    const before = new Set((was ?? '').split('\n'));
    for (const line of now.split('\n')) {
      if (before.has(line)) continue;
      const at = line.indexOf(':');
      const g = line.slice(0, at);
      const key = line.slice(at + 1);
      if (g && key && (tabOf(g)?.kind === 'folder' || tabOf(g)?.kind === 'page')) void nextTick(() => restoreFolderScroll(g, key));
    }
  }, { immediate: true });
  /** A folder view scrolled: kept for its tab. */
  function folderScrolled(group: string, e: Event) {
    const el = e.target as HTMLElement | null;
    const t = tabOf(group);
    if (!el?.classList?.contains('folder-view') || (t?.kind !== 'folder' && t?.kind !== 'page')) return;
    keepPlace(placeKey(t.id, t), { scroll: el.scrollTop });
  }

  // The panes, per workspace, kept for you in this browser (0178): a reload, or the app opened again, shows them as
  // they were left. Before there were panes, a tab kept its open file: that is the first tab, once.
  const layoutKey = () => `${LAYOUT_KEY}:${chosen.value ?? api.value.baseUrl}`;
  /** A source taken from the workspace left into the next one's panes, as they are read (0605: `carryInto`). */
  let carrying: { target: L.TabTarget; place?: TabPlace } | null = null;
  /** Which workspace's panes are shown: kept only under its own key, and only once they were read for it. */
  let layoutOf: string | null = null;
  /** The same, as the workspace: what the browser's Back and Forward (0395) keep a place in. */
  const panesOf = shallowRef<string | null>(null);
  // Another workspace chosen, by whatever chose it (its scope made anew, 1000 R6, A14): the panes of the one left kept
  // for it, then the next one's read. Left only once the next is chosen, never before: one that is not chosen after all
  // (its list not read, it cannot be opened) leaves the one open as it was.
  watch(state.scope, (_scope, was) => {
    if (was) leaveLayout();
    const key = layoutKey();
    let kept = L.parse(store().get(mine(key)));
    // A window of its own (1016): what it was opened for, alone, in its workspace; nothing in another chosen there.
    if (!kept && ctx.own) kept = !ctx.own.workspace || ctx.own.workspace === chosen.value ? L.single(ctx.own.shows) : L.single();
    if (!kept) {
      const open = browserStorage().tab.get(`${OPEN_KEY}:${api.value.baseUrl}`);
      kept = open ? L.single({ kind: 'file', path: open }) : L.single();
    }
    const source = carrying;
    carrying = null;
    const placed = source ? L.carried(kept, source.target) : null;
    layout.value = placed?.layout ?? kept;
    layoutOf = key;
    panesOf.value = key.slice(LAYOUT_KEY.length + 1);
    state.layoutRestored();
    tabPlaces = readPlaces(`${PLACES_KEY}:${key.slice(LAYOUT_KEY.length + 1)}`);
    if (placed && source?.place) keepPlace(placeKey(placed.tab, source.target), source.place);
  }, { immediate: true });
  // A draft is not kept (0097): reloaded, a blank one again; once it has its file, it is. Nor is a peek (0490): reloaded,
  // the page it was over. Panes joined into one where one is seen at a time (joinedPanes.ts) are kept as they were before
  // (1000 R6): what was joined is the workspace's scope's, gone as it is left, and they are joined again as they are read.
  function keepLayout() {
    if (layoutOf !== layoutKey()) return;
    const joined = joinedIn(state.scope.value);
    const shape = joined.length ? L.unjoin(L.closePeek(layout.value), [...joined]) : L.closePeek(layout.value);
    let kept = L.closeWhere(shape, (t) => t.kind === 'making' || (t.kind === 'file' && state.drafts().has(t.path)));
    for (const m of state.renaming()) kept = L.renamed(kept, m.from, m.to);
    store().set(mine(layoutOf), JSON.stringify(kept));
  }
  /**
   * A divider being dragged (`holdLayout(true)`): the panes kept once it is let go, not written at every move of the
   * pointer; kept a moment after the last, should it never say it was let go.
   */
  let held = false;
  let heldTimer: ReturnType<typeof setTimeout> | undefined;
  watch([layout, () => state.drafts()], () => {
    clearTimeout(heldTimer);
    if (held) heldTimer = setTimeout(keepLayout, 500);
    else keepLayout();
  });
  function holdLayout(on: boolean) {
    held = on;
    if (on) return;
    clearTimeout(heldTimer);
    keepLayout();
  }
  onBeforeUnmount(() => clearTimeout(heldTimer));
  /**
   * The open workspace left, as another is chosen: the panes as they were stay kept for it, and where you were in each
   * open document, kept now and written under its key, as followRename does: once the panes are gone, a place told late
   * would land in the next workspace's places, and be pruned there.
   */
  function leaveLayout() {
    ctx.keepPlaces();
    writePlaces();
    clearTimeout(placesTimer);
    layoutOf = null;
  }
  /**
   * The tab to take into the next workspace's panes as it is chosen now (0605: one of yours, *Into ▾*): of those shown
   * that `carry` says, the active pane's, else the first in reading order; shown in the next one's panes as they are
   * read, with where you were.
   */
  function carryInto(carry: (t: L.Tab) => boolean) {
    ctx.keepPlaces();
    const l = layout.value;
    const shown = [l.active, ...L.groupOrder(l)].map((g) => L.shownTab(l.groups[g])).find((t) => t && carry(t));
    const place = shown ? tabPlaces.get(placeKey(shown.id, shown)) : undefined;
    carrying = shown ? { target: L.targetOf(shown), ...(place ? { place } : {}) } : null;
  }

  state.give({ followRename, keepLayout });
  return { tabPlace, keepPlace, keepDocumentPlace, followRename, placeOf, folderScrolled, keepLayout, carryInto, holdLayout, panesOf };
}
