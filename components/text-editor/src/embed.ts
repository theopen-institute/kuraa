// The editor inside a component's view (`editor.embed` 1.4, its types in @kuraa-writer/editor/contract), a service of
// the editor's page part (0423 §5, step 4): `document`, a document's live editor drawn in the component's element (0148),
// and `text`, an editor of text that is no file (0177).
//
// `document` draws the same editor as a document's tab, embedded: its room the core's, held by no pane (no `tab` given
// `kuraa.rooms`), so its standing is not a pane's and who may change it the host's to say; its notes about the document
// unsaid; and the frame a document surface is given (`DocumentTabFrame`) made for it here: no place kept, never the pane
// worked in, no Source view, its formatting bar over the text where the view says (1156), the foot of the pane it is drawn in (0342).
import { createApp } from 'vue';
import { Selection } from 'prosemirror-state';
import type { EditorView as PMView } from 'prosemirror-view';
import { KURAA_BLOCKS, KURAA_FORMATS, KURAA_ROOMS, type DocumentTabFrame, type OpenDocument, type PageContext } from '@kuraa-writer/page-kit';
import type { EditorEmbed, EmbeddedEditor } from '@kuraa-writer/editor/contract';
import { questionsOf } from './editing.js';
import { mountTextEditor } from './textEditor.js';
import { smartPunctuationOn } from './smartPunctuation.js';
import { S } from './strings.js';
import Editor from './Editor.vue';

/** `editor.embed`, made with the editor's part's context. */
export function editorEmbed(ctx: PageContext): EditorEmbed {
  return {
    document(element, path, o): EmbeddedEditor {
      // Refused until the workspace lists the file (one just made may not be yet), as its room would not open: the
      // caller tries again.
      const type = ctx.service(KURAA_ROOMS).opens(path) ? ctx.files.typeOf(path) : undefined;
      if (!type) throw new Error(S.editor.cannotEmbed(path));
      let opened: OpenDocument | null = null;
      let said: (open: boolean) => void = () => undefined;
      const open = new Promise<boolean>((resolve) => (said = resolve));
      let bar: HTMLElement | null = null;
      const changed = new Set<() => void>();
      const frame: DocumentTabFrame = {
        path,
        type,
        tab: null,
        draft: () => false,
        place: () => null,
        keep: () => undefined,
        active: () => false,
        source: () => false,
        formatBar: () => false,
        onChange: (fn) => {
          changed.add(fn);
          return () => void changed.delete(fn);
        },
        known: Promise.resolve(),
        opened: (doc) => void (opened = doc),
        said: () => undefined,
        top: () => bar,
        // Its formatting bar on a touch screen at the foot of the pane it is in (0342): the window's, above the keyboard.
        foot: () => element.closest<HTMLElement>('.pane-body'),
      };
      // Its file gone elsewhere (renamed, moved, deleted) is the component's to act on.
      const app = createApp(Editor, { ctx, frame, embedded: true, onGone: (to: string | null) => o?.onGone?.(to), onOpened: (open: boolean) => said(open), together: o?.together, class: { 'editor-compact': !!o?.compact } });
      app.mount(element);
      let gone = false;
      const view = (): PMView | null => (gone ? null : (opened?.view() ?? null));
      return {
        view,
        document: () => (gone ? null : opened),
        opened: open,
        focus(at = 'start') {
          const go = (tries: number) => {
            if (gone) return;
            const v = view();
            if (!v) {
              if (tries < 400) setTimeout(() => go(tries + 1), 25);
              return;
            }
            // Its start is its title, where the page shows one (0055).
            const title = at === 'start' ? v.dom.querySelector<HTMLElement>('.editor-title[contenteditable="true"]') : null;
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
        bar(place) {
          if (bar === place) return;
          bar = place;
          for (const fn of changed) fn();
        },
        run: (feature, id) => (!gone && opened?.run(feature, id)) || false,
        destroy() {
          if (gone) return;
          gone = true;
          said(false);
          app.unmount();
        },
      };
    },
    text(element, o) {
      const formats = ctx.service(KURAA_FORMATS);
      const type = formats.type(o.type);
      if (!type) throw new Error(S.editor.cannotEmbed(o.type));
      const spelling = ctx.platform('spelling');
      return mountTextEditor(element, type, formats.editor(type.id) ?? undefined, o, {
        questions: questionsOf(ctx.window),
        notify: (text, kind) => ctx.notify(text, kind),
        typing: () => ({ smartPunctuation: smartPunctuationOn(ctx.you) }),
        spelling: spelling ? { suggest: (word: string) => spelling.suggest(word), learn: (word: string) => spelling.learn(word) } : undefined,
        blocks: ctx.service(KURAA_BLOCKS),
        // The contributions to its format's own points (0906: the callout kinds components add), as the page gathers them.
        contributions: (point) => formats.contributions?.(point) ?? [],
      });
    },
  };
}
