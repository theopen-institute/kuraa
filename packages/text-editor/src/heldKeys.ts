// What is typed while a document is opened again under the person (0136: a feature turned on or off, its format's
// editing changed): for a moment there is no editor, and the keys went nowhere, a letter of a word or a whole title
// typed fast (0307). They are held as it opens again, and typed into it once it is there, where the person is.
import type { EditorView } from 'prosemirror-view';

/** A key held: one that types (a character, Enter, Backspace, Delete), with what changes it. */
export interface HeldKey {
  key: string;
  shiftKey: boolean;
  altKey: boolean;
}

const EDITING = new Set(['Enter', 'Backspace', 'Delete']);

/** Whether a key types, rather than commands (⌘, Ctrl) or moves: a character, or Enter, Backspace, Delete. */
const types = (e: KeyboardEvent) => !e.ctrlKey && !e.metaKey && !e.isComposing && ([...e.key].length === 1 || EDITING.has(e.key));

/**
 * Hold the keys that type, pressed while the focus is on the page itself (the editor gone) or in `root`, from now
 * until the returned function is called: it gives them, in order, and holds no more (called again, it gives none).
 * Keys meant for a dialog (while `modalOpen` says one is open: the page context's `window.modalOpen`), or for a field
 * elsewhere, are left to it.
 */
export function holdTyping(root: () => HTMLElement | null, modalOpen: () => boolean): () => HeldKey[] {
  let keys: HeldKey[] | null = [];
  const onKey = (e: KeyboardEvent) => {
    if (!keys || e.defaultPrevented || !types(e) || modalOpen()) return;
    const at = document.activeElement;
    if (at && at !== document.body && !root()?.contains(at)) return;
    e.preventDefault();
    keys.push({ key: e.key, shiftKey: e.shiftKey, altKey: e.altKey });
  };
  document.addEventListener('keydown', onKey, true);
  return () => {
    document.removeEventListener('keydown', onKey, true);
    const held = keys ?? [];
    keys = null;
    return held;
  };
}

/**
 * Type held keys into the document opened again, where the focus has been put back: its text (as typed: the
 * editor's keys, then its input rules), or a field in it such as the title (as typed there: its own keys, then
 * the browser's editing, whose input the field writes from). None if the focus is elsewhere: that is someone
 * else's to type into.
 */
export function typeHeld(view: EditorView, keys: HeldKey[]): void {
  for (const k of keys) {
    const at = document.activeElement as HTMLElement | null;
    if (view.isDestroyed || !at || !view.dom.contains(at)) return;
    const event = new KeyboardEvent('keydown', { key: k.key, shiftKey: k.shiftKey, altKey: k.altKey, bubbles: true, cancelable: true });
    if (at !== view.dom) {
      // A field of its own in the document (the title): its keys first (Enter goes down to the text), then the browser's.
      at.dispatchEvent(event);
      if (event.defaultPrevented) continue;
      if (k.key === 'Backspace') document.execCommand('delete');
      else if (k.key === 'Delete') document.execCommand('forwardDelete');
      else if (k.key !== 'Enter') document.execCommand('insertText', false, k.key);
      continue;
    }
    if (view.someProp('handleKeyDown', (f) => f(view, event))) continue;
    if (EDITING.has(k.key)) continue;
    const { from, to } = view.state.selection;
    const plain = () => view.state.tr.insertText(k.key, from, to);
    if (!view.someProp('handleTextInput', (f) => f(view, from, to, k.key, plain))) view.dispatch(plain().scrollIntoView());
  }
}
