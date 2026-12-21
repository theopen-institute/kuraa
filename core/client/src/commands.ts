// Features' commands (0091): what each does by name, with its keys said once.
// From them the core binds keys (refusing keys something else already has),
// fills menu items that name a command, and lists the keys on the Markdown and
// shortcuts sheet. Pure: featureHost.ts and Editor.vue use these.
import type { FeatureCommandItem, FeatureMenuEntry, FeatureMenuItem, FeatureMenuNote, NavigationView, ShellMenus, ShellSearch, Surface } from '@kuraa-writer/page-kit';
import type { FormatEditor, HelpItem } from '@kuraa-writer/prosemirror-kit';
import { APP_KEYS, RESERVED_KEYS, tabNumberSpec, WORKSPACE_NUMBERS } from './keys.js';
import { surfaceCommand } from './surfaces.js';

/** A command as the core holds it: whose it is, and how it is done. */
export interface BoundCommand {
  /** The feature's id. */
  feature: string;
  /** Its id within the feature (`view:<id>` for a view's, `search` for its search's). */
  id: string;
  label: string;
  keys?: string;
  /** Its keys as its feature says them, where you changed them (0526). */
  initialKeys?: string;
  about: 'workspace' | 'document' | 'editor';
  /** The sheet's heading, and what it says (false: not listed). */
  group: string;
  help: string | false;
  note?: string;
  /** Its search's (0156: `search`): its keys put the cursor in navigation's search field (the sidebar's Search, 0176). */
  search?: true;
  /** A navigation view's (0176: `view:<id>`): its keys show the view, by its id. */
  view?: string;
  /** A surface's (0417 §2: `opens`), by the surface's id: its keys open it, and close it again where it toggles. */
  surface?: string;
  /** Done (a menu item, or its keys). For an `editor` command, the open document's `editor.plugins` contribution does it instead. */
  run?(): void;
}

/** Where a feature's commands come from: the shell's points it contributes to, its views among them. */
export interface CommandSources {
  /** Its contributions to `shell.menus` (0417 §1): their commands, done as each says. */
  menus?: readonly ShellMenus[];
  /** The search it provides (`shell.search`, 0156): its keys put the cursor in navigation's field. */
  search?: ShellSearch | null;
  /** Its surfaces (0417 §2): one command for each opened by keys. */
  surfaces?: readonly Surface[];
  /** The open document's path, while one is shown: given to a `document` command (0317). */
  documentPath?: () => string | null;
  /** Its contributions to `shell.views` (0424): one command for each, showing it. */
  views?: readonly NavigationView[];
}

/**
 * A feature's commands: its own (`shell.menus`), one for each of its navigation views (`view:<id>`, 0176: showing it;
 * `shell.views`), its search's (`search`, 0156: to its field), and one for each of its surfaces that has keys (0417
 * §2: by `opens.command`). `group`: the sheet's heading for them. A `document` one is done with the open document
 * (`documentPath`, 0317).
 */
export function commandsOf(feature: { id: string }, group: string, o: CommandSources = {}): BoundCommand[] {
  const id = feature.id;
  const own: BoundCommand[] = (o.menus ?? []).flatMap((m) => m.commands ?? []).filter((c) => !c.id.startsWith('view:')).map((c) => ({
    feature: id, id: c.id, label: c.label, keys: c.keys, about: c.about ?? 'workspace', group, help: c.help ?? c.label, note: c.note,
    run: c.run ? () => {
      const path = c.about === 'document' ? o.documentPath?.() : null;
      c.run!(path ? { path } : undefined);
    } : undefined,
  }));
  const viewed: BoundCommand[] = (o.views ?? []).map((v) => ({
    feature: id, id: `view:${v.id}`, label: v.label, keys: v.keys, about: 'workspace', group, help: v.help ?? `Show ${v.label}`, view: v.id,
  }));
  const s = o.search;
  const search: BoundCommand[] = s ? [{
    feature: id, id: 'search', label: s.placeholder, keys: s.keys, about: 'workspace', group, help: s.help ?? s.placeholder, search: true,
  }] : [];
  const opened: BoundCommand[] = (o.surfaces ?? []).filter((x) => x.opens).map((x) => ({
    feature: id, id: surfaceCommand(x, id), label: x.label, keys: x.opens!.keys, about: x.about === 'document' ? 'document' : 'workspace', group, help: x.opens!.help ?? x.label, surface: x.id,
  }));
  return [...own, ...viewed, ...search, ...opened];
}

/**
 * Keys no feature may take: the app's own, and those the editor modules (that are on) list, each as it is now
 * (`editorKeys`: a module's key as you changed it, 0526); the browser's own (`browser`).
 */
