// What every view of a document builds the same way, live or past: the context
// a format's editor module is handed (decision 0012), the node views (the
// client's, from the type's hints, with the module's over them), and the keys
// for the session's undo and redo. A live one asks its questions through the
// window its context gives (0423 step 2: `ctx.window.ask`, `confirm`).
import type { DocumentType } from '@kuraa-writer/kernel';
import type { EditorContext, EditorUi, FormatEditor } from '@kuraa-writer/editor-kit';
import { Plugin } from 'prosemirror-state';
import type { NodeViewConstructor } from 'prosemirror-view';
import { keymap } from 'prosemirror-keymap';
import { askConfirm, askText } from './ask.js';
import { buildNodeViews, type NodeViewContext } from './nodeviews.js';
import { smartPunctuationOn } from './smartPunctuation.js';

type History = EditorContext['history'];

const ui = { askText, askConfirm };
const nothing = () => false;

/** The context for a live document (its room's undo and remote check), or a read-only one for a past version. */
export function editorContext(
  type: DocumentType,
  live?: { history: History; isRemote: EditorContext['isRemote']; language?: () => string | null; path?: string; files?: EditorContext['files']; references?: EditorContext['references']; ask?: Pick<EditorUi, 'askText' | 'askConfirm'>; notify?: EditorUi['notify']; spelling?: EditorUi['spelling']; chooseImages?: EditorUi['chooseImages']; openFile?: EditorUi['openFile']; underTitle?: HTMLElement; overTitle?: HTMLElement },
): EditorContext {
  return live
    ? { schema: type.schema, readOnly: false, history: live.history, isRemote: live.isRemote, ui: { ...(live.ask ?? ui), notify: live.notify, ...(live.spelling ? { spelling: live.spelling } : {}), ...(live.chooseImages ? { chooseImages: live.chooseImages } : {}), ...(live.openFile ? { openFile: live.openFile } : {}) }, path: live.path, files: live.files, references: live.references, ...(live.language ? { language: live.language } : {}), ...(live.underTitle ? { underTitle: live.underTitle } : {}), ...(live.overTitle ? { overTitle: live.overTitle } : {}), typing: () => ({ smartPunctuation: smartPunctuationOn() }) }
    : { schema: type.schema, readOnly: true, history: { undo: nothing, redo: nothing }, isRemote: () => false, ui };
}

/**
 * The type's node views: the client's from its hints (their look), which blocks run as its `semantics.code` says (0428
 * §3), then the editor module's, which win.
 */
export function nodeViewsFor(type: DocumentType, ctx: EditorContext, formatEditor?: FormatEditor, nodeCtx?: NodeViewContext): Record<string, NodeViewConstructor> {
  const code = type.semantics?.code;
  return { ...buildNodeViews(type.editor?.nodeViews ?? {}, { ...nodeCtx, ...(code ? { code } : {}) }), ...(formatEditor?.nodeViews?.(ctx) ?? {}) };
}

/**
 * Undo and redo, as the session does them (not ProseMirror's own history): by their keys, and as the system asks for
 * them (`beforeinput`'s historyUndo and historyRedo: Edit › Undo in the menu bar, 0398; a phone's shake or three-finger
 * swipe), never left to the webview's own undo, which knows nothing of the session's and would change the page under it.
 */
export const historyKeys = (history: History): Plugin => {
  const keys = keymap({ 'Mod-z': history.undo, 'Mod-Shift-z': history.redo, 'Mod-y': history.redo });
  return new Plugin({
    props: {
      handleKeyDown: keys.props.handleKeyDown,
      handleDOMEvents: {
        beforeinput: (view, e) => {
          const command = e.inputType === 'historyUndo' ? history.undo : e.inputType === 'historyRedo' ? history.redo : null;
          if (!command) return false;
          e.preventDefault();
          command(view.state, view.dispatch, view);
          return true;
        },
      },
    },
  });
};
