// Where each of Kuraa's commands goes in the app's menu bar (0369, step 4): the core's each in the menu a computer's
// app has it in (Settings in the app's menu, New Document in File, the sidebar and the panes in View, Back and
// Forward in Go, the shortcuts in Help, what is done to the open document in Document); every component's in Tools,
// each component's together. Only what can be done now is there (`commandList`), so the menus change with it.
import type { MenuBarItem, MenuBarMenu, PaletteCommand } from '@kuraa-writer/page-kit';
import { S } from './strings.js';

/** The core's commands, by id, and the menu each goes in. */
const PLACE: { readonly [id: string]: string } = {
  'core:settings': 'app',
  'core:new-document': 'file',
  'core:close-tab': 'file',
  // In place of the webview's own (0398): the text's undo where it is typed, else the files'.
  'core:undo': 'edit',
  'core:redo': 'edit',
  'core:navigation': 'view',
  'core:beside': 'view',
  'core:split-down': 'view',
  'core:split-window-right': 'view',
  'core:split-window-down': 'view',
  'core:close-pane': 'view',
  'core:source': 'view',
  'core:format-bar': 'view',
  'core:back': 'go',
  'core:forward': 'go',
  'core:help': 'help',
};

/**
 * Keys a menu has that the page does not (a browser keeps them for itself): New Document's ⌘N, as a computer's apps
 * have it, the page's own ⌥⌘N listed on the shortcuts sheet; Close's ⌘W, the tab's, as editors and browsers have it
 * (the app's Close Window takes ⇧⌘W meanwhile, and ⌘W again once no tab is open).
 */
const MENU_KEYS: { readonly [id: string]: string } = { 'core:new-document': 'Mod-n', 'core:close-tab': 'Mod-w' };

/** The order of the menus Kuraa's items are in: the app's own where it has them, else Kuraa's own, before Window. */
const ORDER = ['app', 'file', 'edit', 'view', 'go', 'document', 'tools', 'window', 'help'];
const LABELS: { readonly [id: string]: string } = { go: S.go, document: S.document, tools: S.tools };

/** Kuraa's menus, from what can be done now. */
export function menusOf(commands: PaletteCommand[]): MenuBarMenu[] {
  const menus = new Map<string, (MenuBarItem | null)[]>();
  /** Components' commands, by group, in the order first met. */
  const groups = new Map<string, MenuBarItem[]>();
  for (const c of commands) {
    const item: MenuBarItem = { id: c.id, label: c.label, ...((MENU_KEYS[c.id] ?? c.keys) ? { keys: MENU_KEYS[c.id] ?? c.keys } : {}) };
    if (c.id.startsWith('core:')) {
      const menu = PLACE[c.id] ?? 'document';
      menus.set(menu, [...(menus.get(menu) ?? []), item]);
    } else {
      const group = c.group ?? '';
      groups.set(group, [...(groups.get(group) ?? []), item]);
    }
  }
  // Each component's together, a line between them.
  const tools = [...groups.values()].flatMap((items, i) => (i ? [null, ...items] : items));
  if (tools.length) menus.set('tools', tools);
  return ORDER.filter((id) => menus.has(id)).map((id) => ({ id, label: LABELS[id] ?? id, items: menus.get(id)! }));
}