export function takenKeys(editors: Record<string, FormatEditor>, editorKeys: (keys: string) => string = (k) => k, browser: string[] = []): KeyOwner[] {
  return [
    ...Object.entries(APP_KEYS).filter(([, keys]) => keys).map(([what, keys]) => ({ keys, by: `the app (${what})` })),
    ...Object.entries(RESERVED_KEYS).map(([what, keys]) => ({ keys, by: `the app or the browser (${what})` })),
    ...browser.map((keys) => ({ keys, by: 'the browser' })),
    // The workspaces' keys (0394), in an app and in a browser on a Mac: kept for them, whether there are that many workspaces or not (0532).
    ...WORKSPACE_NUMBERS.flatMap((n) => [`Mod-${n}`, `Ctrl-Mod-${n}`].map((keys) => ({ keys, by: `the app (workspace ${n})` }))),
    // A tab's by its place (0993): ⌃1–⌃9 on a Mac, Alt+1–9 elsewhere; both kept, as a component's keys are the same on each.
    ...WORKSPACE_NUMBERS.flatMap((n) => [tabNumberSpec(n, true), tabNumberSpec(n, false)].map((keys) => ({ keys, by: `the app (tab ${n})` }))),
    ...Object.entries(editors).flatMap(([id, m]) => (m.help ?? []).flatMap((h) => (h.keys ?? []).map(editorKeys).filter(Boolean).map((keys) => ({ keys, by: `the ${id} editor (${h.does})` })))),
  ];
}

/** Keys as one spelling, to compare: modifiers in one order (Mod, Ctrl, Alt, Shift), a letter's case ignored. */
export function normalKeys(spec: string): string {
  const mods = new Set<string>();
  let rest = spec;
  for (;;) {
    const m = /^(Mod|Cmd|Meta|Ctrl|Control|Alt|Option|Shift)-(.+)$/.exec(rest);
    if (!m) break;
    const w = m[1]!;
    mods.add(w === 'Cmd' || w === 'Meta' ? 'Mod' : w === 'Control' ? 'Ctrl' : w === 'Option' ? 'Alt' : w);
    rest = m[2]!;
  }
  const key = rest.length === 1 ? rest.toLowerCase() : rest;
  return [...['Mod', 'Ctrl', 'Alt', 'Shift'].filter((x) => mods.has(x)), key].join('-');
}

/** Keys someone already has: the app's, a format's, a command's. */
export interface KeyOwner {
  keys: string;
  /** Who, in words: 'the app (Settings)', 'the feature annotations (comment)'. */
  by: string;
}

/**
 * Which commands may have their keys, in order: the first to claim keys has
 * them; a later claim, or one on keys in `taken`, is refused (`refused`, with
 * who has them). Commands without keys are all kept.
 */
export function claimKeys(commands: BoundCommand[], taken: KeyOwner[]): { bound: BoundCommand[]; refused: { command: BoundCommand; by: string }[] } {
  const owners = new Map<string, string>();
  for (const t of taken) if (!owners.has(normalKeys(t.keys))) owners.set(normalKeys(t.keys), t.by);
  const bound: BoundCommand[] = [];
  const refused: { command: BoundCommand; by: string }[] = [];
  for (const c of commands) {
    if (!c.keys) {
      bound.push(c);
      continue;
    }
    const k = normalKeys(c.keys);
    const by = owners.get(k);
    if (by) {
      refused.push({ command: c, by });
      continue;
    }
    owners.set(k, `the feature ${c.feature} (${c.id})`);
    bound.push(c);
  }
  return { bound, refused };
}

/** A key of a line on the sheet that you may change (0526): its slot, its keys now ('' for none), and at first. */
export interface KeySlot {
  id: string;
  keys: string;
  initial: string;
}

/** A line of the sheet, its keys' slots where they may be changed (0526): one for each of `keys`, and more without keys. */
export type SheetItem = HelpItem & { slots?: KeySlot[] };

/** A command's slot (0526): `<feature>:<id>`, as Go to file's `>` names it. */
export const commandSlot = (c: Pick<BoundCommand, 'feature' | 'id'>): string => `${c.feature}:${c.id}`;

/**
 * The sheet's lines for commands that are listed and have keys; with `keyless`, those without too (0526: to give them
 * some), each with its slot.
 */
export function commandHelp(commands: BoundCommand[], o: { keyless?: boolean } = {}): SheetItem[] {
  return commands
    .filter((c) => (c.keys || o.keyless) && c.help !== false)
    .map((c) => ({
      group: c.group, does: c.help as string, keys: c.keys ? [c.keys] : [], ...(c.note ? { note: c.note } : {}),
      ...(o.keyless ? { slots: [{ id: commandSlot(c), keys: c.keys ?? '', initial: c.initialKeys ?? c.keys ?? '' }] } : {}),
    }));
}

export const isCommandItem = (e: FeatureMenuEntry): e is FeatureCommandItem => 'command' in e;
export const isMenuNote = (e: FeatureMenuEntry | FeatureMenuItem): e is FeatureMenuNote => 'note' in e;

/** What a menu draws: an item, or (in the document's menu) a line of words. */
export type MenuLine = FeatureMenuItem | FeatureMenuNote;

/**
 * A menu entry as a line to draw: a command's label (unless the entry gives
 * one), keys and what it does; an item or note of the feature's own as it is.
 * An entry naming a command the feature does not have is left out (said in the
 * console).
 */
export function menuItem(entry: FeatureMenuEntry, find: (id: string) => BoundCommand | undefined, run: (c: BoundCommand) => void): MenuLine | null {
  if (!isCommandItem(entry)) return entry;
  const c = find(entry.command);
  if (!c) {
    console.error(`[kuraa] a menu names the command ${entry.command}, which its feature does not have`);
    return null;
  }
  return { label: entry.label ?? c.label, keys: c.keys, testid: entry.testid, run: () => run(c) };
}
