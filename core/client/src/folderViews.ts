// What the main area shows in a document's place (App.vue's): a folder in one of the folder views components give
// (0096: a corkboard, an outline), files chosen together (0150), or a component's own page (0179); each pane's drawn
// once for each, and the way back from a document in a folder shown in a view of its own (0167).
import { computed, ref, shallowReactive } from 'vue';
import { browserStorage, type OpenDocument, type OpenIn } from '@kuraa-writer/page-kit';
import { FEATURE_CATEGORIES, type FeatureCategory, type Json } from '@kuraa-writer/feature-kit';
import type { TreeFile } from './api.js';
import type { FeatureHost } from './featureHost.js';
import * as L from './layout.js';
import { cachedMount, keepMount } from './mountCache.js';
import { folderTab, pageTab, type NavigationApp, type NavigationEvents } from './navigation.js';
import { useShellState } from './shellState.js';

/** The window's shared state (0635) gives the panes. */
export interface FolderViewsContext {
  /** The components' pages and folder views in use (the features' runtime). */
  fh: Pick<FeatureHost, 'pages' | 'folderViews'>;
  openTarget: (target: L.TabTarget, o?: { in?: OpenIn; group?: string }) => void;
  openFolderTab: (target: Extract<L.TabTarget, { kind: 'folder' }>, how?: OpenIn) => void;
  /** Navigation as components are given it, with its events, for a view's or a page's context. */
  navApp: NavigationApp;
  navEvents: NavigationEvents;
  /**
   * The workspace's files as listed, and what one is called (its title as typed), for the way back from a document
   * (0574): the folders' names from the list, a folder's text's title from `nameOf` (0834: the list not made again for
   * each character).
   */
  files: () => readonly TreeFile[];
  nameOf: (p: string) => string;
  /** A file as listed, for its document's icon (0413). */
  fileAt: (p: string) => TreeFile | undefined;
  /** The name of a folder's own text among what is directly in it, as the core says (0147); null for none. */
  folderText: (folder: string, names: readonly string[]) => string | null;
  /** A document opened, as one clicked in the file tree is. */
  openFile: (p: string) => void;
}

/** A step of the way back from a document (0167, 0574): a folder, shown when clicked; or the document it is, opened. */
export interface Crumb {
  path: string;
  name: string;
  /** The folder's own text (0147: the document this one is in), opened when clicked; absent for a folder without. */
  opens?: string;
  /** That text's icon (0413), as its header has it. */
  icon?: string;
}

/** The folder view last shown, in this browser: a folder clicked in the tree is shown in it again. */
const LAST_FOLDER_VIEW = 'kuraa:folder-view';
/** The folder view last shown for files chosen together, in this browser (0150). */
const LAST_SELECTION_VIEW = 'kuraa:selection-view';

/** An editor's command done, by its feature and id: whether it could be. */
export type EditorCommandRun = (feature: string, id: string) => boolean;

