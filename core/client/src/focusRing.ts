// The focus ring after a click (0462). The page draws a ring around what has focus (`:focus-visible`, style.css) so
// that someone at the keyboard sees where they are; the browser decides when that is, and WebKit decides it its own
// way. Focus moved by the page (a dialog opening puts it on its first control) shows the ring whenever the element it
// left showed one, and the text being edited always does: a dialog opened by a click from a document showed a ring
// on its first button. And a clicked button takes no focus in WebKit, so that ring stayed where it was while the
// person clicked about the dialog, with no way to be rid of it but Tab.
//
// So the page says which came last, the pointer or the keys (`data-last-input` on <html>), and style.css draws no ring
// on a button, a tab or a link after the pointer. A field being typed in keeps its ring either way. Keys pressed with
// ⌘, Ctrl or Alt are a shortcut, not a move about the page, and change nothing; nor does a modifier pressed alone.

const MODIFIERS = new Set(['Meta', 'Control', 'Alt', 'Shift', 'CapsLock', 'Fn', 'OS']);

/** Keep `data-last-input` on the document's root, `pointer` or `keys`, until the returned function is called. */
export function trackLastInput(doc: Document = document): () => void {
  const root = doc.documentElement;
  const win = doc.defaultView ?? window;
  const pointer = () => {
    if (root.dataset.lastInput !== 'pointer') root.dataset.lastInput = 'pointer';
  };
  const keys = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey || MODIFIERS.has(e.key)) return;
    if (root.dataset.lastInput !== 'keys') root.dataset.lastInput = 'keys';
  };
  // On the window, in the capture phase: before anything that moves focus as it hears them (a menu's item chosen).
  win.addEventListener('pointerdown', pointer, true);
  win.addEventListener('keydown', keys, true);
  return () => {
    win.removeEventListener('pointerdown', pointer, true);
    win.removeEventListener('keydown', keys, true);
    delete root.dataset.lastInput;
  };
}
