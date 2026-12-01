// A document dragged from the sidebar and dropped on the text with ⌥ held (0182): a link to it there, `[doc:…](doc:…)`.
// Without ⌥ a file dropped on a pane opens there (0178), as before: the editor takes the drop only with it held, and
// the pane then leaves it (only the innermost target acts).
import { dropTargetForElements } from '@atlaskit/pragmatic-drag-and-drop/adapter/element-adapter';
import { FILE_DRAG, type FeatureEditorContext } from '@kuraa/feature-kit/client';
import { relativeTarget } from '@kuraa/kernel';
import { Plugin } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { idFor, keep, kept, titleOf, type PickerDeps } from './picker.js';

/** The document a drag carries, where it is one of the workspace's documents and not this one; else null. */
function documentDragged(data: Record<string | symbol, unknown>, ctx: FeatureEditorContext): string | null {
  if (data.kind !== FILE_DRAG || typeof data.path !== 'string' || data.path === ctx.path) return null;
  const file = ctx.files?.().find((f) => f.path === data.path);
  return file && file.title !== undefined && !file.cannotOpen ? file.path : null;
}

export function dropPlugin(ctx: FeatureEditorContext, deps: PickerDeps): Plugin {
  return new Plugin({
    view(view: EditorView) {
      if (ctx.readOnly) return {};
      const stop = dropTargetForElements({
        element: view.dom,
        canDrop: ({ source, input }) => input.altKey && documentDragged(source.data, ctx) !== null,
        getDropEffect: () => 'link',
        onDrop: ({ source, location }) => {
          const path = documentDragged(source.data, ctx);
          const file = path ? ctx.files?.().find((f) => f.path === path) : undefined;
          const at = view.posAtCoords({ left: location.current.input.clientX, top: location.current.input.clientY });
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
