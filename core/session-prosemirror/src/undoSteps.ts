// An edit that is an undo step of its own (0537, prosemirror-kit's `UNDO_STEP`): the session's undo (Yjs's, through
// y-prosemirror) takes edits made within half a second of one another back together, as typing is; an edit that lands
// when something it waited for answers (an image once uploaded, a cover once found) could land beside another, and one
// ⌘Z took both. Such an edit closes the step before it, and the step it makes. One made with something outside the text
// (1109, `UNDO_WITH`) is such a step too, and keeps what is undone with it.
import { UNDO_STEP, UNDO_WITH, type UndoneWith } from '@kuraa-writer/prosemirror-kit';
import { Plugin, PluginKey, type EditorState } from 'prosemirror-state';
import { yUndoPluginKey } from 'y-prosemirror';
import type { UndoManager } from 'yjs';

/** The edit just made: whether it is a step of its own, and what is undone with it. */
interface Step { alone: boolean; with: UndoneWith | null }
const NONE: Step = { alone: false, with: null };

const key = new PluginKey<Step>('undo-steps');

const undoManager = (state: EditorState): UndoManager | null => (yUndoPluginKey.getState(state) as { undoManager?: UndoManager } | undefined)?.undoManager ?? null;

/** A step undone or done again: what goes with it too, and kept on its opposite, which Yjs has made by then. */
function undoneWith(manager: UndoManager): void {
  manager.on('stack-item-popped', ({ stackItem, type }: { stackItem: { meta: Map<unknown, unknown> }; type: 'undo' | 'redo' }) => {
    const beside = stackItem.meta.get(UNDO_WITH) as UndoneWith | undefined;
    if (!beside) return;
    (type === 'undo' ? manager.redoStack : manager.undoStack).at(-1)?.meta.set(UNDO_WITH, beside);
    beside[type]();
  });
}

/**
 * After the session's sync and undo plugins: before an edit marked so reaches the document's Yjs (as the state is made,
 * before the views are told), the step before it is closed; once it has (this plugin's view told after the sync's), its
 * own is.
 */
export function undoSteps(): Plugin<Step> {
  return new Plugin<Step>({
    key,
    state: {
      init: () => NONE,
      apply(tr, was, old) {
        const beside = (tr.getMeta(UNDO_WITH) as UndoneWith | undefined) ?? null;
        if (beside || tr.getMeta(UNDO_STEP) === true) {
          if (tr.docChanged) undoManager(old)?.stopCapturing();
          return { alone: true, with: beside };
        }
        // A transaction a plugin appends to it keeps it marked until the views are told.
        return was.alone && tr.getMeta('appendedTransaction') !== undefined ? was : NONE;
      },
    },
    view: (made) => {
      const manager = undoManager(made.state);
      if (manager) undoneWith(manager);
      return {
        update(view, before) {
          const step = key.getState(view.state);
          if (!step?.alone || step === key.getState(before)) return;
          const manager = undoManager(view.state);
          manager?.stopCapturing();
          if (step.with) manager?.undoStack.at(-1)?.meta.set(UNDO_WITH, step.with);
        },
      };
    },
  });
}
