// What the main area shows in a document's place (App.vue's): a folder in one of the folder views components give
// (0096: a corkboard, an outline), files chosen together (0150), or a component's own page (0179); each pane's drawn
// once for each, and the way back from a document in a folder shown in a view of its own (0167).
import { computed, type ShallowRef } from 'vue';
import { browserStorage, type OpenIn } from '@kuraa/feature-kit/client';
import type { Json } from '@kuraa/feature-kit';
import type { FeatureHost } from './featureHost.js';
import * as L from './layout.js';
import { cachedMount, keepMount } from './mountCache.js';
import { folderViewContext, pageContext, type NavigationApp, type NavigationEvents } from './navigation.js';

export interface FolderViewsContext {
  layout: ShallowRef<L.Layout>;
  tabOf: (group: string) => L.Tab | null;
  /** The components' pages and folder views in use (the features' runtime). */
  fh: Pick<FeatureHost, 'pages' | 'folderViews'>;
  openTarget: (target: L.TabTarget, o?: { in?: OpenIn; group?: string }) => void;
  openFolderTab: (target: Extract<L.TabTarget, { kind: 'folder' }>, how?: OpenIn) => void;
  /** Navigation as components are given it, with its events, for a view's or a page's context. */
  navApp: NavigationApp;
  navEvents: NavigationEvents;
}

/** The folder view last shown, in this browser: a folder clicked in the tree is shown in it again. */
const LAST_FOLDER_VIEW = 'kuraa:folder-view';
/** The folder view last shown for files chosen together, in this browser (0150). */
const LAST_SELECTION_VIEW = 'kuraa:selection-view';

