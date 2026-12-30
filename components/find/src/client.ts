// Find's page part (0160; a feature since 0313; 0417 §3): in each editor of a document laid out as text (not a line-by-line
// source file), prosemirror-search's plugin, ⌘F (the selected words looked for) and ⌘G (the next match), and its bar,
// a surface in the shell's over-editor layer (0417 §2): over its editor's top right, each editor its own, so a
// document beside another finds in itself. Documents shown as one text (0148: a folder's; `EditorDocument.together`) are
// found in together, by one bar over them all (1113: finder.ts). ⌘F opens it over the editor it was pressed in (the
// shell's frame closes it on Escape and gives focus back to the editor). The Source view finds with its own bar,
// CodeMirror's.
//
// Sealed (0426): it imports only what the page shares (the kit, the editor's contract, ProseMirror, Vue) and its own
// files, with prosemirror-search built in (only it uses it); its look is its own (`styles`, from styles.css, every class
// it draws starting "find-"), the matches prosemirror-search marks styled under the class its plugin gives each editor
// find is in (`find-editor`). dev/tools/component-test/test/sealed.test.ts builds and checks it as a component from
// elsewhere. It works in ProseMirror's view its plugin is given (`editor.plugins`): its search is ProseMirror's state.
// What is code, where it never looks, is the document's type's to say (`semantics.code`); a document of lines it leaves
// alone (`lines`).
import { createApp, h, reactive } from 'vue';
import { EditorState, Plugin } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { contribute, definePage, SHELL_MENUS_2, SHELL_SURFACES_2, type Json, type PageContext, type Surface } from '@kuraa-writer/page-kit';
import { EDITOR_PLUGINS, type DocumentsTogether, type EditorDocument, type EditorParts } from '@kuraa-writer/editor/contract';
import FindBar from './FindBar.vue';
import { codeIn, findPlugin } from './find.js';
import { Finder } from './finder.js';
import { KEYS, S } from './strings.js';
import STYLES from './styles.css?inline';

/** The documents a bar finds in: one editor's, or those shown as one text with it. */
interface Shown {
  /** Their paths, in the order shown. */
  paths(): string[];
  /** A document's editor made, where it has none yet: whether it is open. */
  open(path: string): Promise<boolean>;
  /** The editors of those that have one, kept by its plugin as each is made. */
  editors: Map<string, EditorView>;
  /** The bar open over them, and the editor whose layer it is in. */
  bar: { finder: Finder; over: EditorView } | null;
  /** Goes up with every change to their editors, so the count follows, and whether they may be changed. */
  now: { tick: number };
}

/** Each editor find is in, by its view, for its bar: its document, and those it is found in with. */
const editors = new WeakMap<EditorView, { path: string; shown: Shown }>();
/** The documents shown together, by what their view says of them, one for them all. */
const together = new WeakMap<DocumentsTogether, Shown>();

/** What is found in with a document: those shown as one text with it, else itself alone. */
function shownWith(document: EditorDocument): Shown {
  const all = document.together;
  const have = all && together.get(all);
  if (have) return have;
  const shown: Shown = {
    paths: () => all?.paths() ?? [document.path],
    open: (path) => all?.open(path) ?? Promise.resolve(false),
    editors: new Map(),
    bar: null,
    now: reactive({ tick: 0 }),
  };
  if (all) together.set(all, shown);
  return shown;
}

/** What ⌘F opens the bar with: what is selected, where it is a short piece of one line (to look for at once). */
const selected = (view: EditorView): string => {
  const { from, to } = view.state.selection;
  const text = view.state.doc.textBetween(from, to, ' ').slice(0, 200);
  return text && !text.includes('\n') ? text : '';
};

