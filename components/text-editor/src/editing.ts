// What every view of a document builds the same way, live or past: the context
// a format's editor module is handed (decision 0012), the node views (the
// editor's, for the looks the module gives its nodes, with the module's own over
// them, and the header's title), and the keys for the session's undo and redo. Every
// one asks its questions through the window its part's context gives (0423 step 2,
// step 4: `ctx.window.ask`, `confirm`), a past version's too.
import type { DocumentType } from '@kuraa-writer/format-kit';
import type { EditorUi } from '@kuraa-writer/format-kit';
import type { EditorContext, FormatEditor } from '@kuraa-writer/prosemirror-kit';
import { Plugin } from 'prosemirror-state';
import type { NodeViewConstructor } from 'prosemirror-view';
import { keymap } from 'prosemirror-keymap';
import { buildNodeViews, type NodeViewContext } from './nodeviews.js';
import { headerViews, type TitleRows } from './docHeader.js';

/** The questions an editor module asks (a link's address, a table's size), as the window of the editor's part asks them. */
export type Questions = Pick<EditorUi, 'askText' | 'askConfirm'>;

/** The questions as a page part's window asks them (`ctx.window.ask`, `confirm`). */
export const questionsOf = (window: { ask(message: string, value?: string, ok?: string): Promise<string | null>; confirm(message: string, ok?: string, danger?: boolean): Promise<boolean> }): Questions => ({
  askText: (message, value, ok) => window.ask(message, value, ok),
  askConfirm: (message, ok, danger) => window.confirm(message, ok, danger),
});

type History = EditorContext['history'];

const nothing = () => false;

/**
 * The context for a live document (its room's undo and remote check), or a read-only one for a past version; either with
 * the contributions to its format's own points the page gathers (`contributions`, 0906: the callout kinds components add).
 */
export function editorContext(
  type: DocumentType,
  ui: Questions,
  live?: { history: History; isRemote: EditorContext['isRemote']; language?: () => string | null; path?: string; files?: EditorContext['files']; services?: { [name: string]: unknown }; notify?: EditorUi['notify']; spelling?: EditorUi['spelling']; textMenu?: EditorUi['textMenu']; chooseImages?: EditorUi['chooseImages']; openFile?: EditorUi['openFile']; typing?: EditorContext['typing']; codeKinds?: EditorContext['codeKinds']; presence?: EditorContext['presence'] },
  contributions?: EditorContext['contributions'],
): EditorContext {
  // What the editor hands an editor module by name (0428 §1: citing, the Library's `library.citing`): none for a past version.
  const services = live?.services ?? {};
  // By its point's token (0468) or by name, as before it.
  const service = ((asked: string | { readonly id: string }) => services[typeof asked === 'string' ? asked : asked.id] ?? null) as EditorContext['service'];
  const contributed = contributions ? { contributions } : {};
  return live
    ? { ...contributed, schema: type.schema, readOnly: false, history: live.history, isRemote: live.isRemote, ...(live.presence ? { presence: live.presence } : {}), ui: { ...ui, notify: live.notify, ...(live.spelling ? { spelling: live.spelling } : {}), ...(live.textMenu ? { textMenu: live.textMenu } : {}), ...(live.chooseImages ? { chooseImages: live.chooseImages } : {}), ...(live.openFile ? { openFile: live.openFile } : {}) }, path: live.path, files: live.files, service, ...(live.language ? { language: live.language } : {}), ...(live.typing ? { typing: live.typing } : {}), ...(live.codeKinds ? { codeKinds: live.codeKinds } : {}) }
    : { ...contributed, schema: type.schema, readOnly: true, history: { undo: nothing, redo: nothing }, isRemote: () => false, ui, service };
}

/**
 * The service by which the editor hands an editor module the citing the workspace has chosen (0177: the provider of the
 * shell's `citing` slot, the Library's): the Library's contract's `CITING_SERVICE`, named here as the editor knows no
 * component's contract.
 */
export const CITING_SERVICE = 'library.citing';

/**
 * The type's node views: the editor's for the looks its editor module gives (`views`), which blocks run as its
 * `semantics.code` says (0428 §3), then the editor module's own, which win; and the header's block drawn as its title
 * (docHeader.ts), with the rows around it where given.
 */
export function nodeViewsFor(type: DocumentType, ctx: EditorContext, formatEditor?: FormatEditor, nodeCtx?: NodeViewContext, rows?: TitleRows): Record<string, NodeViewConstructor> {
  const code = type.semantics?.code;
  // The TeX a document defines outside its math, for the math typeset (0495), as its editor module reads it.
  const tex = formatEditor?.texDefinitions?.bind(formatEditor);
  // The block that runs a language, where the format has one: for a plain block's cue (0510).
  const chunkFor = formatEditor?.chunkFor?.bind(formatEditor);
  return { ...buildNodeViews(formatEditor?.views ?? {}, { ...nodeCtx, ...(code ? { code } : {}), ...(tex ? { texDefinitions: tex } : {}), ...(chunkFor ? { chunkFor } : {}) }), ...(formatEditor?.nodeViews?.(ctx) ?? {}), ...headerViews(type, ctx, rows) };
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
