// A document's live editor drawn in a component's element (0148: `mountEditor`, App.vue's): the app's own editor,
// embedded, with what the open document's has: its type, its room (the core's, which says who may change it, asking the
// host itself for a room held by no pane), and a context as a page part's would be (0423 step 2), made for it here,
// through which it reaches its format's editor, the features in use and the rest. It is no tab, so the frame a document
// surface is given (0423 §3: `DocumentTabFrame`) is made for it here: no place kept, never the pane worked in, no Source
// view, no formatting bar over it, the foot of the pane it is drawn in (0342). Rendered in the app's context, so it is
// part of the page as the open one is.
import { h, render, type AppContext } from 'vue';
import { Selection } from 'prosemirror-state';
import type { EditorView as PMView } from 'prosemirror-view';
import type { DocumentTabFrame, EmbeddedEditor as EmbeddedEditorHandle, EmbedOptions, OpenDocument, PageContext, RoomsService } from '@kuraa-writer/feature-kit/client';
import type { TypeRegistry } from '@kuraa-writer/kernel';
import { S } from './strings.js';
import Editor from './Editor.vue';

export interface EmbedContext {
  /** The page's, so the editor is part of it as the rest of the app is. */
  appContext: AppContext;
  /** A file's type, as the file list says it. */
  fileType: (p: string) => string | null | undefined;
  registry: () => TypeRegistry;
  /** Documents' rooms (`kuraa.rooms`), the core's, for an editor held by no pane (rooms.ts). */
  rooms: () => RoomsService;
  /**
   * The editor's context (featureHost's `editorContext`), its rooms as given: a link in it is followed from its own
   * document, its notes about the document unsaid.
   */
  context: (rooms: RoomsService) => PageContext;
}

/** `mountEditor` for components, made in the app's setup (its context is the app's). */
export function useEmbedEditor(ctx: EmbedContext) {
  function mountEmbedded(element: HTMLElement, p: string, o?: EmbedOptions): EmbeddedEditorHandle {
    const id = ctx.fileType(p);
    const t = id ? ctx.registry().get(id) : undefined;
    if (!t) throw new Error(S.editor.cannotEmbed(p));
    // Its rooms, the core's, followed to say its file went elsewhere (renamed, moved, deleted): the component's to act on.
    // Its context follows the app as the open document's editor's does (a format's editor turned off, a feature turned
    // on, what the host runs), not as it was.
    const core = ctx.rooms();
    const rooms: RoomsService = {
      open: (path, options) => {
        const room = core.open(path, options);
        room.onGone((to) => o?.onGone?.(to));
        return room;
      },
    };
    let opened: OpenDocument | null = null;
    const frame: DocumentTabFrame = {
      path: p,
      type: t,
      tab: null,
      draft: () => false,
      place: () => null,
      keep: () => undefined,
      active: () => false,
      source: () => false,
      formatBar: () => false,
      onChange: () => () => undefined,
      known: Promise.resolve(),
      opened: (doc) => void (opened = doc),
      said: () => undefined,
      top: () => null,
      // Its formatting bar on a touch screen at the foot of the pane it is in (0342): the window's, above the keyboard.
      foot: () => element.closest<HTMLElement>('.pane-body'),
    };
    const vnode = h(Editor, { ctx: ctx.context(rooms), frame, embedded: true, class: { 'editor-compact': !!o?.compact } });
    vnode.appContext = ctx.appContext;
    render(vnode, element);
    let gone = false;
    const view = (): PMView | null => (gone ? null : (opened?.view() ?? null));
    return {
      view,
      focus(at = 'start') {
        const go = (tries: number) => {
          if (gone) return;
          const v = view();
          if (!v) {
            if (tries < 400) setTimeout(() => go(tries + 1), 25);
            return;
          }
          // Its start is its title, where the page shows one (0055).
          const title = at === 'start' ? v.dom.querySelector<HTMLElement>('.doc-title[contenteditable="true"]') : null;
          if (title) {
            title.focus();
            const r = document.createRange();
            r.setStart(title, 0);
            r.collapse(true);
            window.getSelection()?.removeAllRanges();
            window.getSelection()?.addRange(r);
            title.scrollIntoView({ block: 'nearest' });
            return;
          }
          v.dispatch(v.state.tr.setSelection(at === 'start' ? Selection.atStart(v.state.doc) : Selection.atEnd(v.state.doc)).scrollIntoView());
          v.focus();
        };
        go(0);
      },
      destroy() {
        if (gone) return;
        gone = true;
        render(null, element);
      },
    };
  }
  return { mountEmbedded };
}
