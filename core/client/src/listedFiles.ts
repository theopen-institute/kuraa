// The workspace's files as the page lists them (App.vue's): the host's list with the open documents' titles and
// conflicts as they are being edited, ahead of it (0178: every pane's), without the files that are about a folder or
// kept beside a document; a file's name by it, and the window's title by the open one's. What is typed in an open
// document is told of its file alone (0835: `edited`), not as the list changing.
import { computed, shallowRef, watch, watchEffect, type Ref } from 'vue';
import { isAppName } from '@kuraa-writer/kernel';
import type { TreeFile } from './api.js';
import { byPath, useShellState } from './shellState.js';
import { S } from './strings.js';
import { untitledName } from './filenames.js';
import { scopeKind } from './workspaceScope.js';

/**
 * The window's shared state (0635) gives the rest: the host's list and the same by path (byPath), the open document,
 * the new ones with no file yet (0097), and the open workspace (whose name the title has).
 */
export interface ListedFilesContext {
  /** The files the panes show now. */
  shown: Readonly<Ref<string[]>>;
  /** The new documents asked for (0378: ＋, not the blank page), and the type a new one's name gives it. */
  askedDrafts: Readonly<Ref<Set<string>>>;
  draftType: (p: string) => string | null;
  /**
   * One file changed as its document is edited (0835): its title, icon or conflicts as they are typed, in a pane here;
   * the file as the list has it now. Nothing else of the list changed with it.
   */
  edited?: (file: TreeFile) => void;
}

const NO_ROWS: readonly string[] = Object.freeze([]);

/**
 * The open documents' titles, conflicts and icons as they are being edited, ahead of the host's list, by path: the open
 * workspace's (1000 R6), a file of the same path in another being another document. With what the list said of each
 * when it was last shown (below).
 */
const LIVE = scopeKind('the open documents as they are edited', () => ({
  titles: shallowRef(new Map<string, string | null>()),
  conflicts: shallowRef(new Map<string, number>()),
  icons: shallowRef(new Map<string, string | null>()),
  titleListedWhenLeft: new Map<string, string | null | undefined>(),
  iconListedWhenLeft: new Map<string, string | undefined>(),
  conflictsListedWhenLeft: new Map<string, number>(),
}));

