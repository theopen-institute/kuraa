// Versions of the open document (App.vue's): a past one from the history, or the copy of an outside edit the host kept
// beside the file, shown in a pane in its live editor's place, compared with now and restored; and a version saved by
// name.
import type { Ref } from 'vue';
import type { DocumentType } from '@kuraa/kernel';
import type { CommitInfo, HostApi } from './api.js';
import { askConfirm, askText } from './ask.js';
import { keepingFields } from './docActions.js';
import { S } from './strings.js';
import type { Notice } from './types.js';
import type Editor from './Editor.vue';

/** What is shown in place of a live document: a past version from the history, or the copy of an outside edit the host kept beside the file (`outside`, its path), each comparable with now and restorable. */
export type Viewing = { commit: CommitInfo | null; outside?: string; text: string; compare?: boolean };

export interface VersionsContext {
  api: () => HostApi;
  /** The pane worked in. */
  activeGroup: () => string;
  /** A pane's own: the version shown in it, and how many times one was asked for (the last asked wins). */
  paneOf: (group: string) => { viewing: Viewing | null; viewAsked: number };
  /** What paneOf gives for a pane there is not (closed meanwhile): shared, so nothing is shown in it. */
  noPane: { viewing: Viewing | null; viewAsked: number };
  /** A pane's file, if it shows one. */
  pathOf: (group: string) => string | null;
  /** The open document (the active pane's), its type, what it is called, its live editor and the version shown in its place. */
  path: () => string | null;
  type: () => DocumentType | undefined;
  fileName: () => string | null;
  editor: () => InstanceType<typeof Editor> | null;
  viewing: () => Viewing | null;
  notice: Ref<Notice | null>;
  fail: (e: unknown) => void;
  /** What components keep through a restore (0182). */
  restoreKeeps: () => string[];
  /** Goes up as the history has a new commit: the history panel asks again. */
  historyKey: Ref<number>;
}

export function useVersions(ctx: VersionsContext) {
  const { notice, fail, historyKey } = ctx;

  /** Show a past version of a pane's file (null: back to the live one; the active pane's, unless said). The last asked wins, and only for the file still shown there. */
  async function view(commit: CommitInfo | null, group = ctx.activeGroup()) {
    const pane = ctx.paneOf(group);
    if (pane === ctx.noPane) return;
    const n = ++pane.viewAsked;
    const p = ctx.pathOf(group);
    if (!commit || !p) {
      pane.viewing = null;
      return;
    }
    try {
      const text = await ctx.api().textAt(commit.hash, commit.path || p);
      if (n === pane.viewAsked && p === ctx.pathOf(group)) pane.viewing = { commit, text };
    } catch (e) {
      if (n === pane.viewAsked) fail(e);
    }
  }

  /** Show changes of this person's that were not kept (0072), as the history has them: to read, and compare with now. */
  async function showNotKept(commit: string) {
    const p = ctx.path();
    if (!p) return;
    try {
      const entry = (await ctx.api().history(p)).find((c) => c.hash === commit);
      if (entry && p === ctx.path()) await view(entry);
    } catch (e) {
      fail(e);
    }
  }

  /** Show the copy of an outside edit the host kept beside a pane's file (decision 0037), to read or compare with now. */
  async function viewOutside(savedAs: string, compare: boolean, group = ctx.activeGroup()) {
    const pane = ctx.paneOf(group);
    if (pane === ctx.noPane) return;
    const n = ++pane.viewAsked;
    const p = ctx.pathOf(group);
    try {
      const text = await ctx.api().fileText(savedAs);
      if (n === pane.viewAsked && p === ctx.pathOf(group)) pane.viewing = { commit: null, outside: savedAs, text, compare };
    } catch (e) {
      if (n === pane.viewAsked) fail(e);
    }
  }
  function outsideConflict(savedAs: string, group = ctx.activeGroup()) {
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

  /** Make the document read as the version shown (a past one, or an outside edit's copy), as this person's edit. */
  async function restoreVersion() {
    const v = ctx.viewing();
    if (!v) return;
    const date = v.commit ? S.versions.date(v.commit.date) : null;
    const paused = ctx.editor()?.savePaused();
    if (paused) {
      notice.value = { kind: 'warn', text: S.versions.restorePaused(paused), document: true };
      return;
    }
    const ok = date
      ? await askConfirm(S.versions.restoreAsk(date), S.versions.restore)
      : await askConfirm(S.versions.useOutsideAsk(v.outside ?? ''), S.versions.useOutside);
    if (!ok || ctx.viewing() !== v) return;
    // What components keep through a restore as it is now (0182: the document's id, which links name it by).
    const now = ctx.editor()?.text();
    const type = ctx.type();
    const text = type && now != null ? keepingFields(type, v.text, now, ctx.restoreKeeps()) : v.text;
    if (!ctx.editor()?.replaceText(text)) {
      notice.value = { kind: 'warn', text: S.versions.cannotRestore, document: true };
      return;
    }
    void view(null);
    notice.value = { kind: 'info', text: date ? S.versions.restored(date) : S.versions.usedOutside, document: true };
  }

  async function saveVersion() {
    const p = ctx.path();
    if (!p) return;
    const message = (await askText(S.versions.namePrompt, S.versions.defaultName(ctx.fileName() ?? p), S.versions.saveVersion))?.trim();
    if (!message) return;
    try {
      await ctx.api().version(p, message);
      notice.value = { kind: 'info', text: S.versions.saved(message), document: true };
      historyKey.value++;
    } catch (e) {
      fail(e);
    }
  }

  return { view, showNotKept, viewOutside, outsideConflict, restoreVersion, saveVersion };
}
