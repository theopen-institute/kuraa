// Find's client half (0160; a feature since 0313): in each editor of a document laid out as text (not a line-by-line
// source file), prosemirror-search's plugin, ⌘F (the selected words looked for) and ⌘G (the next match), and its bar
// over the editor's top right (FeatureEditor.over), each editor its own: a document beside another, or one of a
// folder's written in as one text (0148), finds in itself. The Source view finds with its own bar, CodeMirror's.
import { createApp, h, reactive } from 'vue';
import { Plugin } from 'prosemirror-state';
import { getSearchState } from 'prosemirror-search';
import { defineClientFeature, type FeatureEditor } from '@kuraa/feature-kit/client';
import FindBar from './FindBar.vue';
import { findPlugin, step } from './find.js';
import { KEYS, S } from './strings.js';

/** What one editor's bar shows: asked for (what to look for as it opened; how often ⌘F was pressed), and the editor as it is now. */
interface Here {
  asked: { initial: string; focus: number } | null;
  /** Goes up with every change to the editor, so the count follows. */
  tick: number;
  /** The document may be changed (the view's `editable`, which changes with the workspace's rules). */
  editable: boolean;
}

function findEditor(): FeatureEditor {
  const here = reactive<Here>({ asked: null, tick: 0, editable: true });
  const follow = new Plugin({
    view(v) {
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
        const { from, to } = view.state.selection;
        const selected = view.state.doc.textBetween(from, to, ' ').slice(0, 200);
        here.asked = { initial: selected && !selected.includes('\n') ? selected : here.asked?.initial ?? '', focus: (here.asked?.focus ?? 0) + 1 };
        return true;
      },
      next(view) {
        if (!here.asked || !getSearchState(view.state)?.query.valid) return false;
        step(view, 1);
        return true;
      },
    },
    over(element, view) {
      const app = createApp({
        render: () => (here.asked
          ? h(FindBar, { view, tick: here.tick, initial: here.asked.initial, focusKey: here.asked.focus, editable: here.editable, onClose: () => (here.asked = null) })
          : null),
      });
      app.mount(element);
      // Stopped as the Source view is shown, or the editor goes: the bar with it, and what it marked (FindBar).
      return () => {
        app.unmount();
        here.asked = null;
      };
    },
  };
}

export const findClient = defineClientFeature({
  id: 'find',
  helpGroup: S.helpGroup,
  commands: [
    { id: 'find', label: S.label, keys: KEYS.find, about: 'editor' },
    { id: 'next', label: S.next, keys: KEYS.next, about: 'editor' },
  ],
  editor: (ctx) => (ctx.type.editor?.layout ? {} : findEditor()),
});

export const clients = { find: findClient };

// Its manifest's client module (0332): the feature's client half.
export default findClient;
