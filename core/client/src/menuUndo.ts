// Edit › Undo and Redo in the desktop app's menu bar, chosen there or from Go to file's list (0398): where text is
// typed, the text's own undo; in what keeps a history of its own (the theme editor's, 0405, its sliders and pickers
// too), its own; elsewhere, the last change to files (0397), as ⌘Z does. The keys never come here while the page has
// them (⌘Z in an editor, or where no text is typed): the menu has only what the page leaves.
import { typesText } from './keys.js';

/** Undo (or redo) where the focus is now: in its text, else the files' (`files`: whether there was something). */
export function undoWhereFocused(redo: boolean, files: (redo: boolean) => boolean, doc: Document = document): void {
  const el = doc.activeElement;
  // As the system asks an editor (its historyUndo): Kuraa's (editing.ts's historyKeys) and CodeMirror's do theirs, and
  // so does what around the focus keeps a history of its own (the theme editor's).
  const asked = new InputEvent('beforeinput', { inputType: redo ? 'historyRedo' : 'historyUndo', bubbles: true, cancelable: true });
  if (el && el !== doc.body) el.dispatchEvent(asked);
  if (asked.defaultPrevented) return;
  if (!el || !typesText(el)) {
    files(redo);
    return;
  }
  // A text field or area: the webview's own undo, which is theirs. Never in an editor that did not take it: the
  // webview's undo would change its page under it.
  const tag = el.tagName.toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA') doc.execCommand(redo ? 'redo' : 'undo');
}
