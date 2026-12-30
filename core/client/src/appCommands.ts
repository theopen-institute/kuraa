// What can be done now, by name (0192: Go to file's, after `>`, App.vue's): the core's own commands, the open
// document's format's (1000 M3), then every component's.
import { computed, type Ref } from 'vue';
import type { OpenDocument, PaletteCommand } from '@kuraa-writer/page-kit';
import type { DocumentType } from '@kuraa-writer/kernel';
import type { FormatMenuCommand } from '@kuraa-writer/prosemirror-kit';
import { APP_KEYS, keyMatches, PANE_SIDES, specOnlyTypes, TAB_KEYS, type AppKeyName } from './keys.js';
import * as L from './layout.js';
import { useShellState } from './shellState.js';
import { CORE_BY_LIST } from './shortcuts.js';
import type { SettingsSection } from './settingsSections.js';
import { S } from './strings.js';

/** The window's shared state (0635) gives the rest: the panes, the open document's path. */
export interface AppCommandsContext {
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
  /** Whether the tabs and the panes have keys (0993): in the app, not in a browser, which keeps them for its own tabs. */
  tabKeys: () => boolean;
  /** The next or the previous tab of the pane worked in; the next or the previous pane (0993). */
  stepTab: (step: -1 | 1) => void;
  stepPane: (step: -1 | 1) => void;
  /** The pane on a side of the one worked in gone to; the pane moved that way; its tab moved along its row (1117). */
  goToPane: (side: L.Side) => void;
  movePane: (side: L.Side) => void;
  moveTab: (step: -1 | 1) => void;
  /**
   * The workspaces Go lists (0909): those the workspaces' menu shows, in its order (0463, 0880), each with its key there
   * (0532), if any; the open one marked.
   */
  workspaces: () => readonly { id: string; name: string; keys: string | null; open: boolean }[];
  /** A workspace opened, as choosing it from the workspaces' menu does: not under a dialog but Settings (0552). */
  openWorkspace: (id: string) => void;
  /** The active pane split right or down; the whole area split along its right or its foot; the active pane closed (0489). */
  splitPane: (side: 'right' | 'down') => void;
  splitWindow: (side: 'right' | 'down') => void;
  closePane: () => void;
  closeTab: (group: string, tab: string) => void;
  /** Whether a layout draws navigation, and whether it is put away. */
  navigationDrawn: () => boolean;
  navHidden: Readonly<Ref<boolean>>;
  setNavHidden: (hidden: boolean) => void;
  /** The open document's type, the version shown in its place. */
  type: () => DocumentType | undefined;
  viewing: () => unknown;
  /** A file shown as it is is open (0198: a PDF, an image), which has Document settings too (0766). */
  fileShown?: () => boolean;
  /** What is open can be switched to its source, and back. */
  hasSource: () => boolean;
  /** The open document, as its surface gives it (0423 §3). */
  document: () => OpenDocument | null;
  showSource: Ref<boolean>;
  /** The formatting bar over the text, on a computer (0396): shown. */
  formatBar: Readonly<Ref<boolean>>;
  setFormatBar: (shown: boolean) => void;
  readOnly: () => boolean;
  /** The open document's conflicts, as the file list has them. */
  conflicts: () => number;
  /** The open document's format's commands, as its editor module lists them (1000 M3). */
  formatMenu: () => readonly FormatMenuCommand[];
  openSettings: (section?: SettingsSection) => void;
  /** A link to the open document put on the clipboard, for other apps (0502); none where this app has no `kuraa:` links. */
  copyLink?: () => void;
  toggleHelp: () => void;
  /** The shortcuts sheet opened to change them (0526). */
  changeShortcuts: () => void;
  /** How to open the list of the device's notifications (1114 §2); null where no part in use draws one. */
  notifications?: () => (() => void) | null;
  /** Send a report… (0936): none where this page does not run its device's hub. */
  sendReport?: () => void;
  /** One of the app's commands without keys at first, as you gave it keys (0526): '' for none. */
  coreKeys: (id: string) => string;
  /** An editor module's key as it is now (0526): '' for none. */
  editorKeys: (keys: string) => string;
  /** Undo (or redo) where the focus is: its text's, else the files' (0398). */
  undo: (redo: boolean) => void;
  /** Every component's commands. */
  featureCommands: () => PaletteCommand[];
}

