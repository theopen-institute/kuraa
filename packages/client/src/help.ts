// The Markdown and shortcuts sheet's contents: what each format's editor module
// says its cues and keys do (FormatEditor.help, built beside its key bindings),
// then the client's own keys (APP_KEYS, which its handlers use). Nothing here is
// written twice, so the sheet says what the keys do.
import type { FormatEditor, HelpItem } from '@kuraa-writer/prosemirror-kit';
import { APP_KEYS } from './keys.js';
import { S } from './strings.js';

export interface HelpGroup {
  title: string;
  items: HelpItem[];
  /** Whether it is the client's (the sheet's second column) rather than writing's (the editor modules' and features'). */
  app?: boolean;
}

/** The client's own keys, by group; `newDocument`, the keys for a new document here (the desktop app has ⌘N as well). */
/** A workspace given a key (0394): its name, and the key as the app spells keys. */
export interface WorkspaceKeyLine { name: string; keys: string }

export function clientHelp(newDocument: string[] = [APP_KEYS.newDocument], workspaces: WorkspaceKeyLine[] = []): HelpGroup[] {
  const h = S.help;
  const group = (title: string, items: Omit<HelpItem, 'group'>[]): HelpGroup => ({
    title,
    items: items.map((i) => ({ group: title, ...i })),
    app: true,
  });
  return [
    group(h.findYourWay, [
      { does: h.newDocument, keys: newDocument },
      { does: h.navigation, keys: [APP_KEYS.navigation] },
      { does: h.back, keys: [APP_KEYS.back] },
      { does: h.forward, keys: [APP_KEYS.forward] },
      { does: h.beside, keys: [APP_KEYS.beside] },
      { does: h.splitDown, keys: [APP_KEYS.splitDown] },
      // Each workspace given a key (0394), by its number.
      ...workspaces.map((w) => ({ does: h.openWorkspace(w.name), keys: [w.keys] })),
    ]),
    group(h.app, [
      { does: h.undo, keys: [APP_KEYS.undo], note: h.undoNote },
      { does: h.redo, keys: [APP_KEYS.redo] },
      { does: h.menu, keys: [APP_KEYS.menu], note: h.menuNote },
      { does: h.preferences, keys: [APP_KEYS.preferences] },
      { does: h.help, keys: [APP_KEYS.help] },
    ]),
    // The file list's keys are the files view's (0087): its lines come with it, in this group, the client's column.
    group(h.tree, []),
  ];
}

/**
 * The sheet: the editor modules' help, grouped as they group it, each line
 * once (R Markdown's includes Markdown's), then the client's. A module's line
 * whose group the client also has (a format's under Editing, say) is listed
 * there, before the client's. `modules` are the editor modules that
 * are on, by type id.
 */
export function helpSheet(modules: Record<string, FormatEditor>, newDocument?: string[], workspaces?: WorkspaceKeyLine[]): HelpGroup[] {
  const groups = new Map<string, HelpGroup>();
  const app = clientHelp(newDocument, workspaces);
  const appTitles = new Set(app.map((g) => g.title));
  const key = (i: HelpItem) => `${i.group}|${i.type ?? ''}|${(i.keys ?? []).join(' ')}|${i.does}`;
  const seen = new Set<string>();
  const add = (item: HelpItem) => {
    if (seen.has(key(item))) return;
    seen.add(key(item));
    let g = groups.get(item.group);
    if (!g) groups.set(item.group, (g = { title: item.group, items: [], app: appTitles.has(item.group) }));
    g.items.push(item);
  };
  const lines = Object.values(modules).flatMap((m) => m.help ?? []);
  for (const item of lines) if (!appTitles.has(item.group)) add(item);
  for (const g of app) {
    for (const item of lines) if (item.group === g.title) add(item);
    for (const item of g.items) add(item);
  }
  return [...groups.values()];
}

/** Whether a line has `query` in what it is, its note, its cue or its keys (as shown, `label` naming them). */
export function helpMatches(item: HelpItem, query: string, label: (key: string) => string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const text = [item.does, item.note ?? '', item.type ?? '', ...(item.keys ?? []).map(label), item.group].join(' ').toLowerCase();
  return q.split(/\s+/).every((w) => text.includes(w));
}
