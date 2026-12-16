// An edit that is an undo step of its own (0537, prosemirror-kit's `UNDO_STEP`): the session's undo (Yjs's, through
// y-prosemirror) takes edits made within half a second of one another back together, as typing is; an edit that lands
// when something it waited for answers (an image once uploaded, a cover once found) could land beside another, and one
// ⌘Z took both. Such an edit closes the step before it, and the step it makes.
import { UNDO_STEP } from '@kuraa-writer/prosemirror-kit';
import { Plugin, PluginKey, type EditorState } from 'prosemirror-state';
import { yUndoPluginKey } from 'y-prosemirror';
import type { UndoManager } from 'yjs';

const key = new PluginKey<boolean>('undo-steps');

const undoManager = (state: EditorState): UndoManager | null => (yUndoPluginKey.getState(state) as { undoManager?: UndoManager } | undefined)?.undoManager ?? null;

/**
 * After the session's sync and undo plugins: before an edit marked so reaches the document's Yjs (as the state is made,
 * before the views are told), the step before it is closed; once it has (this plugin's view told after the sync's), its
 * own is.
 */
export function undoSteps(): Plugin<boolean> {
  return new Plugin<boolean>({
    key,
    state: {
      init: () => false,
      apply(tr, was, old) {
        const alone = tr.getMeta(UNDO_STEP) === true;
        if (alone && tr.docChanged) undoManager(old)?.stopCapturing();
        // A transaction a plugin appends to it keeps it marked until the views are told.
        return alone || (was && tr.getMeta('appendedTransaction') !== undefined);
      },
    },
    view: () => ({
      update(view) {
        if (key.getState(view.state)) undoManager(view.state)?.stopCapturing();
      },
    }),
  });
}
