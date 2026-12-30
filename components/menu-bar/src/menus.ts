// Where each of Kuraa's commands goes in the app's menu bar (0369, step 4): the core's each in the menu a computer's
// app has it in (Settings in the app's menu, New Document and Add a workspace… in File, the sidebar and the panes in
// View, Back and Forward in Go and the workspaces beneath them (0909), the shortcuts in Help, what is done to the open
// document in Document, its format's own among it); every component's in Tools, each component's together. Only what can be done now is there
// (`commandList`), so the menus change with it; but for the open workspace, listed greyed so that Go names where you are.
import type { MenuBarItem, MenuBarMenu, PaletteCommand } from '@kuraa-writer/page-kit';
import { S } from './strings.js';

/** The core's commands, by id, and the menu each goes in. */
const PLACE: { readonly [id: string]: string } = {
  'core:settings': 'app',
  // Your shortcuts (0526): beside Settings, as a computer's apps have their keyboard's.
  'core:change-shortcuts': 'app',
  'core:new-document': 'file',
  'core:add-workspace': 'file',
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
  // Among the tabs and the panes (0993), beside the panes' own.
  'core:next-tab': 'view',
  'core:previous-tab': 'view',
  'core:next-pane': 'view',
  'core:previous-pane': 'view',
  'core:source': 'view',
  'core:format-bar': 'view',
  'core:back': 'go',
  'core:forward': 'go',
  'core:help': 'help',
  'core:send-report': 'help',
};

/**
 * Keys a menu has that the page does not (a browser keeps them for itself): New Document's ⌘N, as a computer's apps
 * have it, the page's own ⌥⌘N listed on the shortcuts sheet; Close's ⌘W, the tab's, as editors and browsers have it
 * (the app's Close Window takes ⇧⌘W meanwhile, and ⌘W again once no tab is open).
 */
const MENU_KEYS: { readonly [id: string]: string } = { 'core:new-document': 'Mod-n', 'core:close-tab': 'Mod-w' };

/** The open document's format's commands (1000 M3: `format:<id>`, Insert a table), in Document with the core's about it. */
const FORMAT = 'format:';

/** The workspaces' commands (0909: `core:workspace:<id>`), in Go beneath Back and Forward, a line between. */
const WORKSPACE = 'core:workspace:';

/** The panes and tabs gone to and moved by direction (1117): by their keys and Go to file's list, not ten lines more in View. */
const BY_DIRECTION = /^core:(pane|move-pane|move-tab):/;

/** The order of the menus Kuraa's items are in: the app's own where it has them, else Kuraa's own, before Window. */
const ORDER = ['app', 'file', 'edit', 'view', 'go', 'document', 'tools', 'window', 'help'];
const LABELS: { readonly [id: string]: string } = { go: S.go, document: S.document, tools: S.tools };

/**
 * Kuraa's menus always in the menu bar, whatever can be done now (0488, 0734): one that came and went with the open
 * document, or with where you had been, was disorienting. With nothing in it, Document holds a greyed line saying why;
 * Go holds Back and Forward always, each greyed while there is nowhere to go.
 */
const ALWAYS: { readonly [id: string]: readonly MenuBarItem[] } = {
  go: [
    { id: 'core:back', label: S.back, disabled: true },
    { id: 'core:forward', label: S.forward, disabled: true },
  ],
  document: [{ id: 'menu-bar:no-document', label: S.noDocument, disabled: true }],
};

/** Kuraa's menus, from what can be done now. */
export function menusOf(commands: PaletteCommand[]): MenuBarMenu[] {
  const menus = new Map<string, (MenuBarItem | null)[]>();
  /** Components' commands, by group, in the order first met. */
  const groups = new Map<string, MenuBarItem[]>();
  /** The workspaces, as the workspaces' menu lists them (0909). */
  const workspaces: MenuBarItem[] = [];
  for (const c of commands) {
    // Greyed, an item shows no keys (0734): they are the command's, given only while it can be done.
    const keys = c.disabled ? undefined : (MENU_KEYS[c.id] ?? c.keys);
    const item: MenuBarItem = { id: c.id, label: c.label, ...(keys ? { keys } : {}), ...(c.disabled ? { disabled: true } : {}) };
    if (c.id.startsWith(WORKSPACE)) {
      workspaces.push(item);
    } else if (BY_DIRECTION.test(c.id)) {
      continue;
    } else if (c.id.startsWith('core:') || c.id.startsWith(FORMAT)) {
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
  for (const [id, always] of Object.entries(ALWAYS)) {
    const items = menus.get(id) ?? [];
    if (id === 'go') menus.set(id, [...always.map((greyed) => items.find((i) => i?.id === greyed.id) ?? greyed), ...(workspaces.length ? [null, ...workspaces] : [])]);
    else if (!items.length) menus.set(id, [...always]);
  }
  return ORDER.filter((id) => menus.has(id)).map((id) => ({ id, label: LABELS[id] ?? id, items: menus.get(id)! }));
}
