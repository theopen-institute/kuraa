// The features' commands (0091, 0176, 0192, 0313, 0526; 0417 §1, §2, §7), out of featureHost.ts: each feature's, its
// surfaces' with keys, its views' and its search's, bound to keys once on one keyboard map (as you changed them, the
// app's and the formats' first), done from a key, the palette or a menu; and the menus drawn from them: a feature's
// lines, the open document's ⋯ menu, a file's right-click menu, and their lines on the shortcuts sheet.
// Browser specs: shortcuts.spec.ts, quick-open.spec.ts, feature-hooks.spec.ts
import { computed, watch, type Ref } from 'vue';
import type { DocumentType } from '@kuraa-writer/kernel';
import { SHELL_MENUS_2, SHELL_VIEWS, type DocumentMenuContext, type EditorCommand, type FeatureMenuEntry, type FeatureMenuItem, type OpenDocument, type PaletteCommand } from '@kuraa-writer/page-kit';
import { claimKeys, commandHelp, commandSlot, commandsOf, isCommandItem, isMenuNote, menuItem, normalKeys, type BoundCommand, type KeyOwner, type MenuLine } from './commands.js';
import { contributedTo, ownTo, type SlotContribution } from './pointsInUse.js';
import { prosemirrorHold, READS_VIEW, type ActiveFeature } from './features.js';
import { SURFACE, type usePanels } from './panels.js';
import { keyMatches, specOnlyTypes } from './keys.js';
import type { ContextItem } from './ContextMenu.vue';

/** What features add to the ⋯ menu: their panels, each ticked while open, and the rest in groups. */
export type FeatureMenu = { panels: (FeatureMenuItem & { checked: boolean })[]; groups: MenuLine[][] };

/** Where a surface is shown with the document, listed under Show in its ⋯ menu as panels beside it are (0417 §2). */
const SHOWN_BESIDE = new Set(['side', 'beside', 'over']);

/** What the commands ask of the shell: whether a document is shown, keys as you changed them, an editor's commands done. */
export interface CommandsShell {
  /** A live document is open (a document's commands can be done, its keys work). */
  documentShown(): boolean;
  /** The open document's path, while one is shown: given to a `document` command (0317). */
  documentPath?(): string | null;
  /** Keys that are not features' to take (0091): the app's, and the formats' editor modules'. */
  takenKeys?(): KeyOwner[];
  /** A command's keys as you changed them (0526), by its slot and its keys at first: '' for none. */
  shortcutOf?(slot: string, initial?: string): string;
  /** Keys a component names (its own command's, an editor module's), as they are now (0526); as named if not known. */
  shownKeys?(keys: string): string;
  /** Do a feature's `editor` command in the open document (its `editor.plugins` contribution's `commands`). */
  /** Whether there is an editor to do an `editor` command in: the open document's, or a folder view's (1116); as `documentShown` where not said. */
  editorShown?(): boolean;
  runEditorCommand?(feature: string, id: string): boolean | undefined;
}

/** What the commands are made from and do: the features in use, the slot's search, the surfaces and their panels. */
export interface CommandsFrom extends Pick<ReturnType<typeof usePanels>, 'surfaces' | 'surfaceById' | 'findPanel' | 'panelHere' | 'openSurface' | 'closeSurface' | 'surfaceOpen'> {
  features: Readonly<Ref<ActiveFeature[]>>;
  /** The workspace's search (0156), the slot's provider (0417 §7). */
  search: Readonly<Ref<{ active: ActiveFeature; spec: SlotContribution<'search'> } | null>>;
  /** Its keys pressed: navigation puts the cursor in its field; a navigation view's: navigation shows it (0176). */
  askSearch(): void;
  askView(key: string): void;
}

