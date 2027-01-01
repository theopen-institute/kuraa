// A document dragged from the sidebar and dropped on the text with ⌥ held (0182): a link to it there, `[doc:…](doc:…)`;
// several dragged at once (1118), a link to each, in their order, a space between two.
// Without ⌥ a file dropped on a pane opens there (0178), as before: the editor takes the drop only with it held, and
// the pane then leaves it (only the innermost target acts). Taken through the context's file drags (0424), the page's.
import type { FileDrag } from '@kuraa-writer/page-kit';
import { relativeTarget } from '@kuraa-writer/feature-kit/workspace';
import { Plugin } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { idFor, keep, kept, titleOf, type LinkEditor, type PickerDeps } from './picker.js';

/** A picture: dropped on a text it is shown there, as the editor puts it in (0209), not linked to. */
const PICTURE = /\.(png|jpe?g|gif|webp|svg|avif)$/i;

/** The workspace's files a drag carries that a link may go to, this one aside. */
const documentsDragged = (drag: FileDrag, ctx: LinkEditor) =>
  (drag.together ?? [drag.path]).flatMap((path) => ctx.files().find((f) => f.path === path && path !== ctx.path && !f.cannotOpen && !PICTURE.test(path)) ?? []);

export function dropPlugin(ctx: LinkEditor, deps: PickerDeps): Plugin {
  return new Plugin({
    view(view: EditorView) {
      if (ctx.readOnly) return {};
      const stop = ctx.dropTarget(view.dom, {
        accepts: (drag) => drag.altKey && documentsDragged(drag, ctx).length > 0,
        effect: 'link',
        drop: (drag) => {
          const files = documentsDragged(drag, ctx);
          const at = view.posAtCoords({ left: drag.x, top: drag.y });
          if (!files.length || !at || view.isDestroyed) return;
          const tokens = keep(view, [at.pos]);
          void (async () => {
            const ids: (string | null)[] = [];
            for (const file of files) ids.push(await idFor(ctx, deps, file));
            const [place] = kept(view, tokens);
            if (!place || view.isDestroyed) return;
            const state = view.state;
            const nodes = files.flatMap((file, n) => {
              const id = ids[n];
              const node = (id ? ctx.docLink(id, '') : null) ?? ctx.pathLink(relativeTarget(ctx.path, file.path), titleOf(file)) ?? state.schema.text(titleOf(file));
              return n ? [state.schema.text(' '), node] : [node];
            });
            view.dispatch(state.tr.insert(place.from, nodes).scrollIntoView());
            view.focus();
          })();
        },
      });
      return { destroy: stop };
    },
  });
}
