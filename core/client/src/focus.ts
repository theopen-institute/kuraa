// Modal dialogs and focus. Every modal dialog, the Vue ones (useDialog in vue.ts)
// and the plain-DOM questions (ask.ts), is a native <dialog> opened with
// showModal() (0160): the browser puts it in the top layer, makes the page
// behind it inert (for the pointer, the keyboard and a screen reader alike) and
// sends Escape to the one on top. What is ours: Tab goes round inside it (the
// browser would go on to its own address bar), focus goes into it and back
// where it was afterwards, with the caret, and Escape is the dialog's to answer.
import { tabbable } from 'tabbable';

/**
 * The elements Tab reaches inside `root`, in order, as tabbable (focus-trap's) tells them: not those in a disabled
 * fieldset, hidden or inert; one radio button of a group; a positive tabindex first.
 */
export function focusables(root: HTMLElement): HTMLElement[] {
  return tabbable(root) as HTMLElement[];
}

/** Where focus is, to give it back later: the element, and the caret in it when it is text being edited. */
export interface FocusPlace { el: HTMLElement | null; caret: Range | null }

export function focusPlace(): FocusPlace {
  const el = document.activeElement as HTMLElement | null;
  const sel = window.getSelection();
  const caret = el?.isContentEditable && sel?.rangeCount && el.contains(sel.anchorNode) ? sel.getRangeAt(0).cloneRange() : null;
  return { el, caret };
}

/**
 * Focus back where it was, with the caret where it was in text being edited.
 * Focusing an editable element puts the caret at its start in Firefox, and the
 * editor (ProseMirror) takes that as the person's move: what they typed next, or
 * an image just added, would go at the top of the document. Not scrolled to: the page stays where the person had it
 * (a text's caret out of sight, scrolled away from since it opened, is not brought into view by a dialog closed).
 */
export function focusBack(place: FocusPlace): void {
  place.el?.focus({ preventScroll: true });
  const { caret } = place;
  if (!caret || !caret.startContainer.isConnected || !caret.endContainer.isConnected || document.activeElement !== place.el) return;
  const sel = window.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(caret);
}

/** What is open over the page, the last on top: modal dialogs, and the document's menu (keys for the page wait). */
const open: object[] = [];

/** Whether a modal dialog (or the document's menu) is open: keys meant for the page behind it wait. */
export const dialogOpen = (): boolean => open.length > 0;

/** How many are open, one over another: one alone is the only dialog in front of the page (Settings, 0552). */
export const dialogsOpen = (): number => open.length;

/** Keys for the page wait until the returned function is called (the document's menu, while it is open). */
export function holdKeys(): () => void {
  const entry = {};
  open.push(entry);
  return () => {
    const i = open.indexOf(entry);
    if (i >= 0) open.splice(i, 1);
  };
}

/**
 * Show `dialog` as a modal dialog until the returned function is called: Escape
 * calls `onEscape` (if given), Tab goes round inside it, focus moves into it (to
 * `initial`, or what has `autofocus`, or the first thing that takes it), and
 * goes back where it was afterwards (`previous`, if focus has moved already),
 * with the caret where it was (focusBack).
 */
export function openModal(dialog: HTMLDialogElement, options: { onEscape?: () => void; initial?: HTMLElement | null; previous?: FocusPlace } = {}): () => void {
  const place = options.previous ?? focusPlace();
  const previous = place.el;
  const { onEscape } = options;
  const mine = (e: Event) => (e.target as Element | null)?.closest('dialog') === dialog;
  const onKey = (e: KeyboardEvent) => {
    if (!mine(e)) return;
    if (e.key === 'Escape') {
      // Something inside answered it already (a menu open in the dialog, a field's own Escape).
      if (e.defaultPrevented) return;
      // Prevented, the browser does not close the dialog: Vue closes it, by `onEscape`.
      e.preventDefault();
      e.stopPropagation();
      onEscape?.();
    } else if (e.key === 'Tab') {
      const items = focusables(dialog);
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (!first || !last) {
        e.preventDefault();
      } else if (e.shiftKey && (active === first || active === dialog)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    }
  };
  // Escape with focus outside every dialog (on the page itself, as a clicked button keeps none in WebKit).
  const onCancel = (e: Event) => {
    e.preventDefault();
    onEscape?.();
  };
  // Closed by the browser all the same (a second Escape with nothing done between, in Chromium):
  // shown again, as only Vue closes it, and taken as Escape.
  const onClose = () => {
    dialog.showModal();
    onEscape?.();
  };
  dialog.addEventListener('keydown', onKey);
  dialog.addEventListener('cancel', onCancel);
  dialog.addEventListener('close', onClose);
  dialog.showModal();
  const entry = {};
  open.push(entry);
  const initial = options.initial ?? dialog.querySelector<HTMLElement>('[autofocus]') ?? focusables(dialog)[0] ?? dialog;
  if (initial === dialog && !dialog.hasAttribute('tabindex')) dialog.setAttribute('tabindex', '-1');
  initial.focus();
  // A selection left in the text behind: WebKit types into it even with a button in here focused.
  // (The caret is in `place`, to put back.)
  const sel = window.getSelection();
  if (sel?.rangeCount && !dialog.contains(sel.anchorNode)) sel.removeAllRanges();
  return () => {
    const i = open.indexOf(entry);
    if (i < 0) return;
    open.splice(i, 1);
    dialog.removeEventListener('keydown', onKey);
    dialog.removeEventListener('cancel', onCancel);
    dialog.removeEventListener('close', onClose);
    // Back where it was, unless that is gone, or focus has moved on into another dialog meanwhile.
    const now = document.activeElement;
    const elsewhere = !!now && now !== document.body && !dialog.contains(now);
    // Out of the top layer first: the page behind is inert until then.
    if (dialog.open) dialog.close();
    if (previous?.isConnected && !elsewhere) focusBack(place);
    else if (!previous?.isConnected) {
      const top = [...document.querySelectorAll<HTMLDialogElement>('dialog:modal')].pop();
      if (top) (focusables(top)[0] ?? top).focus();
    }
  };
}
