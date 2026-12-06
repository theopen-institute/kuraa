// A document dragged from the sidebar and dropped on the text with ⌥ held (0182): a link to it there, `[doc:…](doc:…)`.
// Without ⌥ a file dropped on a pane opens there (0178), as before: the editor takes the drop only with it held, and
// the pane then leaves it (only the innermost target acts). Taken through the context's file drags (0424), the page's.
import type { FileDrag } from '@kuraa-writer/feature-kit/client';
import { relativeTarget } from '@kuraa-writer/feature-kit/workspace';
import { Plugin } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { idFor, keep, kept, titleOf, type LinkEditor, type PickerDeps } from './picker.js';

/** The document a drag carries, where it is one of the workspace's documents and not this one; else null. */
function documentDragged(drag: FileDrag, ctx: LinkEditor): string | null {
  if (drag.path === ctx.path) return null;
  const file = ctx.files().find((f) => f.path === drag.path);
  return file && file.title !== undefined && !file.cannotOpen ? file.path : null;
}

export function dropPlugin(ctx: LinkEditor, deps: PickerDeps): Plugin {
  return new Plugin({
    view(view: EditorView) {
      if (ctx.readOnly) return {};
      const stop = ctx.dropTarget(view.dom, {
        accepts: (drag) => drag.altKey && documentDragged(drag, ctx) !== null,
        effect: 'link',
        drop: (drag) => {
          const path = documentDragged(drag, ctx);
          const file = path ? ctx.files().find((f) => f.path === path) : undefined;
          const at = view.posAtCoords({ left: drag.x, top: drag.y });
          if (!file || !at || view.isDestroyed) return;
          const tokens = keep(view, [at.pos]);
          void (async () => {
            const id = await idFor(ctx, deps, file);
            const [place] = kept(view, tokens);
            if (!place || view.isDestroyed) return;
            const state = view.state;
            const { doc_link: docLink } = state.schema.nodes;
            const { link } = state.schema.marks;
            const node = id && docLink ? docLink.create({ id }) : state.schema.text(titleOf(file), link ? [link.create({ href: relativeTarget(ctx.path, file.path) })] : []);
            view.dispatch(state.tr.insert(place.from, node).scrollIntoView());
            view.focus();
          })();
        },
      });
      return { destroy: stop };
    },
  });
}
