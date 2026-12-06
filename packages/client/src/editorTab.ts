// The editor's document tab (0423 §2, §3, step 3): Kuraa's own surface for documents, a contribution to `shell.tabs`
// (`shows: 'document'`) as a component's would be, though the client's code until step 4 moves it: drawn into a pane's
// element, given the tab's frame, it gives the shell back the document once it is open. Its page part's context is made
// by the client (featureHost's `editorContext`), its rooms held by the pane whose tab it is drawn in.
import { h, render, type AppContext } from 'vue';
import type { DocumentTab, DocumentTabFrame, PageContext } from '@kuraa-writer/feature-kit/client';
import Editor from './Editor.vue';
import { EDITOR_PART, EDITOR_STATUS } from './editorPart.js';

export function editorTab(o: {
  /** The page's, so the editor is part of it as the rest of the app is. */
  appContext: AppContext;
  /** The editor's context for a frame: its rooms held by the pane the frame is drawn in. */
  context: (frame: DocumentTabFrame) => PageContext;
}): DocumentTab {
  return {
    shows: 'document',
    id: EDITOR_PART.id,
    label: EDITOR_STATUS.label,
    mount(element, frame) {
      const vnode = h(Editor, { ctx: o.context(frame), frame });
      vnode.appContext = o.appContext;
      render(vnode, element);
      return () => render(null, element);
    },
  };
}
