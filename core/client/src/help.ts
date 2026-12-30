// The Markdown and shortcuts sheet's contents: what each format's editor module
// says its cues and keys do (FormatEditor.help, built beside its key bindings),
// then the client's own keys (APP_KEYS, which its handlers use). Nothing here is
// written twice, so the sheet says what the keys do. Each key you may change has
// its slot (0526), and the sheet changes them.
import type { FormatEditor, HelpItem } from '@kuraa-writer/prosemirror-kit';
import { normalKeys, type KeySlot, type SheetItem } from './commands.js';
import { APP_KEY_DEFAULTS, APP_KEYS, PANE_SIDES, TAB_KEYS, tabNumberSpec, WORKSPACE_NUMBERS, type AppKeyName } from './keys.js';
import { APP_SLOTS, changeable, CORE_KEYLESS, editorSlot } from './shortcuts.js';
import { S } from './strings.js';

export type { KeySlot, SheetItem } from './commands.js';

export interface HelpGroup {
  title: string;
  items: SheetItem[];
  /** Whether it is the client's (the sheet's second column) rather than writing's (the editor modules' and features'). */
  app?: boolean;
}

/** One of the first nine workspaces (0394, 0532): its name, and its key as the app spells keys. */
export interface WorkspaceKeyLine { name: string; keys: string }

/** What the sheet is made with, beside the editor modules' and features' lines. */
export interface SheetOptions {
  /** The first nine workspaces, each with its key (0532). */
  workspaces?: WorkspaceKeyLine[];
  /** An editor module's key as it is now (0526: yours, '' for none): as the module says it, if not given. */
  editorKeys?: (keys: string) => string;
  /** One of the app's commands without keys at first (0526), as you gave it keys ('' for none). */
  coreKeys?: (id: string) => string;
  /** Whether the tabs and the panes have keys (0993): in the app, not in a browser, which keeps them for its own tabs. */
  tabKeys?: boolean;
}

/** A line for one of the app's keys you may change (0526): its keys now, and its slot. */
function appLine(name: AppKeyName, does: string): Omit<SheetItem, 'group'> {
  const keys = APP_KEYS[name];
  return { does, keys: keys ? [keys] : [], slots: [{ id: APP_SLOTS[name]!, keys, initial: APP_KEY_DEFAULTS[name] }] };
}

/** A line for one of the app's commands without keys at first (0526): listed once you give it some, or to give it some. */
function keylessLine(id: (typeof CORE_KEYLESS)[number], does: string, coreKeys: (id: string) => string): Omit<SheetItem, 'group'> {
  const keys = coreKeys(id);
  return { does, keys: keys ? [keys] : [], slots: [{ id, keys, initial: '' }] };
}

/** The client's own keys, by group, with the app's commands you may give keys to (0526). */
export function clientHelp(workspaces: WorkspaceKeyLine[] = [], coreKeys: (id: string) => string = () => '', tabKeys = false): HelpGroup[] {
  const h = S.help;
  const c = S.commands;
  const group = (title: string, items: Omit<SheetItem, 'group'>[]): HelpGroup => ({
    title,
    items: items.map((i) => ({ group: title, ...i })),
    app: true,
  });
  return [
    group(h.findYourWay, [
      appLine('newDocument', h.newDocument),
      appLine('navigation', h.navigation),
      appLine('back', h.back),
      appLine('forward', h.forward),
      appLine('beside', h.beside),
      appLine('splitDown', h.splitDown),
      keylessLine('core:split-window-right', c.splitWindowRight, coreKeys),
      keylessLine('core:split-window-down', c.splitWindowDown, coreKeys),
      keylessLine('core:close-pane', c.closePane, coreKeys),
      keylessLine('core:close-tab', c.closeTab, coreKeys),
      // Among the tabs and the panes (0993), in the app alone: a browser keeps these keys for its own tabs.
      ...(tabKeys
        ? [
            { does: c.nextTab, keys: [TAB_KEYS.nextTab] },
            { does: c.previousTab, keys: [TAB_KEYS.previousTab] },
            { does: h.tabAt, keys: WORKSPACE_NUMBERS.map((n) => tabNumberSpec(n)), note: h.tabAtNote },
            { does: c.nextPane, keys: [TAB_KEYS.nextPane] },
            { does: c.previousPane, keys: [TAB_KEYS.previousPane] },
            { does: c.goToPaneAt, keys: PANE_SIDES.map((s) => s.go) },
            { does: c.movePaneTo, keys: PANE_SIDES.map((s) => s.move) },
            { does: c.moveTab(-1), keys: [TAB_KEYS.moveTabLeft] },
            { does: c.moveTab(1), keys: [TAB_KEYS.moveTabRight] },
          ]
        : []),
      keylessLine('core:add-workspace', c.addWorkspace, coreKeys),
      // The first nine workspaces, each by its key (0532): its place in the order arranged in Settings › You.
      ...workspaces.map((w) => ({ does: h.openWorkspace(w.name), keys: [w.keys], note: h.workspaceNote })),
    ]),
    group(c.documentGroup, [
      appLine('source', h.source),
      keylessLine('core:format-bar', h.formatBar, coreKeys),
      keylessLine('core:document-settings', S.menu.documentSettings, coreKeys),
      keylessLine('core:copy-link', c.copyLink, coreKeys),
    ]),
    group(h.app, [
      { does: h.undo, keys: [APP_KEYS.undo], note: h.undoNote },
      { does: h.redo, keys: [APP_KEYS.redo] },
      appLine('menu', h.menu),
      appLine('preferences', h.preferences),
      appLine('help', h.help),
      keylessLine('core:notifications', c.notifications, coreKeys),
    ]),
    // The file list's keys are the files view's (0087): its lines come with it, in this group, the client's column.
    group(h.tree, []),
  ];
}