export function useAppCommands(ctx: AppCommandsContext) {
  const { layout, path, keys: pageKeys } = useShellState();
  const { showSource } = ctx;
  /**
   * The core's own commands that can be done now (a new document, a workspace added, Back and Forward, a pane beside,
   * navigation, Settings, the shortcuts; with a document, how it is seen and what is done with it).
   */
  function coreCommands(): PaletteCommand[] {
    const c = S.commands;
    /** One of the app's keys as it is now (0526), if it has any. */
    const app = (name: AppKeyName) => (APP_KEYS[name] ? { keys: APP_KEYS[name] } : {});
    /** An editor's key, as it is now. */
    const editor = (keys: string) => {
      const k = ctx.editorKeys(keys);
      return k ? { keys: k } : {};
    };
    const group = S.help.findYourWay;
    const t = ctx.activeTab();
    const several = L.groupOrder(layout.value).length > 1;
    const notificationList = ctx.notifications?.() ?? null;
    /** The keys you gave one of the app's commands that has none at first (0526), if any. */
    const given = (id: string) => {
      const k = ctx.coreKeys(id);
      return k ? { keys: k } : {};
    };
    const out: PaletteCommand[] = [{ id: 'core:new-document', label: c.newDocument, ...(ctx.newDocumentKeys() ? { keys: ctx.newDocumentKeys() } : {}), group, run: () => ctx.newDocument() }];
    // File › Add a workspace… in the desktop app: a new folder, one already on the computer, or one joined. Opened once
    // what closed for it (Go to file's list) has gone, so that no dialog is left beneath it.
    if (ctx.canAddWorkspace()) out.push({ id: 'core:add-workspace', label: c.addWorkspace, ...given('core:add-workspace'), group, run: () => void setTimeout(() => ctx.addWorkspace()) });
    if (L.canGo(t, -1, ctx.stillThere)) out.push({ id: 'core:back', label: S.panes.back, ...app('back'), group, run: () => ctx.goTab(-1) });
    if (L.canGo(t, 1, ctx.stillThere)) out.push({ id: 'core:forward', label: S.panes.forward, ...app('forward'), group, run: () => ctx.goTab(1) });
    // The workspaces (0909): in the desktop app's Go, beneath Back and Forward, each by its name and key; the open one
    // greyed there, and left out of Go to file's list. Opened once what closed for it (Go to file's list) has gone.
    for (const w of ctx.workspaces()) {
      const id = `core:workspace:${w.id}`;
      if (w.open) out.push({ id, label: w.name, group: c.workspaces, disabled: true, run: () => undefined });
      else out.push({ id, label: w.name, ...(w.keys ? { keys: w.keys } : {}), group: c.workspaces, run: () => void setTimeout(() => ctx.openWorkspace(w.id)) });
    }
    // The panes (0489): split either way; with several, the whole area split along an edge, and the active one closed.
    out.push(
      { id: 'core:beside', label: c.splitRight, ...app('beside'), group, run: () => ctx.splitPane('right') },
      { id: 'core:split-down', label: c.splitDown, ...app('splitDown'), group, run: () => ctx.splitPane('down') },
    );
    if (several) {
      out.push(
        { id: 'core:split-window-right', label: c.splitWindowRight, ...given('core:split-window-right'), group, run: () => ctx.splitWindow('right') },
        { id: 'core:split-window-down', label: c.splitWindowDown, ...given('core:split-window-down'), group, run: () => ctx.splitWindow('down') },
        { id: 'core:close-pane', label: c.closePane, ...given('core:close-pane'), group, run: () => ctx.closePane() },
      );
    }
    if (t) out.push({ id: 'core:close-tab', label: c.closeTab, ...given('core:close-tab'), group, run: () => ctx.closeTab(layout.value.active, t.id) });
    // Among the tabs and the panes (0993): their keys in the app alone, where a browser keeps them for its own tabs.
    const tabKey = (keys: string) => (ctx.tabKeys() ? { keys } : {});
    if ((layout.value.groups[layout.value.active]?.tabs.length ?? 0) > 1) {
      out.push(
        { id: 'core:next-tab', label: c.nextTab, ...tabKey(TAB_KEYS.nextTab), group, run: () => ctx.stepTab(1) },
        { id: 'core:previous-tab', label: c.previousTab, ...tabKey(TAB_KEYS.previousTab), group, run: () => ctx.stepTab(-1) },
      );
    }
    if (several) {
      out.push(
        { id: 'core:next-pane', label: c.nextPane, ...tabKey(TAB_KEYS.nextPane), group, run: () => ctx.stepPane(1) },
        { id: 'core:previous-pane', label: c.previousPane, ...tabKey(TAB_KEYS.previousPane), group, run: () => ctx.stepPane(-1) },
      );
      // By direction (1117): each where there is a pane that way.
      for (const { side, go, move } of PANE_SIDES) {
        if (!L.paneToward(layout.value, side)) continue;
        out.push(
          { id: `core:pane:${side}`, label: c.goToPane(side), ...tabKey(go), group, run: () => ctx.goToPane(side) },
          { id: `core:move-pane:${side}`, label: c.movePane(side), ...tabKey(move), group, run: () => ctx.movePane(side) },
        );
      }
    }
    for (const step of [-1, 1] as const) {
      if (L.moveTabBy(layout.value, step) === layout.value) continue;
      out.push({ id: `core:move-tab:${step < 0 ? 'left' : 'right'}`, label: c.moveTab(step), ...tabKey(step < 0 ? TAB_KEYS.moveTabLeft : TAB_KEYS.moveTabRight), group, run: () => ctx.moveTab(step) });
    }
    if (ctx.navigationDrawn()) out.push({ id: 'core:navigation', label: ctx.navHidden.value ? c.showNavigation : c.hideNavigation, ...app('navigation'), group, run: () => ctx.setNavHidden(!ctx.navHidden.value) });
    const type = ctx.type();
    const doc = !!path.value && !!type && !ctx.viewing();
    if (path.value && !ctx.viewing() && ctx.hasSource()) out.push({ id: 'core:source', label: showSource.value ? c.text : c.source, ...app('source'), group: S.commands.documentGroup, run: () => (showSource.value = !showSource.value) });
    if (doc) {
      const layoutType = !!type?.lines;
      const d = S.commands.documentGroup;
      // The formatting bar over the text (0396): in the View menu, beside Source.
      if (!layoutType) out.push({ id: 'core:format-bar', label: ctx.formatBar.value ? c.hideFormatBar : c.showFormatBar, ...given('core:format-bar'), group: d, run: () => ctx.setFormatBar(!ctx.formatBar.value) });
      // The format's own (1000 M3: Insert a table, Next conflict), as its editor module lists them, in the rich view:
      // each where its `when` holds, done by name in the open document.
      if (!layoutType && !showSource.value) {
        for (const f of ctx.formatMenu()) {
          const when = f.when ?? 'editing';
          if (when === 'editing' ? ctx.readOnly() : when === 'conflicts' && !(ctx.conflicts() > 0)) continue;
          out.push({ id: `format:${f.id}`, label: f.label, ...(f.keys ? editor(f.keys) : {}), group: d, run: () => ctx.document()?.command(f.id) });
        }
      }
      out.push({ id: 'core:document-settings', label: S.menu.documentSettings, ...given('core:document-settings'), group: d, run: () => ctx.openSettings('document') });
      const copyLink = ctx.copyLink;
      if (copyLink) out.push({ id: 'core:copy-link', label: c.copyLink, ...given('core:copy-link'), group: d, run: () => copyLink() });
    } else if (ctx.fileShown?.()) {
      // A file shown as it is has settings too: its fields and its permissions (0766).
      out.push({ id: 'core:document-settings', label: S.menu.documentSettings, ...given('core:document-settings'), group: S.commands.documentGroup, run: () => ctx.openSettings('document') });
    }
    out.push(
      // Settings: ⌘, (Ctrl+,), or ⌥⌘, where the browser keeps ⌘, for itself (0526: Safari).
      { id: 'core:settings', label: c.settings, ...(APP_KEYS.menu || APP_KEYS.preferences ? { keys: APP_KEYS.menu || APP_KEYS.preferences } : {}), group: S.help.app, run: () => ctx.openSettings() },
      { id: 'core:help', label: S.menu.help, ...app('help'), group: S.help.app, run: () => ctx.toggleHelp() },
      { id: 'core:change-shortcuts', label: c.changeShortcuts, group: S.help.app, run: () => ctx.changeShortcuts() },
      ...(notificationList ? [{ id: 'core:notifications', label: c.notifications, ...given('core:notifications'), group: S.help.app, run: notificationList }] : []),
      ...(ctx.sendReport ? [{ id: 'core:send-report', label: S.reports.open, group: S.help.app, run: ctx.sendReport }] : []),
      // Edit › Undo and Redo (0398): the text's where it is typed, else the files' (0397). Done once what closed for it
      // (Go to file's list) has given the focus back to where it was.
      { id: 'core:undo', label: c.undo, keys: APP_KEYS.undo, group: S.help.app, run: () => void setTimeout(() => ctx.undo(false)) },
      { id: 'core:redo', label: c.redo, keys: APP_KEYS.redo, group: S.help.app, run: () => void setTimeout(() => ctx.undo(true)) },
    );
    return out;
  }
  /** What can be done now, by name (0192: Go to file's, after `>`): the core's own, then every component's. */
  function commandList(): PaletteCommand[] {
    return [...coreCommands(), ...ctx.featureCommands()];
  }
  /** The core's own commands that can be done now, made as what they follow changes. */
  const core = computed(() => coreCommands());
  /**
   * Those done by their keys where Go to file's list has them (0526), that apply now and have keys: made as the commands
   * change, not at each key pressed (0831 R5).
   */
  const keyed = computed(() => core.value.filter((x) => CORE_BY_LIST.includes(x.id) && x.keys));
  const typed = computed(() => keyed.value.some((c) => specOnlyTypes(c.keys!)));
  pageKeys.register('core', {
    // Whether or not each can be done now.
    keys: () => CORE_BY_LIST.map((id) => ({ keys: id === 'core:source' ? APP_KEYS.source : ctx.coreKeys(id), by: `the app (${id.slice('core:'.length)})` })),
    typed: () => typed.value,
    hear: (e) => {
      const c = keyed.value.find((x) => keyMatches(e, x.keys!));
      if (!c) return false;
      c.run();
      e.preventDefault();
      return true;
    },
  });
  return { core, coreCommands, commandList };
}
