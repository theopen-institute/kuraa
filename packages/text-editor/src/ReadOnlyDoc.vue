<script setup lang="ts">
// A document rendered by its type, not editable.
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue';
import type { DocumentType } from '@kuraa-writer/format-kit';
import type { FormatEditor } from '@kuraa-writer/prosemirror-kit';
import type { BlocksService } from '@kuraa-writer/page-kit';
import { EditorState, type Plugin } from 'prosemirror-state';
import type { Node as PMNode } from 'prosemirror-model';
import { EditorView } from 'prosemirror-view';
import { highlightPlugin } from './lines.js';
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
  /** What features show on it (0082: a past version, with what was kept beside it then): their plugins, and how to let go of them. */
  extend?: (doc: PMNode) => { plugins: Plugin[]; destroy(): void };
}>();
const mount = useTemplateRef<HTMLDivElement>('mount');
let view: EditorView | null = null;
let extended: { destroy(): void } | null = null;
/** Its language (0274): unknown until its header or its words have said. */
let language: string | null = null;

function render() {
  view?.destroy();
  extended?.destroy();
  extended = null;
  const { type, text, path, formatEditor } = props;
  const layout = type.lines;
  const ctx = editorContext(type, props.questions);
  const doc = type.parse(text).doc;
  language = null;
  const extra = props.extend?.(doc) ?? null;
  extended = extra;
  view = new EditorView(mount.value!, {
    state: EditorState.create({ doc, plugins: [...(extra?.plugins ?? []), ...(layout ? [highlightPlugin(layout, path)] : (formatEditor?.plugins?.(ctx) ?? [])), blackClipboard(doc.type.schema)] }),
    editable: () => false,
    // A link clicked here is never the browser's to follow (0136): it would leave the app for the link's page, or for
    // an address of the host's that is no page. A web address opens beside the app; any other does nothing here.
    handleDOMEvents: {
      click: (_v, e) => {
        const href = (e.target as Element | null)?.closest?.('a[href]')?.getAttribute('href');
        if (!href) return false;
        e.preventDefault();
        if (e.button === 0 && /^(https?|mailto):/i.test(href)) window.open(href, '_blank', 'noopener');
        return true;
      },
    },
    nodeViews: nodeViewsFor(type, ctx, formatEditor, { blocks: props.blocks ?? null }),
    attributes: () => (layout ? { class: 'editor-lines' } : { class: 'editor-prose', ...languageAttributes(language) }),
  });
  if (layout) return;
  const shown = view;
  void languageOfText(type, text).then((tag) => {
    if (shown !== view || shown.isDestroyed) return;
    language = tag;
    shown.setProps({});
  });
}

onMounted(render);
watch([() => props.text, () => props.type, () => props.path, () => props.formatEditor, () => props.blocks, () => props.extend], render);
onBeforeUnmount(() => {
  view?.destroy();
  extended?.destroy();
});
</script>

<template>
  <div ref="mount" :class="type.lines ? 'editor-mount editor-mount-lines' : 'editor-mount'" />
</template>
