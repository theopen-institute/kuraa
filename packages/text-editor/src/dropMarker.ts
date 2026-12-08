// Where a drag over the text would land (0518): prosemirror-dropcursor's marker, a line between two blocks (a table
// and an image, two code blocks, a block dragged) or a caret in a line of text, in the theme's accent (styles.css:
// .editor-drop-cursor), as the caret blankDrops.ts draws for files dragged over the empty space beside or below the
// text. The two never show at once: this one is the text's, shown while the pointer is over it, gone as the drag
// leaves it; blankDrops' only while the pointer is beside or below it.
//
// A plugin that shows a place of its own for a drop (Pandoc's columns: a line beside a block, where a drop makes
// columns) takes the drag over that place (its `handleDOMEvents.dragover` returns true), and the marker is not shown
// there, so a drop never has two places shown. Told by a plugin of its own after every other: one a drag over the
// text reaches only where no plugin before it took it.
import { dropCursor } from 'prosemirror-dropcursor';
import { Plugin, type PluginView } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';

/** What of prosemirror-dropcursor's view this reaches: its drag-over handler, which its listener calls by name, and its marker. */
interface DropCursorView extends PluginView {
  dragover(e: DragEvent): void;
  setCursor(pos: number | null): void;
}

/** The marker where a drag over the text would land; last among the editor's plugins, after any that shows a place of its own. */
export function dropMarker(): Plugin {
  const inner = dropCursor({ color: false, width: 2, class: 'editor-drop-cursor' });
  /** The last drag-over event no plugin before this one took. */
  let free: Event | null = null;
  return new Plugin({
    props: {
      handleDOMEvents: {
        dragover(_view, e) {
          free = e;
          return false;
        },
      },
    },
    view(view: EditorView) {
      const v = inner.spec.view!(view) as DropCursorView;
      const own = v.dragover.bind(v);
      v.dragover = (e) => {
        if (e === free) own(e);
        else v.setCursor(null);
      };
      return v;
    },
  });
}
