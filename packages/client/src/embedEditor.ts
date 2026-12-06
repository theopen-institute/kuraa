// A document's live editor drawn in a component's element (0148: `mountEditor`, App.vue's): the app's own editor,
// embedded (EmbeddedEditor), with what the open document's has: its type, its room (the core's), and a context as a page
// part's would be (0423 step 2), made for it here, through which it reaches its format's editor, the features in use and
// the rest. Rendered in the app's context, so it is part of the page as the open one is.
import { defineComponent, getCurrentInstance, h, render } from 'vue';
import { Selection } from 'prosemirror-state';
import type { EditorView as PMView } from 'prosemirror-view';
import type { EmbeddedEditor as EmbeddedEditorHandle, EmbedOptions, PageContext, RoomsService } from '@kuraa-writer/feature-kit/client';
import type { TypeRegistry } from '@kuraa-writer/kernel';
import type { HostApi } from './api.js';
import { S } from './strings.js';
import EmbeddedEditor from './EmbeddedEditor.vue';

export interface EmbedContext {
  api: () => HostApi;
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
  /** As the open document (readOnly): typed in at once where the workspace is known not to be shared, which has no rules. */
  writableUntilKnown: () => boolean;
}

/** `mountEditor` for components, made in the app's setup (its context is the app's). */
export function useEmbedEditor(ctx: EmbedContext) {
  const appContext = getCurrentInstance()!.appContext;
  function mountEmbedded(element: HTMLElement, p: string, o?: EmbedOptions): EmbeddedEditorHandle {
    const id = ctx.fileType(p);
    const t = id ? ctx.registry().get(id) : undefined;
    if (!t) throw new Error(S.editor.cannotEmbed(p));
    // Its host, file, type and context as it was made; its context follows the app as the open document's editor's does
    // (a format's editor turned off, a feature turned on, what the host runs), not as they were.
    const api = ctx.api();
    // Its rooms, the core's, followed to say its file went elsewhere (renamed, moved, deleted): the component's to act on.
    const core = ctx.rooms();
    const rooms: RoomsService = {
      open: (path, options) => {
        const room = core.open(path, options);
        room.onGone((to) => o?.onGone?.(to));
        return room;
      },
    };
    const context = ctx.context(rooms);
    let inner: { view?: () => PMView | null } | null = null;
    const Live = defineComponent({
      name: 'LiveEmbeddedEditor',
      setup: () => () => h(EmbeddedEditor, {
        ref: (el: unknown) => {
          inner = el as typeof inner;
        },
        api,
        ctx: context,
        path: p,
        type: t,
        writableUntilKnown: ctx.writableUntilKnown(),
        compact: !!o?.compact,
      }),
    });
    const vnode = h(Live);
    vnode.appContext = appContext;
    render(vnode, element);
    let gone = false;
    const view = (): PMView | null => (gone ? null : (inner?.view?.() ?? null));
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
