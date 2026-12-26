<script setup lang="ts">
// A document rendered by its type, not editable; or, while its room connects (`editable`, 0653), typed in at once, what
// is typed carried into the room once it is there (Editor.vue).
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue';
import type { DocumentType } from '@kuraa-writer/format-kit';
import type { EditorContext, FormatEditor } from '@kuraa-writer/prosemirror-kit';
import type { BlocksService } from '@kuraa-writer/page-kit';
import { EditorState, type Plugin } from 'prosemirror-state';
import type { Node as PMNode } from 'prosemirror-model';
import { EditorView } from 'prosemirror-view';
import { keymap } from 'prosemirror-keymap';
import { baseKeymap } from 'prosemirror-commands';
import { gapCursor } from 'prosemirror-gapcursor';
import { highlightPlugin } from './lines.js';
import { headerPlugins, type TitleRows } from './docHeader.js';
import { typedSpaces } from './typedSpaces.js';
import { blackClipboard } from './clipboard.js';
import { editorContext, nodeViewsFor, type Questions } from './editing.js';
import { languageAttributes, languageOfText } from './docLanguage.js';

const props = defineProps<{
  text: string;
  type: DocumentType;
  path: string;
  formatEditor?: FormatEditor;
  /** Block renderers (`kuraa.blocks`): a block one claims shown drawn, as in the live editor; none, and it is its code. */
  blocks?: BlocksService | null;
  /** The questions its format's editor module asks, as the editor's part's window asks them. */
  questions: Questions;
  /** The contributions to its format's own points (0906: the callout kinds components add), handed on to its editor module. */
  contributions?: EditorContext['contributions'];
  /** What features show on it (0082: a past version, with what was kept beside it then): their plugins, and how to let go of them. */
  extend?: (doc: PMNode) => { plugins: Plugin[]; destroy(): void };
  /**
   * Typed in while the document's room connects (0653): its format's keys and input rules, no undo of its own. What is
   * typed is the editor's to carry into the room (`typed`).
   */
  editable?: boolean;
  /** How typing goes for this person (smart punctuation), as in the live editor: while `editable`. */
  typing?: EditorContext['typing'];
  /** The rows around its title (0413, 0375), as the live editor's has them (1036): the document's own, while its room connects. */
  rows?: TitleRows;
}>();
const emit = defineEmits<{
  /** Drawn (again): its view, and the context its format's editor module was given (for the formatting bar's buttons). */
  drawn: [view: EditorView, ctx: EditorContext];
  /** A transaction: what is on, and what was typed, asked again. */
  changed: [];
}>();
const mount = useTemplateRef<HTMLDivElement>('mount');
let view: EditorView | null = null;
let extended: { destroy(): void } | null = null;
/** Its language (0274): unknown until its header or its words have said. */
let language: string | null = null;
/** The document as its text reads, before anything was typed in it. */
let base: PMNode | null = null;
const nothing = () => false;

function render() {
  // Drawn again (its format's editor module came, say): what was typed in it is kept, and where.
  const was = props.editable && view && base && !view.state.doc.eq(base) ? { doc: view.state.doc, selection: view.state.selection } : null;
  view?.destroy();
  extended?.destroy();
  extended = null;
  const { type, text, path, formatEditor } = props;
  const layout = type.lines;
  const ctx = props.editable
    ? editorContext(type, props.questions, { history: { undo: nothing, redo: nothing }, isRemote: () => false, path, ...(props.typing ? { typing: props.typing } : {}) }, props.contributions)
    : editorContext(type, props.questions, undefined, props.contributions);
  base = type.parse(text).doc;
  const doc = was?.doc ?? base;
  language = null;
  const extra = props.extend?.(doc) ?? null;
  extended = extra;
  // Typed in: as the live editor's keys are, short of what is the room's (undo) or a feature's.
  const typing = props.editable && !layout ? [...headerPlugins(type, ctx, props.rows), gapCursor(), keymap(baseKeymap), typedSpaces()] : [];
  const plugins = [...(extra?.plugins ?? []), ...(layout ? [highlightPlugin(layout, path)] : (formatEditor?.plugins?.(ctx) ?? [])), ...typing, blackClipboard(doc.type.schema)];
  view = new EditorView(mount.value!, {
    state: EditorState.create({ doc, plugins, ...(was ? { selection: was.selection } : {}) }),
    editable: () => !!props.editable && !layout,
    dispatchTransaction(this: EditorView, tr) {
      if (this.isDestroyed) return;
      this.updateState(this.state.apply(tr));
      emit('changed');
    },
    // A link clicked here is never the browser's to follow (0136): it would leave the app for the link's page, or for
    // an address of the host's that is no page. A web address opens beside the app; any other does nothing here.
    handleDOMEvents: {
      click: (v, e) => {
        const href = (e.target as Element | null)?.closest?.('a[href]')?.getAttribute('href');
        if (!href) return false;
        // Typed in, a plain click puts the cursor in the link, as in the live editor (0250); ⌘-click opens it.
        if (v.editable && !(e.metaKey || e.ctrlKey)) return false;
        e.preventDefault();
        if (e.button === 0 && /^(https?|mailto):/i.test(href)) window.open(href, '_blank', 'noopener');
        return true;
      },
    },
    nodeViews: nodeViewsFor(type, ctx, formatEditor, { blocks: props.blocks ?? null }, props.rows),
    attributes: () => (layout ? { class: 'editor-lines' } : { class: 'editor-prose', ...languageAttributes(language), ...(props.editable ? { 'data-testid': 'editor-preview-text' } : {}) }),
  });
  emit('drawn', view, ctx);
  if (layout) return;
  const shown = view;
  void languageOfText(type, text).then((tag) => {
    if (shown !== view || shown.isDestroyed) return;
    language = tag;
    shown.setProps({});
  });
}

onMounted(render);
watch([() => props.text, () => props.type, () => props.path, () => props.formatEditor, () => props.blocks, () => props.extend, () => props.editable], render);

defineExpose({
  /** What was typed in it (0653): the document as its text reads (`base`) and as it is now (`ours`); null where nothing was. */
  typed(): { base: PMNode; ours: PMNode } | null {
    if (!view || view.isDestroyed || !base || view.state.doc.eq(base)) return null;
    return { base, ours: view.state.doc };
  },
  /** Whether it has the focus: the cursor put in it, to type there once the live editor is. */
  focused: () => !!view && !view.isDestroyed && view.hasFocus(),
  /** Where its cursor is. */
  selection: () => (view && !view.isDestroyed ? { anchor: view.state.selection.anchor, head: view.state.selection.head } : null),
});
onBeforeUnmount(() => {
  view?.destroy();
  extended?.destroy();
});
</script>

<template>
  <div ref="mount" :class="type.lines ? 'editor-mount editor-mount-lines' : 'editor-mount'" />
</template>