export function useListedFiles(ctx: ListedFilesContext) {
  const state = useShellState();
  const { files, fileByPath, path, workspace } = state;
  const { shown } = ctx;

  /** What is typed in the open workspace's documents (LIVE). */
  const liveOf = () => state.scope.value.of(LIVE);
  /** The open documents' titles as they are being edited, ahead of the host's list, by path (0178: every pane's). */
  const liveTitles = computed(() => liveOf().titles.value);
  /** Their conflicts as they are being edited, likewise. */
  const liveConflicts = computed(() => liveOf().conflicts.value);
  const setLiveTitle = (p: string, t: string | null) => {
    // A document named by its file (0878, 0877) has its file's name for its title, as the host lists it: never what its
    // header says as it is edited.
    if (workspace.value?.parameters?.naming === 'file') return;
    const { titles } = liveOf();
    if (titles.value.get(p) !== t || !titles.value.has(p)) titles.value = new Map(titles.value).set(p, t);
  };
  /**
   * A document no pane shows has no live title, once the host's list has caught up with it (0310): its title as typed
   * is kept until the list has it, or has another (renamed meanwhile, here or elsewhere), which is then the one shown.
   * Its title as listed when it was last shown, by path, to tell (`titleListedWhenLeft`).
   */
  watch([shown, files, liveTitles], () => {
    const { titles, titleListedWhenLeft: listedWhenLeft } = liveOf();
    const live = titles.value;
    if (!live.size) return;
    const open = new Set(shown.value);
    const listed = fileByPath.value;
    let next: Map<string, string | null> | null = null;
    for (const [p, title] of live) {
      if (open.has(p)) {
        listedWhenLeft.delete(p);
        continue;
      }
      const f = listed.get(p);
      const now = f && 'title' in f ? f.title : undefined;
      if (!listedWhenLeft.has(p)) listedWhenLeft.set(p, now);
      if (f && now !== title && now === listedWhenLeft.get(p)) continue;
      (next ??= new Map(live)).delete(p);
      listedWhenLeft.delete(p);
    }
    if (next) titles.value = next;
  });
  /**
   * Their icons as they are being edited (0413), likewise: kept while a pane shows the document, and until the host's
   * list has the same, or the list has changed since it was left (the icon changed elsewhere meanwhile).
   */
  const liveIcons = computed(() => liveOf().icons.value);
  const setLiveIcon = (p: string, icon: string | null) => {
    const { icons } = liveOf();
    if (icons.value.get(p) !== icon || !icons.value.has(p)) icons.value = new Map(icons.value).set(p, icon);
  };
  watch([shown, files, liveIcons], () => {
    const { icons, iconListedWhenLeft } = liveOf();
    const live = icons.value;
    if (!live.size) return;
    const open = new Set(shown.value);
    const listed = fileByPath.value;
    let next: Map<string, string | null> | null = null;
    for (const [p, icon] of live) {
      if (open.has(p)) {
        iconListedWhenLeft.delete(p);
        continue;
      }
      const now = listed.get(p)?.icon;
      if (!iconListedWhenLeft.has(p)) iconListedWhenLeft.set(p, now);
      if (listed.has(p) && (now ?? null) !== icon && now === iconListedWhenLeft.get(p)) continue;
      (next ??= new Map(live)).delete(p);
      iconListedWhenLeft.delete(p);
    }
    if (next) icons.value = next;
  });
  const setLiveConflicts = (p: string, n: number) => {
    const { conflicts } = liveOf();
    if (conflicts.value.get(p) !== n) conflicts.value = new Map(conflicts.value).set(p, n);
  };
  /**
   * Their conflicts as counted in the editor, likewise (1000 A13): kept while a pane shows the document, and until the
   * host's list has the same, or the list has changed since it was left (a later merge kept some, or they were
   * resolved elsewhere), which is then the count shown.
   */
  watch([shown, files, liveConflicts], () => {
    const { conflicts, conflictsListedWhenLeft } = liveOf();
    const live = conflicts.value;
    if (!live.size) return;
    const open = new Set(shown.value);
    const listed = fileByPath.value;
    let next: Map<string, number> | null = null;
    for (const [p, n] of live) {
      if (open.has(p)) {
        conflictsListedWhenLeft.delete(p);
        continue;
      }
      const now = listed.get(p)?.conflicts ?? 0;
      if (!conflictsListedWhenLeft.has(p)) conflictsListedWhenLeft.set(p, now);
      if (listed.has(p) && now !== n && now === conflictsListedWhenLeft.get(p)) continue;
      (next ??= new Map(live)).delete(p);
      conflictsListedWhenLeft.delete(p);
    }
    if (next) conflicts.value = next;
  });
  /**
   * The host's list as shown: what features keep beside a document (0082), and its own files (0109), are shown with it,
   * not apart. The app's own files in folders (`.kuraa-order`, a manuscript's: 0093) are not shown: they are about the
   * folder. Nor the owner's files whose readers leave them out (0687), known still, so a tab opened on one stays.
   */
  const listed = computed(() => files.value.filter((f) => !f.of && !f.unlisted && !isAppName(f.path.slice(f.path.lastIndexOf('/') + 1))));
  /** A file of the list with its live title, conflicts and icon (as the maps given have them, else as they are now): itself where they change nothing. */
  function live(f: TreeFile, titles = liveTitles.value, conflicts = liveConflicts.value, icons = liveIcons.value): TreeFile {
    let out = f;
    if (titles.has(f.path) && 'title' in f && f.title !== titles.get(f.path)) out = { ...out, title: titles.get(f.path)! };
    if (conflicts.has(f.path) && (f.conflicts ?? 0) !== conflicts.get(f.path)) out = { ...out, conflicts: conflicts.get(f.path) || undefined };
    if (icons.has(f.path) && (f.icon ?? null) !== icons.get(f.path)) {
      const { icon: _was, ...rest } = out;
      const icon = icons.get(f.path);
      out = icon ? { ...rest, icon } : rest;
    }
    return out;
  }
  /** The files, with the open documents' live titles and conflicts. */
  const shownFiles = computed(() => {
    if (!liveTitles.value.size && !liveConflicts.value.size && !liveIcons.value.size) return listed.value;
    return listed.value.map((f) => live(f));
  });

  /**
   * A new document asked for while a pane shows it, before it has a file (0378): the paths of their rows, so each is
   * there at once, in the folder it will be made in; its row, its live title as it is typed.
   */
  const draftRows = computed((): readonly string[] => {
    const asked = ctx.askedDrafts.value;
    if (!asked.size) return NO_ROWS;
    const open = new Set(shown.value);
    const listedNow = fileByPath.value;
    const rows = [...asked].filter((p) => open.has(p) && !listedNow.has(p));
    return rows.length ? rows : NO_ROWS;
  });
  const draftRow = (p: string, titles = liveTitles.value): TreeFile => ({ path: p, type: ctx.draftType(p), title: titles.get(p) ?? null });
  /** The files as the file tree draws them: these, and the new documents' rows. */
  const treeFiles = computed((): TreeFile[] => (draftRows.value.length ? [...shownFiles.value, ...draftRows.value.map((p) => draftRow(p))] : shownFiles.value));
  /**
   * What the tree lists, but for what is typed in the open documents: navigation is told the files changed as this
   * does (App.vue), and of a file edited alone (`edited`, below), not given the list again for each character (0835).
   */
  const treeListed = computed(() => [listed.value, draftRows.value] as const);

  /** The files listed, by path. */
  const listedByPath = computed(() => byPath(listed.value));
  // A title, an icon or conflicts typed (or no longer kept, the list having caught up): each file whose row changed
  // with it said alone (0835), those in neither the list nor the new documents' rows not at all.
  watch([liveTitles, liveConflicts, liveIcons], ([titles, conflicts, icons], [titlesWere, conflictsWere, iconsWere]) => {
    if (!ctx.edited) return;
    const rows = new Set(draftRows.value);
    for (const p of new Set([...titles.keys(), ...titlesWere.keys(), ...conflicts.keys(), ...conflictsWere.keys(), ...icons.keys(), ...iconsWere.keys()])) {
      const f = listedByPath.value.get(p);
      if (!f && !rows.has(p)) continue;
      const now = f ? live(f, titles, conflicts, icons) : draftRow(p, titles);
      const was = f ? live(f, titlesWere, conflictsWere, iconsWere) : draftRow(p, titlesWere);
      if (now.title !== was.title || now.conflicts !== was.conflicts || now.icon !== was.icon) ctx.edited(now);
    }
  });

  /** A file of the list, as shown (with its live title), by path: the list not made again for it (0834). */
  const shownFileAt = (p: string) => {
    const f = listedByPath.value.get(p);
    return f && live(f);
  };
  /**
   * The same; or one of the owner's kept from the list (0687), as the host has it, so a pane opened on it from
   * Settings › Workspace knows what it is.
   */
  const fileAt = (p: string | null) => {
    if (!p) return null;
    const f = shownFileAt(p);
    if (f) return f;
    const unlisted = fileByPath.value.get(p);
    return unlisted?.unlisted ? unlisted : null;
  };
  /** What a file is called: its title, or the one given it (1112); else when it was made, where its name says so (0270); else its filename. */
  const nameOf = (p: string) => fileAt(p)?.title || fileAt(p)?.called || untitledName(p) || p.slice(p.lastIndexOf('/') + 1);
  /** What the open file is called: its title, or its filename. */
  const fileName = computed(() => (path.value ? nameOf(path.value) : null));

  watchEffect(() => {
    // A draft (0097) has no name of its own yet: the workspace's alone.
    const own = path.value && state.drafts().has(path.value) ? null : fileName.value;
    document.title = [own, workspace.value?.name, S.app.title].filter(Boolean).join(' · ');
  });

  return { liveTitles, setLiveTitle, setLiveIcon, setLiveConflicts, listed, shownFiles, shownFileAt, treeFiles, treeListed, fileAt, nameOf, fileName };
}
