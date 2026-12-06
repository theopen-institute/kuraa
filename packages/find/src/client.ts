// Find's page part (0160; a feature since 0313; 0417 §3): in each editor of a document laid out as text (not a line-by-line
// source file), prosemirror-search's plugin, ⌘F (the selected words looked for) and ⌘G (the next match), and its bar,
// a surface in the shell's over-editor layer (0417 §2): over its editor's top right, each editor its own, so a
// document beside another, or one of a folder's written in as one text (0148), finds in itself. ⌘F opens it over the
// editor it was pressed in (the shell's frame closes it on Escape and gives focus back to the editor). The Source view
// finds with its own bar, CodeMirror's.
import { createApp, h, reactive } from 'vue';
import { Plugin } from 'prosemirror-state';
import { getSearchState } from 'prosemirror-search';
import type { EditorView } from 'prosemirror-view';
import { contribute, definePage, SHELL_MENUS, SHELL_SURFACES, type Json, type PageContext, type Surface } from '@kuraa-writer/feature-kit/client';
import { EDITOR_PLUGINS, type EditorParts } from '@kuraa-writer/editor/contract';
import FindBar from './FindBar.vue';
import { findPlugin, step } from './find.js';
import { KEYS, S } from './strings.js';

/** What one editor's bar shows: whether it is open, and the editor as it is now. */
interface Here {
  open: boolean;
  /** Goes up with every change to the editor, so the count follows. */
  tick: number;
  /** The document may be changed (the view's `editable`, which changes with the workspace's rules). */
  editable: boolean;
}

/** Each editor find is in, by its view: kept by its plugin as the editor is made, for its bar. */
const editors = new WeakMap<EditorView, Here>();

/** What ⌘F opens the bar with: what is selected, where it is a short piece of one line (to look for at once). */
const selected = (view: EditorView): string => {
  const { from, to } = view.state.selection;
  const text = view.state.doc.textBetween(from, to, ' ').slice(0, 200);
  return text && !text.includes('\n') ? text : '';
};

function findEditor(ctx: PageContext): EditorParts {
  const here = reactive<Here>({ open: false, tick: 0, editable: true });
  const follow = new Plugin({
    view(v) {
      editors.set(v, here);
      here.editable = v.editable;
      return {
        update(u) {
          here.tick++;
          here.editable = u.editable;
        },
      };
    },
  });
  return {
    plugins: () => [findPlugin(), follow],
    commands: {
      find(view) {
        ctx.window.open('find', { initial: selected(view) }, { editor: view });
        return true;
      },
      next(view) {
        if (!here.open || !getSearchState(view.state)?.query.valid) return false;
        step(view, 1);
        return true;
      },
    },
  };
}

/** What the bar was opened with: `{ initial }`. */
const initialOf = (arg: Json | undefined): string => (arg && typeof arg === 'object' && !Array.isArray(arg) && typeof arg.initial === 'string' ? arg.initial : '');

/** Its bar, over the editor it was opened from. */
const findBar: Surface = {
  id: 'find',
  label: S.find,
  role: 'search',
  place: { layer: 'over-editor' },
  mount(element, surface) {
    const view = surface.editor;
    const here = view ? editors.get(view) : undefined;
    // Over an editor find is not in (a source file's, laid out by line): nothing to find with.
    if (!view || !here) {
      surface.close();
      return;
    }
    // ⌘F again while open: what is selected looked for, what is typed chosen to type over.
    const asked = reactive({ initial: initialOf(surface.arg()), focus: 1 });
    const stopShown = surface.onShown((arg) => {
      const initial = initialOf(arg);
      if (initial) asked.initial = initial;
      asked.focus++;
    });
    here.open = true;
    let bar: { leave(): void } | null = null;
    const app = createApp({
      render: () => h(FindBar, {
        ref: (r: unknown) => (bar = r as { leave(): void } | null),
        view, tick: here.tick, initial: asked.initial, focusKey: asked.focus, editable: here.editable, onClose: () => surface.close(),
      }),
    });
    app.mount(element);
    return (how) => {
      stopShown();
      here.open = false;
      // Closed by the person: the cursor back where it was. Gone with its editor (the Source view shown): only what it marked.
      if (how === 'escape' || how === 'done') bar?.leave();
      app.unmount();
    };
  },
};

export const findClient = definePage('find', (ctx) => ({
  contributes: [
    contribute(SHELL_MENUS, {
      group: S.helpGroup,
      commands: [
        { id: 'find', label: S.label, keys: KEYS.find, about: 'editor' },
        { id: 'next', label: S.next, keys: KEYS.next, about: 'editor' },
      ],
    }),
    // In each editor of a document laid out as text, not in a source file's, laid out by line.
    contribute(EDITOR_PLUGINS, { open: (document) => (document.type.editor?.layout ? {} : findEditor(ctx)) }),
    contribute(SHELL_SURFACES, findBar),
  ],
}));

export const clients = { find: findClient };

// Its manifest's page module (0333): the feature's page part.
export default findClient;
