// A document's live editor drawn in a component's element (0148: `mountEditor`, App.vue's): the app's own editor,
// embedded (EmbeddedEditor), with what the open document's has: its type and its format's editor, its room (the core's),
// the features in use as they are now. Rendered in the app's context, so it is part of the page as the open one is.
import { defineComponent, getCurrentInstance, h, render } from 'vue';
import { Selection } from 'prosemirror-state';
import type { EditorView as PMView } from 'prosemirror-view';
import type { EmbeddedEditor as EmbeddedEditorHandle, EmbedOptions, FeatureMenuEntry, FeatureMenuItem, Room, RoomsService, ShellProviders } from '@kuraa-writer/feature-kit/client';
import type { TypeRegistry } from '@kuraa-writer/kernel';
import type { FormatEditor, Spelling } from '@kuraa-writer/editor-kit';
import type { HostApi } from './api.js';
import type { BoundCommand } from './commands.js';
import type { ActiveFeature } from './features.js';
import type { ChunkRunner } from './runs.js';
import type { Settings } from './settings.js';
import { S } from './strings.js';
import EmbeddedEditor from './EmbeddedEditor.vue';

export interface EmbedContext {
  api: () => HostApi;
  settings: () => Settings;
  /** A file's type, as the file list says it. */
  fileType: (p: string) => string | null | undefined;
  registry: () => TypeRegistry;
  /** Documents' rooms (`kuraa.rooms`), the core's, for an editor held by no pane (rooms.ts). */
  rooms: () => RoomsService;
  /** A room's runner (the core's, until `kuraa.code` 1.1). */
  runnerOf: (room: Room) => ChunkRunner | null;
  /** A format's editor module, unless this person turned it off. */
  formatEditor: (typeId: string) => FormatEditor | undefined;
  features: () => ActiveFeature[];
  /** Citing, as the workspace's slot gives it (0417 §7). */
  citing: () => ShellProviders['citing'] | null;
  featureCommands: () => BoundCommand[];
  featureItems: (feature: string, entries: FeatureMenuEntry[]) => FeatureMenuItem[];
  spelling: () => Spelling | undefined;
  /** As the open document (readOnly): typed in at once where the workspace is known not to be shared, which has no rules. */
  writableUntilKnown: () => boolean;
  /** A link ⌘-clicked in it: the app's to follow, a relative one from the document it is in (`from`). */
  openLink: (href: string, from: string) => void;
}

/** `mountEditor` for components, made in the app's setup (its context is the app's). */
export function useEmbedEditor(ctx: EmbedContext) {
  const appContext = getCurrentInstance()!.appContext;
  function mountEmbedded(element: HTMLElement, p: string, o?: EmbedOptions): EmbeddedEditorHandle {
    const id = ctx.fileType(p);
    const t = id ? ctx.registry().get(id) : undefined;
    if (!t) throw new Error(S.editor.cannotEmbed(p));
    // Its host, file and type as it was made; the rest read each time it is drawn, so that it follows the app as the
    // open document's editor does (settings changed, a feature turned on, what the host runs), not as they were.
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
    let inner: { view?: () => PMView | null } | null = null;
    const Live = defineComponent({
      name: 'LiveEmbeddedEditor',
      setup: () => () => h(EmbeddedEditor, {
        ref: (el: unknown) => {
          inner = el as typeof inner;
        },
        api,
        settings: ctx.settings(),
        rooms,
        runnerOf: ctx.runnerOf,
        path: p,
        type: t,
        formatEditor: ctx.formatEditor(t.id),
        features: ctx.features(),
        citing: ctx.citing(),
        featureCommands: ctx.featureCommands(),
        featureItems: ctx.featureItems,
        spelling: ctx.spelling(),
        writableUntilKnown: ctx.writableUntilKnown(),
        compact: !!o?.compact,
        // A link written relative to this document, not to the one open in the pane.
        onOpenLink: (href: string) => ctx.openLink(href, p),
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
