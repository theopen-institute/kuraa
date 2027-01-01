// The page alone (0120, App.vue's): asked by a component (composition mode). All else hidden (style.css), full screen
// where the platform allows; left by Escape (where nothing else takes it), by leaving full screen, or when no document
// is open, nor a folder's view with documents to write in (1131).
// Browser specs: composition.spec.ts (it defines no test id: `pnpm e2e-for` finds the spec by this line)
import { nextTick, onBeforeUnmount, onMounted, watch, type Ref } from 'vue';
import type { EditorView as PMView } from 'prosemirror-view';
import { useShellState } from './shellState.js';

export interface PageAloneContext {
  /** Whether the page is alone (the features' runtime keeps it). */
  pageAlone: Ref<boolean>;
  setPageAlone: (on: boolean) => void;
  /** The open document's live view, given the focus as the page is left alone. */
  view: () => PMView | null | undefined;
  /** The focus given to the open document: to its text, or the Source of it shown (1156). */
  focus: () => void;
  /** Whether there is something to write in: a document open, or a folder's view with editors in it. None, and the page is not alone. */
  shown: () => boolean;
}

export function usePageAlone(ctx: PageAloneContext) {
  const { pageAlone } = ctx;
  let wentFull = false;
  watch(pageAlone, (on) => {
    if (on) {
      wentFull = false;
      void document.documentElement.requestFullscreen?.().then(() => (wentFull = true), () => undefined);
      // Writing is what it is for: the page has the focus (the menu it was asked from may have had it). Not given
      // again where it has it: that would put back a selection the editor has not yet read from a click.
      void nextTick(() => {
        if (!ctx.view()?.hasFocus()) ctx.focus();
      });
    } else if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined);
  });
  function onFullscreen() {
    if (!document.fullscreenElement && wentFull && pageAlone.value) ctx.setPageAlone(false);
    if (!document.fullscreenElement) wentFull = false;
  }
  useShellState().keys.register('page-alone', {
    // What is open over the page is looked for below, not by the dialogs' count.
    inDialog: () => true,
    hear: (e) => {
      if (!pageAlone.value || e.key !== 'Escape') return false;
      // A menu or a dialog over the page takes Escape first; otherwise it is the page alone's, before the editor's own.
      if (document.querySelector('dialog[open], [role="menu"], [role="dialog"]')) return false;
      e.preventDefault();
      e.stopPropagation();
      ctx.setPageAlone(false);
      return true;
    },
  });
  onMounted(() => document.addEventListener('fullscreenchange', onFullscreen));
  onBeforeUnmount(() => document.removeEventListener('fullscreenchange', onFullscreen));
  watch(() => pageAlone.value && !ctx.shown(), (nothing) => {
    if (nothing) ctx.setPageAlone(false);
  });
  return { pageAlone };
}
