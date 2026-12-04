// Edit › Undo and Redo in the desktop app's menu bar, chosen there or from Go to file's list (0398): where text is
// typed, the text's own undo; elsewhere, the last change to files (0397), as ⌘Z does. The keys never come here while
// the page has them (⌘Z in an editor, or where no text is typed): the menu has only what the page leaves.
import { typesText } from './keys.js';

/** Undo (or redo) where the focus is now: in its text, else the files' (`files`: whether there was something). */
export function undoWhereFocused(redo: boolean, files: (redo: boolean) => boolean, doc: Document = document): void {
  const el = doc.activeElement;
  if (!el || !typesText(el)) {
    files(redo);
    return;
  }
  // As the system asks an editor (its historyUndo): Kuraa's (editing.ts's historyKeys) and CodeMirror's do theirs.
  const asked = new InputEvent('beforeinput', { inputType: redo ? 'historyRedo' : 'historyUndo', bubbles: true, cancelable: true });
  el.dispatchEvent(asked);
  if (asked.defaultPrevented) return;
  // A text field or area: the webview's own undo, which is theirs. Never in an editor that did not take it: the
  // webview's undo would change its page under it.
  const tag = el.tagName.toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA') doc.execCommand(redo ? 'redo' : 'undo');
}
