// Escape left to the page where the text has no use for it. ProseMirror takes every Escape in an editor as its own
// (prevented, though nothing is done with it), so what listens around the editor for an Escape nothing took (a peek
// closing, 0490; a drawer; a dialog) never heard one with the caret in the text. Here the editor's key handlers are
// asked first, as ProseMirror would (a picker open, a menu, a block being edited take it, prevented as before); when
// none takes it, ProseMirror's own handling is skipped and the key goes on untaken.
import { Plugin } from 'prosemirror-state';

/** Last among an editor's plugins, so every other plugin's keydown and key handlers come before it. */
export function escapeUntaken(): Plugin {
  return new Plugin({
    props: {
      handleDOMEvents: {
        keydown(view, e) {
          if (e.key !== 'Escape' || e.isComposing || view.composing || !view.editable) return false;
          if (view.someProp('handleKeyDown', (f) => f(view, e))) {
            e.preventDefault();
            return true;
          }
          // Not prevented: no one here took it.
          return true;
        },
      },
    },
  });
}
