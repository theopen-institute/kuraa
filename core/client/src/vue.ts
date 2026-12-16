// Small Vue helpers for the client's components.
import { onBeforeUnmount, onMounted, shallowRef, triggerRef, watch, type Directive, type Ref, type ShallowRef } from 'vue';
import { focusBack, focusPlace, openModal } from './focus.js';

/**
 * An object that changes outside Vue and says so through subscribe (the chunk
 * runner), as a ref: reading `.value` in a template or computed re-renders it on
 * every change. The object itself is never proxied.
 */
export function useLive<T extends { subscribe(fn: () => void): () => void }>(source: () => T): ShallowRef<T> {
  const live = shallowRef(source()) as ShallowRef<T>;
  watch(source, (next, _prev, onCleanup) => {
    live.value = next;
    onCleanup(next.subscribe(() => triggerRef(live)));
  }, { immediate: true });
  return live;
}

/**
 * `v-focus`: focus the element when it appears (if the value is not false). In
 * a dialog not shown yet (its fields appear first), it is what the dialog
 * focuses as it opens (`autofocus`).
 */
export const vFocus: Directive<HTMLElement, boolean | undefined> = {
  mounted(el, binding) {
    if (binding.value === false) return;
    if (el.closest('dialog:not([open])')) el.autofocus = true;
    else el.focus();
  },
};

/**
 * Show the <dialog> in `root` as a modal dialog while it is mounted (focus.ts):
 * the page behind inert, Tab going round inside it, Escape calling `onEscape`,
 * focus moved into it and back where it was when it closes. The <dialog> carries
 * its label (and role="alertdialog" for a question before something happens);
 * a press on it outside its box (`@mousedown.self`) is a press outside.
 */
export function useDialog(root: Readonly<Ref<HTMLDialogElement | null>>, onEscape?: () => void): void {
  let release: (() => void) | null = null;
  // Where focus was before the dialog's fields (v-focus) took it, and the caret.
  const previous = focusPlace();
  onMounted(() => {
    if (root.value) release = openModal(root.value, { onEscape, previous });
  });
  onBeforeUnmount(() => {
    release?.();
    release = null;
  });
}

/**
 * For a panel beside the document (Search, Preview): not modal, but when it
 * closes with focus inside it, focus goes back where it was before it opened.
 */
export function useReturnFocus(root: Readonly<Ref<HTMLElement | null>>): void {
  const previous = focusPlace();
  onBeforeUnmount(() => {
    if (root.value?.contains(document.activeElement) && previous.el?.isConnected) focusBack(previous);
  });
}
