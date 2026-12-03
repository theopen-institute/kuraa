// The workspace's files as the page lists them (App.vue's): the host's list with the open documents' titles and
// conflicts as they are being edited, ahead of it (0178: every pane's), without the files that are about a folder or
// kept beside a document; a file's name by it, and the window's title by the open one's.
import { computed, shallowRef, watchEffect, type Ref } from 'vue';
import type { TreeFile, WorkspaceInfo } from './api.js';
import { S } from './strings.js';
import { untitledName } from './filenames.js';

export interface ListedFilesContext {
  /** The host's list. */
  files: Readonly<Ref<TreeFile[]>>;
  /** The open document, the new ones with no file yet (0097), and the open workspace (whose name the title has). */
  path: Readonly<Ref<string | null>>;
  drafts: Readonly<Ref<Set<string>>>;
  workspace: Readonly<Ref<WorkspaceInfo | null>>;
}

export function useListedFiles(ctx: ListedFilesContext) {
  const { files, path, drafts, workspace } = ctx;

  /** The open documents' titles as they are being edited, ahead of the host's list, by path (0178: every pane's). */
  const liveTitles = shallowRef(new Map<string, string | null>());
  /** Their conflicts as they are being edited, likewise. */
  const liveConflicts = shallowRef(new Map<string, number>());
  const setLiveTitle = (p: string, t: string | null) => {
    if (liveTitles.value.get(p) !== t || !liveTitles.value.has(p)) liveTitles.value = new Map(liveTitles.value).set(p, t);
  };
  const setLiveConflicts = (p: string, n: number) => {
    if (liveConflicts.value.get(p) !== n) liveConflicts.value = new Map(liveConflicts.value).set(p, n);
  };
  /** The files, with the open documents' live titles and conflicts; what features keep beside a document (0082), and its own files (0109), are shown with it, not apart. */
  const shownFiles = computed(() => {
    const live = liveTitles.value;
    const c = liveConflicts.value;
    // The app's own files in folders (`.kuraa-order`, a manuscript's: 0093) are not shown: they are about the folder.
    const listed = files.value.filter((f) => !f.of && !f.path.slice(f.path.lastIndexOf('/') + 1).startsWith('.kuraa-'));
    if (!live.size && !c.size) return listed;
    return listed.map((f) => {
      let out = f;
      if (live.has(f.path) && 'title' in f && f.title !== live.get(f.path)) out = { ...out, title: live.get(f.path)! };
      if (c.has(f.path) && (f.conflicts ?? 0) !== c.get(f.path)) out = { ...out, conflicts: c.get(f.path) || undefined };
      return out;
    });
  });

  /** A file of the list, as shown (with its live title), by path. */
  const fileAt = (p: string | null) => (p ? shownFiles.value.find((f) => f.path === p) ?? null : null);
  /** What a file is called: its title; else when it was made, where its name says so (0266); else its filename. */
  const nameOf = (p: string) => fileAt(p)?.title || untitledName(p) || p.slice(p.lastIndexOf('/') + 1);
  /** What the open file is called: its title, or its filename. */
  const fileName = computed(() => (path.value ? nameOf(path.value) : null));

  watchEffect(() => {
    // A draft (0097) has no name of its own yet: the workspace's alone.
    const own = path.value && drafts.value.has(path.value) ? null : fileName.value;
    document.title = [own, workspace.value?.name, S.app.title].filter(Boolean).join(' · ');
  });

  return { liveTitles, setLiveTitle, setLiveConflicts, shownFiles, fileAt, nameOf, fileName };
}
