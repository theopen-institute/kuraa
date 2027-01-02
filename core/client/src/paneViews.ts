// Each pane as App.vue's template draws it (0178), out of App.vue: its tab shown and what of it is known (its document
// by the surface that opens it, a past version in its place, a file shown as it is, a folder's view or a component's
// page, its crumbs, Back and Forward, its access), its tabs as its strip draws them, the panes in the tree, and a peek
// over them (0490). App.vue places and draws them; this says what each shows.
// Browser specs: panes.spec.ts, peeks.spec.ts, versions.spec.ts
import { computed, type Ref } from 'vue';
import type { DocumentType } from '@kuraa-writer/kernel';
import type { DocumentVersionFrame } from '@kuraa-writer/page-kit';
import { useShellState } from './shellState.js';
import type { DocumentTabs } from './documentTabs.js';
import type { FeatureHost } from './featureHost.js';
import type { useFolderViews } from './folderViews.js';
import type { useFormats } from './formats.js';
import * as L from './layout.js';
import type { useListedFiles } from './listedFiles.js';
import type { usePaneAccess } from './paneAccess.js';
import type { usePaneCommands } from './paneCommands.js';
import type { useShownFiles } from './shownFiles.js';
import { S } from './strings.js';
import { untitledName } from './filenames.js';
import type { ShownTab } from './TabStrip.vue';
import type { useVersions, Viewing } from './versions.js';

type Formats = ReturnType<typeof useFormats>;
type ShownFiles = ReturnType<typeof useShownFiles>;
type ListedFiles = ReturnType<typeof useListedFiles>;
type FolderViews = ReturnType<typeof useFolderViews>;
type Versions = ReturnType<typeof useVersions>;

/**
 * What the panes' views are read from: the files, the documents, and what each pane's parts are drawn by; the window's
 * shared state (0635) gives the panes, the host, the workspace and the new documents with no file yet (0097).
 */
export interface PaneViewsOptions {
  /** The panes in the order they are drawn. */
  groupIds: Readonly<Ref<string[]>>;
  typeAt: Formats['typeAt'];
  mismatchAt: Formats['mismatchAt'];
  shownAt: ShownFiles['shownAt'];
  shownMountOf: ShownFiles['shownMountOf'];
  docs: DocumentTabs;
  sourceIn: (group: string) => boolean;
  /** Whether a pane shows a file of code as its picture. */
  pictured: (group: string) => boolean;
  readOnlyIn: ReturnType<typeof usePaneAccess>['readOnlyIn'];
  accessOf: ReturnType<typeof usePaneAccess>['accessOf'];
  view: Versions['view'];
  restoreVersion: Versions['restoreVersion'];
  fh: FeatureHost;
  fileAt: ListedFiles['fileAt'];
  nameOf: ListedFiles['nameOf'];
  liveTitles: ListedFiles['liveTitles'];
  crumbsOf: FolderViews['crumbsOf'];
  stillThere: ReturnType<typeof usePaneCommands>['stillThere'];
  folderMountOf: FolderViews['folderMountOf'];
  pageMountOf: FolderViews['pageMountOf'];
}

