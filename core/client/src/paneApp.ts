// What a pane reads of the app and does to it (PaneGroup.vue's `PaneGroupApp`, 0178), made out of App.vue (0831 R9):
// from the window's shared state (0635: whether the workspace is open, the host, your settings, the workspace, the open
// document) and the few parts of the composables that draw and change the panes. Read as a pane is drawn (getters), so
// it follows the app as before.
import type { Ref } from 'vue';
import type { SettingsPlace } from '@kuraa-writer/page-kit';
import type { DocumentTabs } from './documentTabs.js';
import type { FeatureHost } from './featureHost.js';
import type { PaneGroupApp } from './PaneGroup.vue';
import type { Shell } from './shell.js';
import type { ShellState } from './shellState.js';

/** What the shared state does not give: read as they are now, or done. */
export type PaneAppParts = Omit<PaneGroupApp, 'ready' | 'editingSettings' | 'api' | 'settings' | 'workspace' | 'path' | 'shell' | 'shownDrawn' | 'docMenu' | 'features' | 'overPanels' | 'footPanels' | 'openSync' | 'narrow' | 'formatBar' | 'othersHere' | 'fh' | 'documentOf' | 'documentTick' | 'documentView' | 'editorSettings'> & {
  shell: () => Shell;
  /** The ⋯ menu open, the open document as panels follow it, one pane seen at a time. */
  docMenu: Readonly<Ref<PaneGroupApp['docMenu']>>;
  openSync: Readonly<Ref<PaneGroupApp['openSync']>>;
  narrow: Readonly<Ref<boolean>>;
  formatBar: Readonly<Ref<boolean>>;
  /** Who else has the open document open, where a pane's top band says it (windowRow.ts, `bandOthers`). */
  othersHere: () => PaneGroupApp['othersHere'];
  /** The features' runtime: its panels and menus, and the component that would open a document where none in use does. */
  fh: FeatureHost;
  /** Each pane's document as its surface gives it (documentTabs.ts). */
  docs: DocumentTabs;
  openSettingsAt: (place: SettingsPlace) => void;
};

export function makePaneApp(state: ShellState, parts: PaneAppParts): PaneGroupApp {
  const { shell, docMenu, openSync, narrow, formatBar, othersHere, fh, docs, openSettingsAt, ...rest } = parts;
  return {
    get ready() { return state.ready.value; },
    get editingSettings() { return state.editingSettings.value; },
    get api() { return state.api.value; },
    get settings() { return state.settings.value; },
    get workspace() { return state.workspace.value; },
    get shell() { return shell(); },
    // Each shown file's drawing (workspaceTree.ts).
    get shownDrawn() { return state.shownDrawn(); },
    get docMenu() { return docMenu.value; },
    get features() { return fh.features.value; },
    get overPanels() { return fh.overPanels.value; },
    get footPanels() { return fh.footPanels.value; },
    get path() { return state.path.value; },
    get openSync() { return openSync.value; },
    get narrow() { return narrow.value; },
    get formatBar() { return formatBar.value; },
    get othersHere() { return othersHere(); },
    fh,
    ...rest,
    documentOf: (group) => docs.of(group),
    documentTick: (group) => docs.tick(group),
    documentView: (group) => docs.view(group),
    // Where no surface in use opens a document: at the component that would (its manifest names the point; 0613 §4.8).
    editorSettings: () => {
      const id = fh.documentSurfaceOffered.value;
      openSettingsAt({ section: 'components', kind: 'features', ...(id ? { id } : {}) });
    },
  };
}
