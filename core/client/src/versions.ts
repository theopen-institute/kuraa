// Versions of the open document (App.vue's): a past one from the history (History's, a component's since 0317), or the
// copy of an outside edit the host kept beside the file, shown in a pane in its live editor's place, compared with now
// and restored. Saving a version by name is History's (DocumentService.saveVersion).
import type { DocumentType } from '@kuraa-writer/kernel';
import type { CommitInfo } from './api.js';
import { askConfirm } from './ask.js';
import { keepingFields } from './docActions.js';
import { useShellState } from './shellState.js';
import { S } from './strings.js';
import type { OpenDocument } from '@kuraa-writer/page-kit';

/** What is shown in place of a live document: a past version from the history, or the copy of an outside edit the host kept beside the file (`outside`, its path), each comparable with now and restorable. */
export type Viewing = { commit: CommitInfo | null; outside?: string; text: string; compare?: boolean };

/**
 * The window's shared state (0635) gives the rest: the host, the panes (the one worked in, the active), the open
 * document, the app's note and saying what went wrong.
 */
export interface VersionsContext {
  /** A file's type as a document, by its path; none for one shown as it is (1167: a PDF), whose versions have no text. */
  typeAt: (p: string) => DocumentType | undefined;
  /** The open document's type, the document as its surface gives it (0423 §3), and the version shown in its place. */
  type: () => DocumentType | undefined;
  document: () => OpenDocument | null;
  viewing: () => Viewing | null;
  /** What components keep through a restore (0182). */
  restoreKeeps: () => string[];
  /** The open file's history has a version more. */
  historyChanged: () => void;
}

export function useVersions(ctx: VersionsContext) {
  const { api, layout, path, notice, fail, panes, rooms } = useShellState();
  // A pane's own (the version shown in it, how many times one was asked for: the last asked wins), and its file;
  // `noPane`, what paneOf gives for a pane there is not (closed meanwhile), shared, so nothing is shown in it.

  /** Show a past version of a pane's file (null: back to the live one; the active pane's, unless said). The last asked wins, and only for the file still shown there. */
  async function view(commit: CommitInfo | null, group = layout.value.active) {
    const pane = panes.paneOf(group);
    if (pane === panes.noPane) return;
    const n = ++pane.viewAsked;
    const p = panes.pathOf(group);
    if (!commit || !p) {
      pane.viewing = null;
      return;
    }
    try {
      const text = ctx.typeAt(p) ? await api.value.textAt(commit.hash, commit.path || p) : '';
      if (n === pane.viewAsked && p === panes.pathOf(group)) pane.viewing = { commit, text };
    } catch (e) {
      if (n === pane.viewAsked) fail(e);
    }
  }

  /** Show changes of this person's that were not kept (0072), as the history has them: to read, and compare with now. */
  async function showNotKept(commit: string) {
    const p = path.value;
    if (!p) return;
    try {
      const entry = (await api.value.history(p)).find((c) => c.hash === commit);
      if (entry && p === path.value) await view(entry);
    } catch (e) {
      fail(e);
    }
  }

  /** Show the copy of an outside edit the host kept beside a pane's file (decision 0037), to read or compare with now. */
  async function viewOutside(savedAs: string, compare: boolean, group = layout.value.active) {
    const pane = panes.paneOf(group);
    if (pane === panes.noPane) return;
    const n = ++pane.viewAsked;
    const p = panes.pathOf(group);
    try {
      const text = await api.value.fileText(savedAs);
      if (n === pane.viewAsked && p === panes.pathOf(group)) pane.viewing = { commit: null, outside: savedAs, text, compare };
    } catch (e) {
      if (n === pane.viewAsked) fail(e);
    }
  }
  function outsideConflict(savedAs: string, group = layout.value.active) {
    const name = savedAs.slice(savedAs.lastIndexOf('/') + 1);
    notice.value = {
      kind: 'warn',
      text: S.editor.outsideConflict(name),
      document: true,
      actions: [
        { label: S.common.open, run: () => void viewOutside(savedAs, false, group), testid: 'outside-open' },
        { label: S.common.compare, run: () => void viewOutside(savedAs, true, group), testid: 'outside-compare' },
      ],
    };
  }

  /** Make a file shown as it is what it was in the version shown (1167): the one there now stays in its history. */
  async function restoreFile(v: Viewing, commit: CommitInfo, p: string) {
    const date = S.versions.date(commit.date);
    if (!(await askConfirm(S.versions.restoreFileAsk(date), S.versions.restore)) || ctx.viewing() !== v) return;
    try {
      await api.value.restoreFile(commit.hash, commit.path || p, p);
    } catch (e) {
      fail(e);
      return;
    }
    ctx.historyChanged();
    if (ctx.viewing() === v) void view(null);
    notice.value = { kind: 'info', text: S.versions.restored(date), document: true };
  }

  /** Make the document read as the version shown (a past one, or an outside edit's copy), as this person's edit. */
  async function restoreVersion() {
    const v = ctx.viewing();
    if (!v) return;
    const p = path.value;
    if (v.commit && p && !ctx.typeAt(p)) return restoreFile(v, v.commit, p);
    const date = v.commit ? S.versions.date(v.commit.date) : null;
    // Why saving the open document is paused (git busy outside the app), as its room says (rooms.ts).
    const paused = rooms.value?.savePaused(layout.value.active) ?? null;
    if (paused) {
      notice.value = { kind: 'warn', text: S.versions.restorePaused(paused), document: true };
      return;
    }
    const ok = date
      ? await askConfirm(S.versions.restoreAsk(date), S.versions.restore)
      : await askConfirm(S.versions.useOutsideAsk(v.outside ?? ''), S.versions.useOutside);
    if (!ok || ctx.viewing() !== v) return;
    // What components keep through a restore as it is now (0182: the document's id, which links name it by).
    const now = ctx.document()?.text();
    const type = ctx.type();
    const text = type && now != null ? keepingFields(type, v.text, now, ctx.restoreKeeps()) : v.text;
    if (!ctx.document()?.replaceText(text)) {
      notice.value = { kind: 'warn', text: S.versions.cannotRestore, document: true };
      return;
    }
    void view(null);
    notice.value = { kind: 'info', text: date ? S.versions.restored(date) : S.versions.usedOutside, document: true };
  }

  return { view, showNotKept, viewOutside, outsideConflict, restoreVersion };
}