/** The panes as the template draws them. */
export function usePaneViews(o: PaneViewsOptions) {
  const state = useShellState();
  const { layout, api, workspace } = state;
  const { tabOf, paneOf, placeKeyOf } = state.panes;
  const { groupIds, typeAt, mismatchAt, shownAt, shownMountOf, docs, sourceIn, pictured, readOnlyIn, accessOf, view, restoreVersion, fh, fileAt, nameOf, liveTitles, crumbsOf, stillThere, folderMountOf, pageMountOf } = o;
  /** What a pane's past version is drawn with (`shell.document-surface`'s DocumentVersionFrame): what was fetched, and what is done with it. */
  function versionFrame(group: string, p: string, type: DocumentType, seen: Viewing): DocumentVersionFrame {
    const { commit } = seen;
    return {
      path: p,
      type,
      commit,
      outside: seen.outside ?? null,
      compare: !!seen.compare,
      text: seen.text,
      active: () => layout.value.active === group,
      now: () => docs.of(group)?.text() ?? null,
      mayRestore: () => !readOnlyIn(group),
      companions: async (suffix) => (commit ? (await api.value.companions(commit.path || p, suffix, commit.hash).catch(() => [])).map((c) => ({ person: c.person, text: c.text })) : []),
      back: () => void view(null, group),
      restore: () => void restoreVersion(),
    };
  }

  /** Objects told apart by a number, for what a pane's document is drawn by: another host or another type, drawn anew. */
  const serials = new WeakMap<object, number>();
  let lastSerial = 0;
  const serialOf = (o: object): number => {
    let n = serials.get(o);
    if (n === undefined) serials.set(o, (n = ++lastSerial));
    return n;
  };

  /** Each pane's tabs as its strip draws them: by title (a document's, as it is being written), its type's icon. */
  function shownTabs(group: string): ShownTab[] {
    return (layout.value.groups[group]?.tabs ?? []).map((t) => {
      if (t.kind === 'file') {
        const draft = state.drafts().has(t.path);
        return { id: t.id, title: draft ? liveTitles.value.get(t.path) || untitledName(t.path) || S.panes.untitled : nameOf(t.path), where: t.path, icon: typeAt(t.path)?.icon?.(t.path), docIcon: fileAt(t.path)?.icon };
      }
      if (t.kind === 'making') return { id: t.id, title: t.title, where: t.title };
      if (t.kind === 'page') {
        // A component's page (0179): named by what it shows, where its `arg` says (a `title`), else by what it is.
        const label = fh.pages.value.find((p) => p.key === t.page)?.page.label ?? t.page;
        const own = t.arg && typeof t.arg === 'object' && !Array.isArray(t.arg) && typeof t.arg.title === 'string' ? t.arg.title : null;
        return { id: t.id, title: own || label, where: own ? `${own} · ${label}` : label };
      }
      const label = fh.folderViews.value.find((v) => v.key === t.view)?.view.label;
      // A folder chosen alone (as a Khaani project's Graph shows it) is named as the folder is.
      const lone = t.paths?.length === 1 ? t.paths[0] : undefined;
      const one = lone?.endsWith('/') ? lone.slice(0, -1) : null;
      const folder = one ?? (t.paths ? null : t.folder);
      const name = t.paths && !one ? S.panes.chosen(t.paths.length) : folder ? folder.slice(folder.lastIndexOf('/') + 1) : workspace.value?.name ?? S.app.files;
      return { id: t.id, title: label ? `${name} · ${label}` : name, where: t.paths ? t.paths.join(', ') : t.folder || '/' };
    });
  }
  /** Each pane as the template draws it: its tab shown, and what of it is known. */
  const paneViews = computed(() => groupIds.value.map((id) => {
    const tab = tabOf(id);
    const p = tab?.kind === 'file' ? tab.path : null;
    // A file of code shown as its picture (1116: an SVG) is not a document there.
    const type = pictured(id) ? undefined : typeAt(p);
    const shown = type ? undefined : shownAt(p);
    const pane = paneOf(id);
    return {
      id,
      tab,
      path: p,
      type,
      shown,
      // A past version in its place (1160), by the same view, given its bytes as they were.
      shownMount: shown && p ? shownMountOf(p, shown, placeKeyOf(tab), pane.viewing?.commit ? { commit: pane.viewing.commit.hash, path: pane.viewing.commit.path || p } : undefined) : null,
      shownVersion: (shown && pane.viewing?.commit) || null,
      // Its document, by the surface that opens it, drawn anew for another host, document or type (as the editor opened
      // its document afresh for another before).
      ...(() => {
        const surface = type ? docs.surfaceFor(type) : null;
        const key = p && type ? `${api.value.baseUrl}|${p}|${type.id}|${serialOf(api.value)}|${serialOf(type)}|${surface ? serialOf(surface) : ''}` : '';
        // A past version in its place, drawn by the same surface (0423 §5), given what the shell fetched.
        const seen = pane.viewing;
        const versionKey = seen && p && type ? `${key}|${seen.outside ?? seen.commit?.hash ?? ''}` : '';
        return {
          documentKey: key,
          documentMount: p && type ? docs.mountOf(id, key, tab?.id ?? null, p, type) : null,
          // None in use opens it, once the host has said which are (0423 §2).
          noSurface: !!(p && type && !surface && fh.known.value),
          versionKey,
          versionMount: seen && p && type ? docs.versionMountOf(id, versionKey, type, () => versionFrame(id, p, type, seen)) : null,
        };
      })(),
      pane,
      source: sourceIn(id) && !!type && !type.lines,
      active: id === layout.value.active,
      known: !!fileAt(p),
      mismatch: mismatchAt(p),
      hostVersion: type ? workspace.value?.types.find((x) => x.id === type.id)?.version : undefined,
      // None in a peek (0490): the page it was opened from is there under it, and its bar opens it as a page.
      crumbs: id === layout.value.peek?.group ? [] : crumbsOf(p),
      // Somewhere to go back or forward to in its tab (0192).
      back: L.canGo(tab, -1, stillThere),
      forward: L.canGo(tab, 1, stillThere),
      folderMount: folderMountOf(tab),
      pageMount: pageMountOf(tab),
      access: accessOf(p) ?? null,
      // Its tabs drawn only while it has more than one (0192: a pane beside with one tab has none either), at every width
      // (0406; where one pane is seen at a time there is one, 0443).
      tabsShown: (layout.value.groups[id]?.tabs.length ?? 0) > 1,
    };
  }));
  /** The panes in the tree, as drawn; and a peek over them (0490), where one is open. */
  const treeViews = computed(() => paneViews.value.filter((v) => v.id !== layout.value.peek?.group));
  const peekView = computed(() => paneViews.value.find((v) => v.id === layout.value.peek?.group) ?? null);

  return { shownTabs, paneViews, treeViews, peekView };
}