function findEditor(ctx: PageContext, document: EditorDocument): EditorParts {
  const { path } = document;
  const shown = shownWith(document);
  const follow = new Plugin({
    props: {
      // The editor marked, so that its styles reach the matches prosemirror-search marks in it, and in no other.
      attributes: { class: 'find-editor' },
      // Clicked in: found from there on.
      handleDOMEvents: { mousedown: () => void shown.bar?.finder.from(path) },
    },
    view(v) {
      editors.set(v, { path, shown });
      shown.editors.set(path, v);
      shown.now.tick++;
      // Its matches marked, where the bar is open as it is made: once it is made.
      void Promise.resolve().then(() => shown.bar?.finder.came(path));
      return {
        update: () => void shown.now.tick++,
        destroy() {
          if (shown.editors.get(path) === v) shown.editors.delete(path);
          shown.now.tick++;
        },
      };
    },
  });
  return {
    plugins: () => [codeIn(document.type.semantics?.code), findPlugin(), follow],
    commands: {
      find(view) {
        shown.bar?.finder.from(path);
        ctx.window.open('find', { initial: selected(view) }, { editor: shown.bar?.over ?? view });
        return true;
      },
      next() {
        if (!shown.bar?.finder.looking()) return false;
        shown.bar.finder.from(path);
        void shown.bar.finder.step(1);
        return true;
      },
    },
  };
}

/** What the bar was opened with: `{ initial }`. */
const initialOf = (arg: Json | undefined): string => (arg && typeof arg === 'object' && !Array.isArray(arg) && typeof arg.initial === 'string' ? arg.initial : '');

/** Its bar, over the editor it was opened from. */
const findBar = (ctx: PageContext): Surface => ({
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
    const { shown, path } = here;
    const files = ctx.files.of(path);
    /** Its type, to read its text by; null for one laid out by line, which find is not in. */
    const typeOf = (p: string) => {
      const type = ctx.files.typeOf(p);
      return type && !type.lines ? type : null;
    };
    const finder = new Finder({
      paths: () => shown.paths().filter((p) => shown.editors.has(p) || typeOf(p)),
      view: (p) => shown.editors.get(p) ?? null,
      async read(p) {
        const type = typeOf(p);
        const text = type && (await files.text(p));
        return type && typeof text === 'string' ? EditorState.create({ doc: type.parse(text).doc, plugins: [codeIn(type.semantics?.code), findPlugin()] }) : null;
      },
      open: (p) => shown.open(p),
    }, path, () => void shown.now.tick++);
    const bar = { finder, over: view };
    shown.bar = bar;
    void finder.read();
    async function replaceAll(replacement: string) {
      // Several documents' at once, which no one Undo takes back: asked first.
      const left = await finder.replaceAll(replacement, async (matches, documents) => shown.paths().length < 2 || ctx.window.confirm(S.replaceAllAsk(matches, documents), S.replaceAll));
      if (left) ctx.notify(S.left(left), 'warn');
    }
    // ⌘F again while open: what is selected looked for, what is typed chosen to type over.
    const asked = reactive({ initial: initialOf(surface.arg()), focus: 1 });
    const stopShown = surface.onShown((arg) => {
      const initial = initialOf(arg);
      if (initial) asked.initial = initial;
      asked.focus++;
    });
    const app = createApp({
      render: () => h(FindBar, { finder, tick: shown.now.tick, initial: asked.initial, focusKey: asked.focus, replaceAll, onClose: () => surface.close() }),
    });
    app.mount(element);
    return (how) => {
      stopShown();
      if (shown.bar === bar) shown.bar = null;
      // Closed by the person: the cursor back where it was. Gone with its editor (the Source view shown): only what it marked.
      if (how === 'escape' || how === 'done') finder.leave();
      else finder.stop();
      app.unmount();
      files.close();
    };
  },
});

export const findClient = definePage('find', (ctx) => ({
  contributes: [
    contribute(SHELL_MENUS_2, {
      group: S.helpGroup,
      commands: [
        { id: 'find', label: S.label, keys: KEYS.find, about: 'editor' },
        { id: 'next', label: S.next, keys: KEYS.next, about: 'editor' },
      ],
    }),
    // In each editor of a document laid out as text, not in a source file's, laid out by line.
    contribute(EDITOR_PLUGINS, { open: (document) => (document.type.lines ? {} : findEditor(ctx, document)) }),
    contribute(SHELL_SURFACES_2, findBar(ctx)),
  ],
  styles: STYLES,
}));

export const clients = { find: findClient };

// Its manifest's page module (0333): the feature's page part.
export default findClient;
