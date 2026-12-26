// A document written in before it is there (1036): one opened as it is made (1016) has its title drawn where it will be, and
// under it a field for its text, which has the cursor from the moment Return is pressed until its editor is open. The
// words go into the editor then, where the cursor is, and the focus with them: never nowhere between, which on a phone put
// the keyboard away for good (iOS brings it up for a finger, or keeps it as the focus passes from one field to another).
// Left before its editor is open, or never opened, the host adds the words at the document's end.
// Browser spec: sets.spec.ts
import { nextTick, onScopeDispose, reactive, shallowReactive, watch } from 'vue';
import type { EditorView } from 'prosemirror-view';
import type { DocumentTabs } from './documentTabs.js';
import * as L from './layout.js';
import { useShellState } from './shellState.js';

/** One written in ahead: `path` once it is made; `failed`, it was not. */
export interface WrittenAhead {
  readonly id: string;
  readonly title: string;
  path: string | null;
  words: string;
  /** A word is being composed (an input method's, a phone's keyboard): not taken from under it. */
  composing: boolean;
  failed: boolean;
}

/** How long a document made is given to open before its words are the host's to add. */
const OPENS_WITHIN_MS = 10_000;

export interface WritingAheadContext {
  docs: () => Pick<DocumentTabs, 'of'>;
  /** Text added at a document's end by the host, a paragraph of its own (0391), in the workspace open as it is asked for. */
  append: () => (path: string, text: string) => Promise<unknown>;
}

/** The words typed, each line a paragraph, where the cursor is. */
export function typeWords(view: Pick<EditorView, 'state' | 'dispatch'>, words: string): void {
  const { tr } = view.state;
  words.split(/\n+/).forEach((line, i) => {
    if (i) tr.split(tr.selection.from);
    if (line) tr.insertText(line);
  });
  view.dispatch(tr.scrollIntoView());
}

export function useWritingAhead(ctx: WritingAheadContext) {
  const state = useShellState();
  const { layout } = state;
  const all = shallowReactive(new Map<string, WrittenAhead>());
  const stops = new Map<string, () => void>();

  function drop(a: WrittenAhead) {
    all.delete(a.id);
    stops.get(a.id)?.();
    stops.delete(a.id);
  }
  const isOf = (a: WrittenAhead, t: L.TabTarget | null | undefined) => (t?.kind === 'making' && t.making === a.id) || (t?.kind === 'file' && t.path === a.path);
  /** The pane it is shown in, if it is. */
  const shownIn = (a: WrittenAhead) => Object.keys(layout.value.groups).find((g) => isOf(a, state.panes.tabOf(g))) ?? null;

  /** Begun: what `of` gives for its tab, until its editor has it. */
  function begin(id: string, title: string) {
    const a = reactive<WrittenAhead>({ id, title, path: null, words: '', composing: false, failed: false });
    const append = ctx.append();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let done = false;
    const leave = () => {
      if (done) return;
      done = true;
      const words = a.words.trim();
      if (words && a.path) void append(a.path, words.replace(/\n+/g, '\n\n')).catch((e: unknown) => state.fail(e));
      drop(a);
    };
    const give = async () => {
      done = true;
      const doc = () => {
        const g = shownIn(a);
        const d = g ? ctx.docs().of(g) : null;
        return d?.path === a.path ? d : null;
      };
      // The cursor in its text, unless the person went elsewhere meanwhile (a dialog, another field).
      const at = document.activeElement;
      if (!at || at === document.body || at.closest('.pane-making')) doc()?.reveal({ kind: 'start' });
      await nextTick();
      await nextTick();
      const view = doc()?.view();
      if (a.words.trim() && view?.hasFocus()) {
        typeWords(view, a.words);
        a.words = '';
      }
      done = false;
      leave();
    };
    const stop = watch(() => {
      const g = shownIn(a);
      return { made: a.path, shown: !!g, open: !!g && !!a.path && ctx.docs().of(g)?.path === a.path, composing: a.composing, gone: a.failed && !L.makingAt(layout.value, id) };
    }, ({ made, shown, open, composing, gone }) => {
      if (done) return;
      if (gone) return drop(a);
      if (!made) return;
      timer ??= setTimeout(leave, OPENS_WITHIN_MS);
      if (!shown) leave();
      else if (open && !composing) void give();
    }, { flush: 'post' });
    stops.set(id, () => {
      clearTimeout(timer);
      stop();
    });
    all.set(id, a);
  }
  /** Made, at `path`: its tab is the document's now. */
  function made(id: string, path: string) {
    const a = all.get(id);
    if (a) a.path = path;
  }
  /** Not made: whether its tab stays, as words were typed in it that are nowhere else. */
  function failed(id: string): boolean {
    const a = all.get(id);
    if (!a) return false;
    if (a.words.trim()) return (a.failed = true);
    drop(a);
    return false;
  }
  onScopeDispose(() => {
    for (const a of [...all.values()]) drop(a);
  });
  return {
    begin,
    made,
    failed,
    /** What is written ahead in the document a tab shows, or null. */
    of: (t: L.TabTarget | null | undefined): WrittenAhead | null => [...all.values()].find((a) => isOf(a, t)) ?? null,
  };
}