export function useFolderViews(ctx: FolderViewsContext) {
  const { layout, panes } = useShellState();
  const { tabOf } = panes;
  const { fh, openTarget, openFolderTab, navApp, navEvents, files, nameOf, fileAt, folderText, openFile } = ctx;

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
  /**
   * A pane's page (0179), drawn anew only for another page, what it shows, or component: made once for each and kept. A
   * component by its contribution itself, the same until it is loaded again (0786): not by the list's entry for it, made
   * anew each time the features in use are worked out again (the workspaces' list read each second as one is copied).
   */
  const pageMounts = new Map<string, { entry: unknown; mount: (el: HTMLElement) => () => void }>();
  function pageMountOf(t: L.Tab | null): ((el: HTMLElement) => () => void) | null {
    if (t?.kind !== 'page') return null;
    const entry = fh.pages.value.find((p) => p.key === t.page);
    if (!entry) return null;
    const id = `${t.page}|${JSON.stringify(t.arg)}`;
    const had = cachedMount(pageMounts, id);
    if (had && had.entry === entry.page) return had.mount;
    const arg = t.arg;
    const mount = (el: HTMLElement) => entry.page.mount(el, pageTab(navApp, navEvents, arg));
    keepMount(pageMounts, id, { entry: entry.page, mount });
    return mount;
  }
  /** The view a folder opens in, asked for or not, and whether it is the folder's own choice. */
  function viewFor(folder: string, key?: string) {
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
    return found && { key: found.key, own: !!first };
  }
  /** A folder as a tab shows it, in the view it opens in: for one dropped on a pane (1118). */
  function folderTarget(folder: string): L.TabTarget | null {
    const found = viewFor(folder);
    return found ? { kind: 'folder', view: found.key, folder } : null;
  }
  function showFolder(folder: string, key?: string, how?: OpenIn): boolean {
    folder = folder.replace(/\/+$/, '');
    const found = viewFor(folder, key);
    if (!found) return false;
    // What was chosen is remembered, not what the folder chose for itself: a set's list is no folder's view but a set's.
    if (!found.own) browserStorage().local.set(LAST_FOLDER_VIEW, found.key);
    openFolderTab({ kind: 'folder', view: found.key, folder }, how);
    return true;
  }
  /**
   * Several files and folders chosen in navigation shown together in the main area (0150), in a folder view that offers
   * selections: the one asked for, else the one last shown for a selection, else the first. One asked for that is not
   * there (its component off) is not stood in for by another: false, for the asker to say so.
   */
  function showFiles(paths: string[], key?: string, how?: OpenIn): boolean {
    const views = selectionViews();
    const last = browserStorage().local.get(LAST_SELECTION_VIEW);
    const found = key ? views.find((v) => v.key === key) : (views.find((v) => v.key === last) ?? views[0]);
    if (!found || !paths.length) return false;
    browserStorage().local.set(LAST_SELECTION_VIEW, found.key);
    openFolderTab({ kind: 'folder', view: found.key, folder: '', paths: [...paths] }, how);
    return true;
  }
  /**
   * The folder views offered for files chosen together (0150), by what their components do (0585's categories, in their
   * order; one that says none last), so writing's (One text) is the first, before organising's (the corkboard and the
   * outline, 1117; the graph, 0572), and not by the components' names.
   */
  const selectionViews = () => {
    const rank = (v: (typeof fh.folderViews.value)[number]) => {
      const at = FEATURE_CATEGORIES.indexOf(v.active.status.category as FeatureCategory);
      return at < 0 ? FEATURE_CATEGORIES.length : at;
    };
    return fh.folderViews.value.filter((v) => v.view.selection === true).sort((a, b) => rank(a) - rank(b));
  };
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
  /** Whether a folder view offered for a folder says it is first for it (0142: a set's list, for a set). */
  const ownView = (folder: string) => offeredViews(folder).some((v) => {
    try {
      return v.view.first?.(folder) === true;
    } catch {
      return false;
    }
  });
  /**
   * The way back from a document (0167, 0574): the folders above it, from the workspace down, the workspace itself left
   * out (it is navigation's). A folder with text of its own (0147: a document with documents in it) is named by its
   * text's title and opens it; one without is shown in its view. Only for a document in a set (0167), in a folder of
   * one too (1118: the file tree opens no set to show it), or in another document (0574: a folder above it has text of
   * its own); none for a document in any other folder. A folder's own text is that folder, as a document: its way back
   * starts above it.
   */
  function crumbsOf(p: string | null): Crumb[] {
    if (!p || p.lastIndexOf('/') < 0) return [];
    const listed = files();
    // What is directly in a folder, by name: its files and the folders in it, as the file tree asks (`buildTree`).
    const namesIn = (folder: string) => {
      const names = new Set<string>();
      const prefix = `${folder}/`;
      for (const f of listed) {
        if (!f.path.startsWith(prefix)) continue;
        const rest = f.path.slice(prefix.length);
        const at = rest.indexOf('/');
        names.add(at < 0 ? rest : rest.slice(0, at));
      }
      return [...names];
    };
    const textOf = (folder: string): string | null => {
      const name = folderText(folder, namesIn(folder));
      return name === null ? null : `${folder}/${name}`;
    };
    let folder = p.slice(0, p.lastIndexOf('/'));
    if (textOf(folder) === p) {
      const at = folder.lastIndexOf('/');
      if (at < 0) return [];
      folder = folder.slice(0, at);
    }
    const parts = folder.split('/');
    const crumbs = parts.map((name, i): Crumb => {
      const path = parts.slice(0, i + 1).join('/');
      const text = textOf(path);
      if (!text) return { path, name };
      const icon = fileAt(text)?.icon;
      return { path, name: nameOf(text), opens: text, ...(icon ? { icon } : {}) };
    });
    return crumbs.some((c) => c.opens || ownView(c.path)) ? crumbs : [];
  }
  /** A crumb clicked (0574): the document it names opened, else its folder shown. */
  function followCrumb(c: Crumb): void {
    if (c.opens) openFile(c.opens);
    else showFolder(c.path);
  }
  /** The folder view shown in the active pane, while it is one of a feature in use. */
  const shownFolderView = computed(() => {
    const m = mainView.value;
    const entry = m ? fh.folderViews.value.find((v) => v.key === m.key) : undefined;
    return m && entry ? { ...m, entry } : null;
  });
  /** A pane's folder view (0178), drawn anew only for another folder, view or component (its contribution, as a page's): made once for each and kept. */
  const folderMounts = new Map<string, { entry: unknown; mount: (el: HTMLElement) => () => void }>();
  /** What each folder view drawn does an editor's commands with, where it has editors in it (1116). */
  const folderEditors = new Map<string, EditorCommandRun>();
  /** The document each folder view drawn says is worked in (1155), and going up as one of them changes. */
  const worked = shallowReactive(new Map<string, { document: OpenDocument; stop(): void }>());
  const folderTick = ref(0);
  function worksIn(id: string, document: OpenDocument | null) {
    worked.get(id)?.stop();
    if (document) worked.set(id, { document, stop: document.onChange(() => folderTick.value++) });
    else worked.delete(id);
    folderTick.value++;
  }
  const mountId = (t: Extract<L.TabTarget, { kind: 'folder' }>) => `${t.view}|${t.folder}|${t.paths?.join('\n') ?? ''}`;
  /** The active pane's folder view's; null where it shows no folder, or one without editors. */
  function folderEditor(): EditorCommandRun | null {
    const t = tabOf(layout.value.active);
    return (t?.kind === 'folder' && folderEditors.get(mountId(t))) || null;
  }
  /** The document the active pane's folder view says is worked in (1155). */
  function folderDocument(): OpenDocument | null {
    const t = tabOf(layout.value.active);
    return (t?.kind === 'folder' && worked.get(mountId(t))?.document) || null;
  }
  function folderMountOf(t: L.Tab | null): ((el: HTMLElement) => () => void) | null {
    if (t?.kind !== 'folder') return null;
    const entry = fh.folderViews.value.find((v) => v.key === t.view);
    if (!entry) return null;
    const { folder, view: key, paths } = t;
    const id = mountId(t);
    const had = cachedMount(folderMounts, id);
    if (had && had.entry === entry.view) return had.mount;
    const mount = (el: HTMLElement) => {
      const unmount = entry.view.mount(el, folderTab(navApp, navEvents, {
        folder,
        key,
        // Files chosen together (0150): the views that offer selections; else the folder's.
        views: () => (paths ? selectionViews() : offeredViews(folder)).map((v) => ({ key: v.key, label: v.view.label })),
        selection: paths ?? null,
        editorCommands: (run) => void folderEditors.set(id, run),
        worksIn: (document) => worksIn(id, document),
      }));
      return () => {
        folderEditors.delete(id);
        worksIn(id, null);
        unmount();
      };
    };
    keepMount(folderMounts, id, { entry: entry.view, mount });
    return mount;
  }

  return { mainView, mainPage, showPage, pageMountOf, showFolder, folderTarget, showFiles, crumbsOf, followCrumb, shownFolderView, folderMountOf, folderEditor, folderDocument, folderTick };
}
