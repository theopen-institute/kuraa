// What can be done now, by name (0192: Go to file's, after `>`, App.vue's): the core's own commands, then every
// component's.
import type { Ref } from 'vue';
import type { OpenDocument, PaletteCommand } from '@kuraa-writer/page-kit';
import type { DocumentType } from '@kuraa-writer/kernel';
import { APP_KEYS } from './keys.js';
import * as L from './layout.js';
import type { SettingsSection } from './settingsSections.js';
import { S } from './strings.js';

export interface AppCommandsContext {
  layout: Readonly<Ref<L.Layout>>;
  /** The active pane's tab shown, if any. */
  activeTab: () => L.Tab | null;
  /** Whether what a tab showed before is still there to go back to (0192). */
  stillThere: (t: L.TabTarget) => boolean;
  /** The keys shown for a new document (0156). */
  newDocumentKeys: () => string | undefined;
  newDocument: () => void;
  /** Whether a workspace can be added here (the hub's say), and Add a workspace… opened. */
  canAddWorkspace: () => boolean;
  addWorkspace: () => void;
  goTab: (dir: -1 | 1) => void;
  /** The active pane split right or down; the whole area split along its right or its foot; the active pane closed (0489). */
  splitPane: (side: 'right' | 'down') => void;
  splitWindow: (side: 'right' | 'down') => void;
  closePane: () => void;
  closeTab: (group: string, tab: string) => void;
  /** Whether a layout draws navigation, and whether it is put away. */
  navigationDrawn: () => boolean;
  navHidden: Readonly<Ref<boolean>>;
  setNavHidden: (hidden: boolean) => void;
  /** The open document: its path, its type, the version shown in its place. */
  path: () => string | null;
  type: () => DocumentType | undefined;
  viewing: () => unknown;
  /** The open document, as its surface gives it (0423 §3). */
  document: () => OpenDocument | null;
  showSource: Ref<boolean>;
  /** The formatting bar over the text, on a computer (0396): shown. */
  formatBar: Ref<boolean>;
  setFormatBar: (shown: boolean) => void;
  readOnly: () => boolean;
  /** The open document's conflicts, as the file list has them. */
  conflicts: () => number;
  openSettings: (section?: SettingsSection) => void;
  /** A link to the open document put on the clipboard, for other apps (0502); none where this app has no `kuraa:` links. */
  copyLink?: () => void;
  toggleHelp: () => void;
  /** Undo (or redo) where the focus is: its text's, else the files' (0398). */
  undo: (redo: boolean) => void;
  /** Every component's commands. */
  featureCommands: () => PaletteCommand[];
}

export function useAppCommands(ctx: AppCommandsContext) {
  const { layout, showSource } = ctx;
  /**
   * What can be done now, by name (0192: Go to file's, after `>`): the core's own (a new document, a workspace added, Back and Forward, a
   * pane beside, navigation, Settings, the shortcuts; with a document, how it is seen and what is done with it), then
   * every component's.
   */
  function commandList(): PaletteCommand[] {
    const c = S.commands;
    const group = S.help.findYourWay;
    const t = ctx.activeTab();
    const several = L.groupOrder(layout.value).length > 1;
    const out: PaletteCommand[] = [{ id: 'core:new-document', label: c.newDocument, keys: ctx.newDocumentKeys(), group, run: () => ctx.newDocument() }];
    // File › Add a workspace… in the desktop app: a new folder, one already on the computer, or one joined. Opened once
    // what closed for it (Go to file's list) has gone, so that no dialog is left beneath it.
    if (ctx.canAddWorkspace()) out.push({ id: 'core:add-workspace', label: c.addWorkspace, group, run: () => void setTimeout(() => ctx.addWorkspace()) });
    if (L.canGo(t, -1, ctx.stillThere)) out.push({ id: 'core:back', label: S.panes.back, keys: APP_KEYS.back, group, run: () => ctx.goTab(-1) });
    if (L.canGo(t, 1, ctx.stillThere)) out.push({ id: 'core:forward', label: S.panes.forward, keys: APP_KEYS.forward, group, run: () => ctx.goTab(1) });
    // The panes (0489): split either way; with several, the whole area split along an edge, and the active one closed.
    out.push(
      { id: 'core:beside', label: c.splitRight, keys: APP_KEYS.beside, group, run: () => ctx.splitPane('right') },
      { id: 'core:split-down', label: c.splitDown, keys: APP_KEYS.splitDown, group, run: () => ctx.splitPane('down') },
    );
    if (several) {
      out.push(
        { id: 'core:split-window-right', label: c.splitWindowRight, group, run: () => ctx.splitWindow('right') },
        { id: 'core:split-window-down', label: c.splitWindowDown, group, run: () => ctx.splitWindow('down') },
        { id: 'core:close-pane', label: c.closePane, group, run: () => ctx.closePane() },
      );
    }
    if (t) out.push({ id: 'core:close-tab', label: c.closeTab, group, run: () => ctx.closeTab(layout.value.active, t.id) });
    if (ctx.navigationDrawn()) out.push({ id: 'core:navigation', label: ctx.navHidden.value ? c.showNavigation : c.hideNavigation, keys: APP_KEYS.navigation, group, run: () => ctx.setNavHidden(!ctx.navHidden.value) });
    const type = ctx.type();
    const doc = !!ctx.path() && !!type && !ctx.viewing();
    if (doc) {
      const layoutType = !!type?.lines;
      const d = S.commands.documentGroup;
      if (!layoutType) out.push({ id: 'core:source', label: showSource.value ? c.text : c.source, group: d, run: () => (showSource.value = !showSource.value) });
      // The formatting bar over the text (0396): in the View menu, beside Source.
      if (!layoutType) out.push({ id: 'core:format-bar', label: ctx.formatBar.value ? c.hideFormatBar : c.showFormatBar, group: d, run: () => ctx.setFormatBar(!ctx.formatBar.value) });
      if (!layoutType && !showSource.value) {
        if (!ctx.readOnly()) out.push({ id: 'core:insert-table', label: c.insertTable, keys: 'Mod-Alt-t', group: d, run: () => ctx.document()?.command('insertTable') });
        if (ctx.conflicts() > 0) out.push({ id: 'core:next-conflict', label: c.nextConflict, keys: 'F8', group: d, run: () => ctx.document()?.command('nextConflict') });
      }
      out.push({ id: 'core:document-settings', label: S.menu.documentSettings, group: d, run: () => ctx.openSettings('document') });
      const copyLink = ctx.copyLink;
      if (copyLink) out.push({ id: 'core:copy-link', label: c.copyLink, group: d, run: () => copyLink() });
    }
    out.push(
      { id: 'core:settings', label: c.settings, keys: APP_KEYS.menu, group: S.help.app, run: () => ctx.openSettings() },
      { id: 'core:help', label: S.menu.help, keys: APP_KEYS.help, group: S.help.app, run: () => ctx.toggleHelp() },
      // Edit › Undo and Redo (0398): the text's where it is typed, else the files' (0397). Done once what closed for it
      // (Go to file's list) has given the focus back to where it was.
      { id: 'core:undo', label: c.undo, keys: APP_KEYS.undo, group: S.help.app, run: () => void setTimeout(() => ctx.undo(false)) },
      { id: 'core:redo', label: c.redo, keys: APP_KEYS.redo, group: S.help.app, run: () => void setTimeout(() => ctx.undo(true)) },
    );
    return [...out, ...ctx.featureCommands()];
  }
  return { commandList };
}
