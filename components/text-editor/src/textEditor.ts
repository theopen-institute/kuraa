// An editor of text that is not a workspace file (decision 0177: a note in a
// reference library, edited in place): the type's own editor module, its node
// views and keys, as a document's editor has them, with ProseMirror's own undo
// in place of a room's. One person's, never co-edited live: the text is the
// component's, which loads it and keeps it (the Library writes it to Zotero).
import { baseKeymap } from 'prosemirror-commands';
import { gapCursor } from 'prosemirror-gapcursor';
import { dropMarker } from './dropMarker.js';
import { history, redo, undo } from 'prosemirror-history';
import { keymap } from 'prosemirror-keymap';
import { EditorState } from 'prosemirror-state';
import { EditorView } from 'prosemirror-view';
import type { DocumentType } from '@kuraa-writer/format-kit';
import type { EditorUi } from '@kuraa-writer/format-kit';
import type { EditorContext, FormatEditor } from '@kuraa-writer/prosemirror-kit';
import type { BlocksService } from '@kuraa-writer/page-kit';
import type { TextEditorHandle, TextEditorOptions } from '@kuraa-writer/editor/contract';
import { CITING_SERVICE, editorContext, historyKeys, nodeViewsFor, type Questions } from './editing.js';
import { headerPlugins } from './docHeader.js';
import { placeholderPlugin } from './placeholder.js';
import { atomKeys } from './atoms.js';
import { escapeUntaken } from './escape.js';
import { languageAttributes, languageOfText } from './docLanguage.js';
import { S } from './strings.js';

export function mountTextEditor(
  element: HTMLElement,
  type: DocumentType,
  formatEditor: FormatEditor | undefined,
  o: TextEditorOptions,
  ui: { questions: Questions; notify?: EditorUi['notify']; spelling?: EditorUi['spelling']; blocks?: BlocksService | null; typing?: () => { smartPunctuation: boolean }; contributions?: EditorContext['contributions'] },
): TextEditorHandle {
  let readOnly = !!o.readOnly;
  const steps = { undo, redo };
  const ctx = editorContext(type, ui.questions, { history: steps, isRemote: () => false, language: () => language, services: o.references ? { [CITING_SERVICE]: o.references } : {}, notify: ui.notify, spelling: ui.spelling, ...(ui.typing ? { typing: ui.typing } : {}) }, ui.contributions);
  // The header's block (0428 §2), which the placeholder does not count.
  const headerBlock = type.header?.block;
  const stateOf = (text: string) => EditorState.create({
    schema: type.schema,
    doc: type.parse(text).doc,
    plugins: [...(formatEditor?.plugins?.(ctx) ?? []), ...headerPlugins(type, ctx), history(), atomKeys(), historyKeys(steps), gapCursor(), dropMarker(), keymap(baseKeymap), placeholderPlugin(S.placeholder, headerBlock ? (node) => headerBlock.is(node) : undefined), escapeUntaken()],
  });
  // Its language (0274): told once from the text it opens with, unknown until then.
  let language: string | null = null;
  const view = new EditorView(element, {
    state: stateOf(o.text),
    editable: () => !readOnly,
    nodeViews: nodeViewsFor(type, ctx, formatEditor, { blocks: ui.blocks ?? null }),
    attributes: () => ({ class: 'editor-prose', spellcheck: 'true', 'data-testid': 'text-editor', ...languageAttributes(language) }),
    dispatchTransaction(this: EditorView, tr) {
      if (this.isDestroyed) return;
      this.updateState(this.state.apply(tr));
      if (tr.docChanged) o.onChange(type.serialize(this.state.doc));
    },
  });
  void languageOfText(type, o.text).then((tag) => {
    if (view.isDestroyed) return;
    language = tag;
    view.setProps({});
  });
  return {
    text: () => type.serialize(view.state.doc),
    setText(text) {
      if (!view.isDestroyed) view.updateState(stateOf(text));
    },
    setReadOnly(on) {
      readOnly = on;
      if (!view.isDestroyed) view.setProps({});
    },
    focus: () => view.focus(),
    destroy: () => view.destroy(),
  };
}
