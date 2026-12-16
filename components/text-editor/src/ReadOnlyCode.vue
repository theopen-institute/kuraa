<script setup lang="ts">
// Text in a read-only CodeMirror editor: plain, or as its format's Source view shows it (`look`: FormatEditor.source).
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue';
import { EditorState, type Extension } from '@codemirror/state';
import { EditorView, lineNumbers } from '@codemirror/view';
import { syntaxHighlighting } from '@codemirror/language';
import { highlighter } from './languages.js';

const props = defineProps<{ text: string; testId?: string; look?: unknown }>();
const mount = useTemplateRef<HTMLDivElement>('mount');
let view: EditorView | null = null;

onMounted(() => {
  view = new EditorView({
    parent: mount.value!,
    state: EditorState.create({
      doc: props.text,
      extensions: [
        lineNumbers(),
        (props.look ?? []) as Extension,
        syntaxHighlighting(highlighter),
        EditorView.lineWrapping,
        EditorState.readOnly.of(true),
        EditorView.editable.of(false),
      ],
    }),
  });
});

watch(() => props.text, (text) => {
  if (view && view.state.doc.toString() !== text) view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } });
});

onBeforeUnmount(() => view?.destroy());
</script>

<template>
  <div ref="mount" class="editor-source" :data-testid="testId" />
</template>