export function useFeatureCommands(o: CommandsShell, from: CommandsFrom) {
  const { features, search, surfaces, surfaceById, findPanel, panelHere, openSurface, closeSurface, surfaceOpen, askSearch, askView } = from;
  const editorHere = () => o.editorShown?.() ?? o.documentShown();
  /** Whether a command may be used now: a document's with a document; a surface's where it may be shown. */
  const commandHere = (c: BoundCommand) => {
    if (c.about !== 'document') return true;
    if (o.documentShown()) return true;
    // A surface's about the document (beside a shown file, or a version, where it says so).
    const panel = c.surface ? findPanel(c.feature, `${SURFACE}${c.surface}`) : undefined;
    return !!panel && panelHere(panel);
  };
  /** A feature's group, as its contributions to `shell.menus` say it (the first that does): its sheet's heading, its menus'. */
  const groupOf = (f: ActiveFeature): string | undefined => ownTo(f, SHELL_MENUS_2).find((m) => m.group !== undefined)?.group;
  // Commands (0091): each feature's, and one for each of its surfaces with keys and its views, with their keys bound
  // once (the first to claim keys has them; keys the app or a format has are never taken), filling menu items that name
  // them, and on the sheet. Each feature's from the shell's points (0417 §1: `shell.menus`, its search from
  // `shell.search`).
  const allCommands = computed<BoundCommand[]>(() => features.value.flatMap((f) => commandsOf(f.feature, groupOf(f) ?? f.status.label, {
    menus: ownTo(f, SHELL_MENUS_2),
    // Only the slot's search has its keys (0417 §7).
    search: search.value?.active === f ? search.value.spec : null,
    surfaces: surfaces.value.filter((x) => x.active === f).map((x) => x.surface),
    documentPath: () => o.documentPath?.() ?? null,
    views: contributedTo([f], SHELL_VIEWS).map((x) => x.value),
  })));
  // One keyboard map (0417 §2, 0418 §4): the app's keys and the formats' first, then each feature's, surfaces' among
  // them, in the order features are listed; a claim on keys something has already is refused as the feature comes into
  // use, said in the console and in Settings › Components.
  // Each command's keys as you changed them (0526), or as its feature says them; none where you gave those to another.
  const chosen = computed(() => allCommands.value.map((c): BoundCommand => {
    const keys = o.shortcutOf ? o.shortcutOf(commandSlot(c), c.keys) || undefined : c.keys;
    return { ...c, keys, ...(c.keys ? { initialKeys: c.keys } : {}) };
  }));
  const claimed = computed(() => claimKeys(chosen.value, o.takenKeys?.() ?? []));
  /** The commands, those refused their keys without them (they are still done from menus). */
  const commands = computed(() => {
    const refused = new Set(claimed.value.refused.map((r) => r.command));
    return chosen.value.map((c) => (refused.has(c) ? { ...c, keys: undefined } : c));
  });
  /**
   * Keys as a component names them, as they are now (0526): a command's, as it said them, the keys it has now (none: '');
   * any other, an editor module's say, as the page has it.
   */
  function shownKeys(keys: string): string {
    const n = normalKeys(keys);
    const c = commands.value.find((x) => x.initialKeys && normalKeys(x.initialKeys) === n);
    if (c) return c.keys ?? '';
    return o.shownKeys?.(keys) ?? keys;
  }
  const said = new Set<string>();
  watch(() => claimed.value.refused, (refused) => {
    for (const { command: c, by } of refused) {
      const k = `${c.feature}:${c.id}:${c.keys}`;
      if (said.has(k)) continue;
      said.add(k);
      console.warn(`[kuraa] the feature ${c.feature}'s command ${c.id} is not bound to ${c.keys}: ${by} has those keys`);
    }
  }, { immediate: true });
  /** Whether a command has keys that only type (a letter, Enter: 0831 R5), which the page's keys then look at too. */
  const typedKeys = computed(() => commands.value.some((c) => !!c.keys && specOnlyTypes(c.keys)));
  /** The `editor` commands (0091), each by its feature and id: an editor binds those with keys while it has the focus. */
  const editorCommandList = computed((): EditorCommand[] => commands.value.filter((c) => c.about === 'editor').map((c) => ({ feature: c.feature, id: c.id, label: c.label, ...(c.keys ? { keys: c.keys } : {}) })));

  function runCommand(c: BoundCommand) {
    if (c.surface) openSurface(c.surface);
    else if (c.search) askSearch();
    else if (c.view) askView(`${c.feature}:${c.view}`);
    else if (c.about === 'editor') o.runEditorCommand?.(c.feature, c.id);
    else if (!commandHere(c)) return;
    else c.run?.();
  }
  /**
   * A key pressed on the page that a command answers to: done. A surface's keys open it; if it is open, close it, or
   * ask it again where it does not toggle (0089, 0417 §2). An `editor` one's, pressed outside the editor (which does it
   * itself), is done in the open document's editor (or a folder view's, 1116), where it is shown and the command applies (0313: ⌘F with the
   * focus elsewhere). True if it was a command's.
   */
  function commandKey(e: KeyboardEvent): boolean {
    for (const c of commands.value) {
      if (!c.keys || !keyMatches(e, c.keys)) continue;
      if (c.about === 'editor') {
        if (!editorHere() || !o.runEditorCommand?.(c.feature, c.id)) continue;
        e.preventDefault();
        return true;
      }
      // A document's command waits for a document (the keys do nothing without one).
      if (!commandHere(c)) return false;
      e.preventDefault();
      if (c.surface) {
        // A surface's keys open it, and close it while it is open where it toggles (0417 §2).
        if (surfaceOpen(c.surface) && surfaceById(c.surface)?.surface.opens?.toggle !== false) closeSurface(c.surface);
        else openSurface(c.surface);
      } else if (c.search) {
        askSearch();
      } else if (c.view) {
        askView(`${c.feature}:${c.view}`);
      } else {
        c.run?.();
      }
      return true;
    }
    return false;
  }
  /**
   * Every feature's commands that may be used now, by name (0192: Go to file's, after `>`): a document's and
   * the editor's only while a document (or a folder view with editors, 1116) is shown; Go to file's own dialog, and a search's field, not among them.
   */
  function featureCommandList(): PaletteCommand[] {
    return commands.value
      // Not a surface's that is open (Go to file's own, listing them).
      .filter((c) => !c.search && (c.about === 'editor' ? editorHere() : commandHere(c)) && !(c.surface && surfaceOpen(c.surface)))
      .map((c) => ({ id: `${c.feature}:${c.id}`, label: c.label, keys: c.keys, group: c.group, run: () => runCommand(c) }));
  }
  /** A feature's menu entries as lines to draw: a command named by its label, keys and what it does (0091); notes as they are. */
  function menuLines(feature: string, entries: FeatureMenuEntry[]): MenuLine[] {
    return entries.flatMap((e) => menuItem(e, (id) => commands.value.find((c) => c.feature === feature && c.id === id), runCommand) ?? []);
  }
  /** A feature's menu entries as items, where a menu has no lines of words (a file's, ＋). */
  function menuItems(feature: string, entries: FeatureMenuEntry[]): FeatureMenuItem[] {
    return menuLines(feature, entries).filter((l): l is FeatureMenuItem => !isMenuNote(l));
  }

  /**
   * What features add to the open document's ⋯ menu (0192): their surfaces shown with the document, together under
   * Show, each ticked while it is open; and the rest, each feature's lines in a group of their own, those of features with one heading on the
   * shortcuts sheet (Preview's and the Outline's) together. Made as the menu opens, each given the open document (0423
   * §3: as its surface gave it, none while it opens), its live view and header (0094: its words).
   */
  function documentMenu(path: string, type: DocumentType, source: boolean, doc: OpenDocument | null): FeatureMenu {
    return openMenu((f) => {
      // Its entries from `shell.menus` (0417 §1), each given the document.
      // The editor's view, ProseMirror's, only where its manifest names kuraa.prosemirror (1000 K4).
      const pm = prosemirrorHold(f.feature.id, () => f.status.points);
      const document: DocumentMenuContext = { path, type, source, view: pm.held(READS_VIEW, () => doc?.view() ?? null), header: () => doc?.header() ?? null, opened: () => pm.opened(doc) };
      return ownTo(f, SHELL_MENUS_2).flatMap((m) => m.documentMenu?.(document) ?? []);
    });
  }
  /** What features add to the ⋯ menu of a file shown as it is (1160: History), listed as a document's. */
  const shownFileMenu = (path: string): FeatureMenu => openMenu((f) => ownTo(f, SHELL_MENUS_2).flatMap((m) => m.shownMenu?.(path) ?? []));
  /** The ⋯ menu's lines from each feature's entries. */
  function openMenu(entriesOf: (f: ActiveFeature) => FeatureMenuEntry[]): FeatureMenu {
    const panels: FeatureMenu['panels'] = [];
    const groups = new Map<string, MenuLine[]>();
    for (const f of features.value) {
      let entries: FeatureMenuEntry[];
      try {
        entries = entriesOf(f);
      } catch (e) {
        console.error(`[kuraa] the feature ${f.feature.id} could not add to the menu`, e);
        continue;
      }
      const find = (id: string) => commands.value.find((c) => c.feature === f.feature.id && c.id === id);
      const lines: MenuLine[] = [];
      for (const e of entries) {
        const c = isCommandItem(e) ? find(e.command) : undefined;
        const line = menuItem(e, find, runCommand);
        if (!line) continue;
        // A surface beside the document, in the side column or over it under Show (0417 §2); one that is a dialog, a
        // thing to do, with the rest.
        const surface = c?.surface ? surfaceById(c.surface)?.surface : undefined;
        if (surface && !isMenuNote(line) && SHOWN_BESIDE.has(surface.place.region ?? surface.place.layer ?? '')) panels.push({ ...line, checked: surfaceOpen(surface.id) });
        else lines.push(line);
      }
      if (!lines.length) continue;
      const key = groupOf(f) ?? `feature:${f.feature.id}`;
      groups.set(key, [...(groups.get(key) ?? []), ...lines]);
    }
    return { panels, groups: [...groups.values()] };
  }
  /** Items features add to a file's right-click menu (0417 §1: `shell.menus`). */
  function fileMenu(path: string, together?: readonly string[]): ContextItem[] {
    return features.value.flatMap((f) => {
      try {
        return menuItems(f.feature.id, ownTo(f, SHELL_MENUS_2).flatMap((m) => m.fileMenu?.(path, together) ?? [])).map((i) => ({ label: i.label, run: i.run, testid: i.testid, ...(i.makes ? { makes: true } : {}), ...(i.addsFiles ? { addsFiles: true } : {}), ...(i.folderKind ? { folderKind: i.folderKind } : {}) }));
      } catch (e) {
        console.error(`[kuraa] the feature ${f.feature.id} could not add to a file's menu`, e);
        return [];
      }
    });
  }
  /** Whether a component says a folder is of its kind by the folder it is in (1149: inside a templates folder). */
  function ofKind(folder: string): boolean {
    return features.value.some((f) => {
      try {
        return ownTo(f, SHELL_MENUS_2).some((m) => m.ofKind?.(folder) ?? false);
      } catch (e) {
        console.error(`[kuraa] the feature ${f.feature.id} could not say what kind of folder ${folder} is`, e);
        return false;
      }
    });
  }
  /** Their lines on the Markdown and shortcuts sheet, as editor modules' are given: their commands' keys, then their own lines. */
  const help = computed(() => Object.fromEntries(features.value.flatMap((f) => {
    const lines = [...commandHelp(commands.value.filter((c) => c.feature === f.feature.id), { keyless: true }), ...ownTo(f, SHELL_MENUS_2).flatMap((m) => m.help ?? [])];
    return lines.length ? [[`feature:${f.feature.id}`, { help: lines }]] : [];
  })));
  return { commands, claimed, shownKeys, editorCommandList, runCommand, commandKey, typedKeys, featureCommandList, menuLines, menuItems, documentMenu, shownFileMenu, fileMenu, ofKind, help };
}
