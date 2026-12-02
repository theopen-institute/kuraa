// What can be done now, by name (0192: Go to file's, after `>`, App.vue's): the core's own commands, then every
// component's.
import type { Ref } from 'vue';
import type { PaletteCommand } from '@kuraa/feature-kit/client';
import type { DocumentType } from '@kuraa/kernel';
import type Editor from './Editor.vue';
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
  goTab: (dir: -1 | 1) => void;
  toggleBeside: () => void;
  closeTab: (group: string, tab: string) => void;
  /** Whether a layout draws navigation, and whether it is put away. */
  navigationDrawn: () => boolean;
  navHidden: Readonly<Ref<boolean>>;
  setNavHidden: (hidden: boolean) => void;
  /** The open document: its path, its type, the version shown in its place, its live editor. */
  path: () => string | null;
  type: () => DocumentType | undefined;
  viewing: () => unknown;
  editor: () => InstanceType<typeof Editor> | null;
  showSource: Ref<boolean>;
  historyOpen: Ref<boolean>;
  readOnly: () => boolean;
  /** The open document's conflicts, as the file list has them. */
  conflicts: () => number;
  saveVersion: () => Promise<void>;
  openSettings: (section?: SettingsSection) => void;
  toggleHelp: () => void;
  /** Every component's commands. */
  featureCommands: () => PaletteCommand[];
}

export function useAppCommands(ctx: AppCommandsContext) {
  const { layout, showSource, historyOpen } = ctx;
  /**
   * What can be done now, by name (0192: Go to file's, after `>`): the core's own (a new document, Back and Forward, a
   * pane beside, the sidebar, Settings, the shortcuts; with a document, how it is seen and what is done with it), then
   * every component's.
   */
  function commandList(): PaletteCommand[] {
    const c = S.commands;
    const group = S.help.findYourWay;
    const t = ctx.activeTab();
    const two = L.groupOrder(layout.value).length > 1;
    const out: PaletteCommand[] = [{ id: 'core:new-document', label: c.newDocument, keys: ctx.newDocumentKeys(), group, run: () => ctx.newDocument() }];
    if (L.canGo(t, -1, ctx.stillThere)) out.push({ id: 'core:back', label: S.panes.back, keys: APP_KEYS.back, group, run: () => ctx.goTab(-1) });
    if (L.canGo(t, 1, ctx.stillThere)) out.push({ id: 'core:forward', label: S.panes.forward, keys: APP_KEYS.forward, group, run: () => ctx.goTab(1) });
    out.push({ id: 'core:beside', label: two ? c.closeBeside : c.openBeside, keys: APP_KEYS.beside, group, run: () => ctx.toggleBeside() });
    if (t) out.push({ id: 'core:close-tab', label: c.closeTab, group, run: () => ctx.closeTab(layout.value.active, t.id) });
    if (ctx.navigationDrawn()) out.push({ id: 'core:sidebar', label: ctx.navHidden.value ? c.showSidebar : c.hideSidebar, keys: APP_KEYS.navigation, group, run: () => ctx.setNavHidden(!ctx.navHidden.value) });
    const type = ctx.type();
    const doc = !!ctx.path() && !!type && !ctx.viewing();
    if (doc) {
      const layoutType = !!type?.editor?.layout;
      const d = S.commands.documentGroup;
      if (!layoutType) out.push({ id: 'core:source', label: showSource.value ? c.text : c.source, group: d, run: () => (showSource.value = !showSource.value) });
      out.push({ id: 'core:history', label: historyOpen.value ? c.historyClose : c.history, group: d, run: () => (historyOpen.value = !historyOpen.value) });
      if (!layoutType && !showSource.value) {
        out.push({ id: 'core:find', label: c.find, keys: APP_KEYS.find, group: d, run: () => ctx.editor()?.openFind() });
        if (!ctx.readOnly()) out.push({ id: 'core:insert-table', label: c.insertTable, keys: 'Mod-Alt-t', group: d, run: () => ctx.editor()?.command('insertTable') });
        if (ctx.conflicts() > 0) out.push({ id: 'core:next-conflict', label: c.nextConflict, keys: 'F8', group: d, run: () => ctx.editor()?.command('nextConflict') });
      }
      out.push({ id: 'core:save-version', label: S.menu.saveVersion, group: d, run: () => void ctx.saveVersion() });
      out.push({ id: 'core:document-settings', label: S.menu.documentSettings, group: d, run: () => ctx.openSettings('document') });
    }
    out.push(
      { id: 'core:settings', label: c.settings, keys: APP_KEYS.menu, group: S.help.app, run: () => ctx.openSettings() },
      { id: 'core:help', label: S.menu.help, keys: APP_KEYS.help, group: S.help.app, run: () => ctx.toggleHelp() },
    );
    return [...out, ...ctx.featureCommands()];
  }
  return { commandList };
}