/** An editor module's line, its keys as they are now, each that may be changed with its slot (0526). */
function editorLine(item: HelpItem, editorKeys: (keys: string) => string): SheetItem {
  if (!item.keys?.length) return item;
  const slots: KeySlot[] = item.keys.map((k) => (changeable(k) ? { id: editorSlot(k), keys: editorKeys(k), initial: k } : { id: '', keys: k, initial: k }));
  return { ...item, keys: slots.map((s) => s.keys).filter(Boolean), slots };
}

/**
 * The sheet: the editor modules' help, grouped as they group it, each line
 * once (R Markdown's includes Markdown's), then the client's. A module's line
 * whose group the client also has (a format's under Editing, say) is listed
 * there, before the client's. `modules` are the editor modules that are on, by
 * type id, and the features' lines (`feature:<id>`, their commands' keys as
 * they are now).
 */
export function helpSheet(modules: Record<string, FormatEditor>, o: SheetOptions = {}): HelpGroup[] {
  const groups = new Map<string, HelpGroup>();
  const app = clientHelp(o.workspaces, o.coreKeys, o.tabKeys);
  const appTitles = new Set(app.map((g) => g.title));
  // A line once, by what it is and its keys at first.
  const key = (i: SheetItem) => `${i.group}|${i.type ?? ''}|${(i.slots?.map((s) => s.initial) ?? i.keys ?? []).join(' ')}|${i.does}`;
  const seen = new Set<string>();
  const add = (item: SheetItem) => {
    if (seen.has(key(item))) return;
    seen.add(key(item));
    let g = groups.get(item.group);
    if (!g) groups.set(item.group, (g = { title: item.group, items: [], app: appTitles.has(item.group) }));
    g.items.push(item);
  };
  const editorKeys = o.editorKeys ?? ((k: string) => k);
  const lines = Object.entries(modules).flatMap(([id, m]) => (m.help ?? []).map((i): SheetItem => (id.startsWith('feature:') ? i : editorLine(i, editorKeys))));
  for (const item of lines) if (!appTitles.has(item.group)) add(item);
  for (const g of app) {
    for (const item of lines) if (item.group === g.title) add(item);
    for (const item of g.items) add(item);
  }
  return [...groups.values()];
}

/** Whether a line is shown while shortcuts are not being changed: it has keys, or a cue to type. */
export const listed = (item: SheetItem): boolean => !!(item.keys?.length || item.type);

/** Who has a key on the sheet (0526): the line, and the slot it may be taken from ('' where it may not). */
export interface KeyOwnerLine { item: SheetItem; slot: string }

/**
 * Who has each key on the sheet (0526), by the keys as compared: the line, and the slot where it may be given away
 * ('' where it may not: Undo's, a workspace's, the file list's arrows).
 */
export function keyOwners(groups: HelpGroup[]): Map<string, KeyOwnerLine> {
  const out = new Map<string, KeyOwnerLine>();
  for (const g of groups) {
    for (const item of g.items) {
      if (item.slots) {
        for (const s of item.slots) if (s.keys && !out.has(normalKeys(s.keys))) out.set(normalKeys(s.keys), { item, slot: s.id });
      } else {
        for (const k of item.keys ?? []) if (!out.has(normalKeys(k))) out.set(normalKeys(k), { item, slot: '' });
      }
    }
  }
  return out;
}

/** Whether a line has `query` in what it is, its note, its cue or its keys (as shown, `label` naming them). */
export function helpMatches(item: HelpItem, query: string, label: (key: string) => string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const text = [item.does, item.note ?? '', item.type ?? '', ...(item.keys ?? []).map(label), item.group].join(' ').toLowerCase();
  return q.split(/\s+/).every((w) => text.includes(w));
}
