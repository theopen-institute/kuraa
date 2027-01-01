// A document included in another (1157) shown as a box naming it. A click on its name opens it; anywhere else in the box,
// or the cursor moved into it, shows the line as it is written, to be changed.
import { workspacePath } from '@kuraa-writer/format-kit';
import type { EditorContext } from '@kuraa-writer/prosemirror-kit';
import { Plugin, type EditorState } from 'prosemirror-state';
import { Decoration, DecorationSet } from 'prosemirror-view';
import { includeIn } from '../includes.js';

/** The boxes: the one the cursor is in, in an editor, shows what is written. */
function boxes(state: EditorState, readOnly: boolean): DecorationSet {
  const decos: Decoration[] = [];
  const { from, to } = state.selection;
  state.doc.descendants((node, pos) => {
    const inc = includeIn(node);
    if (!inc) return node.isBlock && !node.isTextblock;
    const end = pos + node.nodeSize;
    const open = !readOnly && from > pos && to < end;
    decos.push(Decoration.node(pos, end, { class: `format-pandoc-include${open ? ' format-pandoc-include-open' : ''}`, 'data-testid': `include:${inc.file}`, spellcheck: 'false', 'data-label': 'Includes' }));
    if (!open) {
      const at = pos + 1;
      decos.push(Decoration.inline(at, at + inc.from, { class: 'format-pandoc-include-mark' }));
      decos.push(Decoration.inline(at + inc.from, at + inc.to, { nodeName: 'a', class: 'format-pandoc-include-file', href: inc.file, title: `Open ${inc.file}` }));
      decos.push(Decoration.inline(at + inc.to, end - 1, { class: 'format-pandoc-include-mark' }));
    }
    return false;
  });
  return DecorationSet.create(state.doc, decos);
}

/** Included documents as boxes; `ctx` opens them, in an editor (a past version's links are the page's to follow). */
export function includePlugin(ctx: Pick<EditorContext, 'readOnly' | 'path' | 'ui'>): Plugin {
  return new Plugin({
    props: {
      decorations: (state) => boxes(state, !!ctx.readOnly),
      handleDOMEvents: {
        // Before the cursor is put in the box, which would open it under the pointer.
        mousedown: (view, e) => {
          const href = (e.target as Element | null)?.closest?.('a.format-pandoc-include-file')?.getAttribute('href');
          const path = href && ctx.path ? workspacePath(ctx.path, href) : null;
          if (!view.editable || !path || !ctx.ui.openFile || e.button !== 0) return false;
          e.preventDefault();
          ctx.ui.openFile(path);
          return true;
        },
      },
    },
  });
}
