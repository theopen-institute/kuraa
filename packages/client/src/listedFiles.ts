// The workspace's files as the page lists them (App.vue's): the host's list with the open documents' titles and
// conflicts as they are being edited, ahead of it (0178: every pane's), without the files that are about a folder or
// kept beside a document; a file's name by it, and the window's title by the open one's.
import { computed, shallowRef, watch, watchEffect, type Ref } from 'vue';
import { isAppName } from '@kuraa-writer/kernel';
import type { TreeFile, WorkspaceInfo } from './api.js';
import { S } from './strings.js';
import { untitledName } from './filenames.js';

/** Files by path, the first where two have one: a lookup, not a scan of the list (0613 2H). */
export function byPath<F extends { path: string }>(list: readonly F[]): Map<string, F> {
  const out = new Map<string, F>();
  for (const f of list) if (!out.has(f.path)) out.set(f.path, f);
  return out;
}

export interface ListedFilesContext {
  /** The host's list. */
  files: Readonly<Ref<TreeFile[]>>;
  /** The same, by path (byPath). */
  fileByPath: Readonly<Ref<ReadonlyMap<string, TreeFile>>>;
  /** The open document, the new ones with no file yet (0097), and the open workspace (whose name the title has). */
  path: Readonly<Ref<string | null>>;
  drafts: Readonly<Ref<Set<string>>>;
  workspace: Readonly<Ref<WorkspaceInfo | null>>;
  /** The files the panes show now. */
  shown: Readonly<Ref<string[]>>;
  /** The new documents asked for (0378: ＋, not the blank page), and the type a new one's name gives it. */
  askedDrafts: Readonly<Ref<Set<string>>>;
  draftType: (p: string) => string | null;
}

export function useListedFiles(ctx: ListedFilesContext) {
  const { files, path, drafts, workspace, shown } = ctx;

  /** The open documents' titles as they are being edited, ahead of the host's list, by path (0178: every pane's). */
  const liveTitles = shallowRef(new Map<string, string | null>());
  /** Their conflicts as they are being edited, likewise. */
  const liveConflicts = shallowRef(new Map<string, number>());
  const setLiveTitle = (p: string, t: string | null) => {
    if (liveTitles.value.get(p) !== t || !liveTitles.value.has(p)) liveTitles.value = new Map(liveTitles.value).set(p, t);
  };
  /**
   * A document no pane shows has no live title, once the host's list has caught up with it (0310): its title as typed
   * is kept until the list has it, or has another (renamed meanwhile, here or elsewhere), which is then the one shown.
   * Its title as listed when it was last shown, by path, to tell.
   */
  const listedWhenLeft = new Map<string, string | null | undefined>();
  watch([shown, files, liveTitles], () => {
    const live = liveTitles.value;
    if (!live.size) return;
    const open = new Set(shown.value);
    const listed = ctx.fileByPath.value;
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
    if (next) liveTitles.value = next;
  });
  /**
   * Their icons as they are being edited (0413), likewise: kept while a pane shows the document, and until the host's
   * list has the same, or the list has changed since it was left (the icon changed elsewhere meanwhile).
   */
  const liveIcons = shallowRef(new Map<string, string | null>());
  const setLiveIcon = (p: string, icon: string | null) => {
    if (liveIcons.value.get(p) !== icon || !liveIcons.value.has(p)) liveIcons.value = new Map(liveIcons.value).set(p, icon);
  };
  const iconListedWhenLeft = new Map<string, string | undefined>();
  watch([shown, files, liveIcons], () => {
    const live = liveIcons.value;
    if (!live.size) return;
    const open = new Set(shown.value);
    const listed = ctx.fileByPath.value;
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
    if (next) liveIcons.value = next;
  });
  const setLiveConflicts = (p: string, n: number) => {
    if (liveConflicts.value.get(p) !== n) liveConflicts.value = new Map(liveConflicts.value).set(p, n);
  };
  /** The files, with the open documents' live titles and conflicts; what features keep beside a document (0082), and its own files (0109), are shown with it, not apart. */
  const shownFiles = computed(() => {
    const live = liveTitles.value;
    const c = liveConflicts.value;
    const icons = liveIcons.value;
    // The app's own files in folders (`.kuraa-order`, a manuscript's: 0093) are not shown: they are about the folder. Nor
    // the owner's files whose readers leave them out (0687), known still, so a tab opened on one stays.
    const listed = files.value.filter((f) => !f.of && !f.unlisted && !isAppName(f.path.slice(f.path.lastIndexOf('/') + 1)));
    if (!live.size && !c.size && !icons.size) return listed;
    return listed.map((f) => {
      let out = f;
      if (live.has(f.path) && 'title' in f && f.title !== live.get(f.path)) out = { ...out, title: live.get(f.path)! };
      if (c.has(f.path) && (f.conflicts ?? 0) !== c.get(f.path)) out = { ...out, conflicts: c.get(f.path) || undefined };
      if (icons.has(f.path) && (f.icon ?? null) !== icons.get(f.path)) {
        const { icon: _was, ...rest } = out;
        const icon = icons.get(f.path);
        out = icon ? { ...rest, icon } : rest;
      }
      return out;
    });
  });

  /**
   * The files as the file tree draws them: these, and a new document asked for while a pane shows it, before it has a
   * file (0378), so its row is there at once, in the folder it will be made in, its live title as it is typed.
   */
  const treeFiles = computed((): TreeFile[] => {
    const asked = ctx.askedDrafts.value;
    if (!asked.size) return shownFiles.value;
    const open = new Set(shown.value);
    const listed = ctx.fileByPath.value;
    const rows = [...asked].filter((p) => open.has(p) && !listed.has(p));
    if (!rows.length) return shownFiles.value;
    return [...shownFiles.value, ...rows.map((p): TreeFile => ({ path: p, type: ctx.draftType(p), title: liveTitles.value.get(p) ?? null }))];
  });

  /** The files as shown, by path. */
  const shownByPath = computed(() => byPath(shownFiles.value));
  /**
   * A file of the list, as shown (with its live title), by path; or one of the owner's kept from the list (0687), as
   * the host has it, so a pane opened on it from Settings › Workspace knows what it is.
   */
  const fileAt = (p: string | null) => {
    if (!p) return null;
    const unlisted = ctx.fileByPath.value.get(p);
    return shownByPath.value.get(p) ?? (unlisted?.unlisted ? unlisted : null);
  };
  /** What a file is called: its title; else when it was made, where its name says so (0270); else its filename. */
  const nameOf = (p: string) => fileAt(p)?.title || untitledName(p) || p.slice(p.lastIndexOf('/') + 1);
  /** What the open file is called: its title, or its filename. */
  const fileName = computed(() => (path.value ? nameOf(path.value) : null));

  watchEffect(() => {
    // A draft (0097) has no name of its own yet: the workspace's alone.
    const own = path.value && drafts.value.has(path.value) ? null : fileName.value;
    document.title = [own, workspace.value?.name, S.app.title].filter(Boolean).join(' · ');
  });

  return { liveTitles, setLiveTitle, setLiveIcon, setLiveConflicts, shownFiles, treeFiles, fileAt, nameOf, fileName };
}
