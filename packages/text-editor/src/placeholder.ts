// What an empty document says: "Start writing…", no more (0076; the cues and
// keys are in Markdown and shortcuts, ⌘/). Shown in the first empty paragraph,
// or below the header when there is nothing else, and gone at the first
// character typed.
// Only this view draws it; nothing is added to the document until someone types.
// Screen readers and apps that read the screen get it as the editor's
// placeholder (aria-placeholder), not as text: the drawn words are hidden from
// them (style.css), so they don't take it for something written (0118).
import type { Node as PMNode } from 'prosemirror-model';
import { Plugin, TextSelection } from 'prosemirror-state';
import { Decoration, DecorationSet, type EditorView } from 'prosemirror-view';
import { defaultBlock } from './blocks.js';

/**
 * Where the placeholder goes in `doc`: the position of its one empty text block,
 * or -1 for after the header (a document with nothing else), or null if the
 * document is not empty. `header` tells the block holding the header (its type's
 * `header.block`, 0428 §2), which does not count.
 */
export function emptyAt(doc: PMNode, header?: (node: PMNode) => boolean): number | null {
  let at: number | null = -1;
  let blocks = 0;
  doc.forEach((node, offset) => {
    if (at === null || header?.(node)) return;
    blocks++;
    if (blocks > 1 || !node.isTextblock || node.content.size > 0 || node.type.spec.code) at = null;
    else at = offset;
  });
  return at;
}

/**
 * A document with nothing but its header: the paragraph to type in made below it, the cursor in it, as a click on the
 * placeholder's line makes it. Not a step of its own to undo (`history`: false), where it is made for the person, not
 * by them (the cursor put in a document opened, 0547). Whether it was made.
 */
export function paragraphBelowHeader(view: EditorView, o: { history?: boolean } = {}): boolean {
  const block = defaultBlock(view.state.schema);
  if (!block) return false;
  const end = view.state.doc.content.size;
  const tr = view.state.tr.insert(end, block.create());
  if (o.history === false) tr.setMeta('addToHistory', false);
  view.focus();
  view.dispatch(tr.setSelection(TextSelection.create(tr.doc, end + 1)).scrollIntoView());
  return true;
}

export function placeholderPlugin(text: string, header?: (node: PMNode) => boolean): Plugin {
  return new Plugin({
    props: {
      attributes(state): Record<string, string> {
        return emptyAt(state.doc, header) === null ? {} : { 'aria-placeholder': text };
      },
      decorations(state) {
        const at = emptyAt(state.doc, header);
        if (at === null) return null;
        if (at >= 0) {
          const node = state.doc.nodeAt(at)!;
          return DecorationSet.create(state.doc, [Decoration.node(at, at + node.nodeSize, { class: 'editor-placeholder', 'data-placeholder': text })]);
        }
        // Only the header: a line below it to click, which makes the paragraph to type in.
        const widget = Decoration.widget(state.doc.content.size, (view) => {
          const el = document.createElement('p');
          el.className = 'editor-placeholder editor-placeholder-widget';
          el.dataset.placeholder = text;
          el.contentEditable = 'false';
          el.setAttribute('aria-hidden', 'true');
          el.addEventListener('mousedown', (e) => {
            e.preventDefault();
            // Nothing to type in a document that may not be changed (0066).
            if (view.editable) paragraphBelowHeader(view);
          });
          return el;
        }, { side: 1, key: 'empty-placeholder', ignoreSelection: true });
        return DecorationSet.create(state.doc, [widget]);
      },
    },
  });
}