export function useFolderViews(ctx: FolderViewsContext) {
  const { layout, tabOf, fh, openTarget, openFolderTab, navApp, navEvents } = ctx;

  /**
   * What the main area shows instead of a document (0096): a folder, in one of
   * the folder views components give (a corkboard, an outline): the active pane's tab, where it is one.
   */
  const mainView = computed(() => {
    const t = tabOf(layout.value.active);
    return t?.kind === 'folder' ? { key: t.view, folder: t.folder, ...(t.paths ? { paths: t.paths } : {}) } : null;
  });
  /**
   * Or a page of a component's own (0179: an item of a reference library, whole), by its feature's id and its own
   * (`feature:page`), with what it shows: the active pane's tab, where it is one (0178).
   */
  const mainPage = computed(() => {
    const t = tabOf(layout.value.active);
    return t?.kind === 'page' ? { key: t.page, arg: t.arg } : null;
  });
  /**
   * A feature's page shown in the main area, in a document's place (0179): as a file is opened (0192), in place of
   * what the active pane shows unless said otherwise (`keep`, 0185's, a tab of its own), named by its `arg`'s `title`
   * where it has one. Whether it was (the feature has none such, else).
   */
  function showPage(feature: string, page: string, arg: Json, o: { keep?: boolean; in?: OpenIn } = {}): boolean {
    const key = `${feature}:${page}`;
    if (!fh.pages.value.some((p) => p.key === key)) return false;
    openTarget({ kind: 'page', page: key, arg }, { in: o.in ?? (o.keep ? 'tab' : 'here') });
    return true;
  }
  /** A pane's page (0179), drawn anew only for another page, what it shows, or component: made once for each and kept. */
  const pageMounts = new Map<string, { entry: unknown; mount: (el: HTMLElement) => () => void }>();
  function pageMountOf(t: L.Tab | null): ((el: HTMLElement) => () => void) | null {
    if (t?.kind !== 'page') return null;
    const entry = fh.pages.value.find((p) => p.key === t.page);
    if (!entry) return null;
    const id = `${t.page}|${JSON.stringify(t.arg)}`;
    const had = cachedMount(pageMounts, id);
    if (had && had.entry === entry) return had.mount;
    const arg = t.arg;
    const mount = (el: HTMLElement) => entry.page.mount(el, pageContext(entry.active.ctx, navApp, navEvents, arg));
    keepMount(pageMounts, id, { entry, mount });
    return mount;
  }
  function showFolder(folder: string, key?: string, how?: OpenIn): boolean {
    folder = folder.replace(/\/+$/, '');
    // Those offered for this folder (0142: a set's list only for a set), the one asked for, else one that is first for
    // it (a set in its list), else the one last shown, else the first.
    const views = offeredViews(folder);
    const last = browserStorage().local.get(LAST_FOLDER_VIEW);
    const asked = views.find((v) => v.key === key);
    const first = asked ? undefined : views.find((v) => {
      try {
        return v.view.first?.(folder) === true;
      } catch {
        return false;
      }
    });
    const found = asked ?? first ?? views.find((v) => v.key === last) ?? views[0];
    if (!found) return false;
    // What was chosen is remembered, not what the folder chose for itself: a set's list is no folder's view but a set's.
    if (!first) browserStorage().local.set(LAST_FOLDER_VIEW, found.key);
    openFolderTab({ kind: 'folder', view: found.key, folder }, how);
    return true;
  }
  /**
   * Several files and folders chosen in navigation shown together in the main area (0150), in a folder view that offers
   * selections: the one asked for, else the one last shown for a selection, else the first.
   */
  function showFiles(paths: string[], key?: string, how?: OpenIn): boolean {
    const views = selectionViews();
    const last = browserStorage().local.get(LAST_SELECTION_VIEW);
    const found = views.find((v) => v.key === key) ?? views.find((v) => v.key === last) ?? views[0];
    if (!found || !paths.length) return false;
    browserStorage().local.set(LAST_SELECTION_VIEW, found.key);
    openFolderTab({ kind: 'folder', view: found.key, folder: '', paths: [...paths] }, how);
    return true;
  }
  /** The folder views offered for files chosen together (0150). */
  const selectionViews = () => fh.folderViews.value.filter((v) => v.view.selection === true);
  /** The folder views offered for a folder (0142); where some say they are its only ones, those alone (0164: a set's list). */
  function offeredViews(folder: string) {
    const asks = (v: (typeof fh.folderViews.value)[number], q: 'offers' | 'only', absent: boolean) => {
      try {
        return v.view[q]?.(folder) ?? absent;
      } catch {
        return false;
      }
    };
    const offered = fh.folderViews.value.filter((v) => asks(v, 'offers', true));
    const only = offered.filter((v) => asks(v, 'only', false));
    return only.length ? only : offered;
  }
  /**
   * The way back from a document in a folder that is shown in a view of its own (0167: a document in a set, its list):
   * the folders above the document, from the workspace down, the workspace itself left out (it is navigation's), each
   * shown when clicked. None for a document in any other folder.
   */
  function crumbsOf(p: string | null): { path: string; name: string }[] {
    const at = p?.lastIndexOf('/') ?? -1;
    if (at < 0) return [];
    const folder = p!.slice(0, at);
    const own = offeredViews(folder).some((v) => {
      try {
        return v.view.first?.(folder) === true;
      } catch {
        return false;
      }
    });
    if (!own) return [];
    const parts = folder.split('/');
    return parts.map((name, i) => ({ path: parts.slice(0, i + 1).join('/'), name }));
  }
  /** The folder view shown in the active pane, while it is one of a feature in use. */
  const shownFolderView = computed(() => {
    const m = mainView.value;
    const entry = m ? fh.folderViews.value.find((v) => v.key === m.key) : undefined;
    return m && entry ? { ...m, entry } : null;
  });
  /** A pane's folder view (0178), drawn anew only for another folder, view or component: made once for each and kept. */
  const folderMounts = new Map<string, { entry: unknown; mount: (el: HTMLElement) => () => void }>();
  function folderMountOf(t: L.Tab | null): ((el: HTMLElement) => () => void) | null {
    if (t?.kind !== 'folder') return null;
    const entry = fh.folderViews.value.find((v) => v.key === t.view);
    if (!entry) return null;
    const { folder, view: key, paths } = t;
    const id = `${key}|${folder}|${paths?.join('\n') ?? ''}`;
    const had = cachedMount(folderMounts, id);
    if (had && had.entry === entry) return had.mount;
    const mount = (el: HTMLElement) => entry.view.mount(el, folderViewContext(entry.active.ctx, navApp, navEvents, {
      folder,
      key,
      // Files chosen together (0150): the views that offer selections; else the folder's.
      views: () => (paths ? selectionViews() : offeredViews(folder)).map((v) => ({ key: v.key, label: v.view.label })),
      selection: paths ?? null,
    }));
    keepMount(folderMounts, id, { entry, mount });
    return mount;
  }

  return { mainView, mainPage, showPage, pageMountOf, showFolder, showFiles, crumbsOf, shownFolderView, folderMountOf };
}
