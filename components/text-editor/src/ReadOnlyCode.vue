<script setup lang="ts">
// Text in a read-only CodeMirror editor: plain, or as its format's Source view shows it (`look`: FormatEditor.source,
// which may come as it is first asked for, 0996: the text is drawn once it has).
import { onBeforeUnmount, onMounted, useTemplateRef, watch } from 'vue';
import { EditorState, type Extension } from '@codemirror/state';
import { EditorView, lineNumbers } from '@codemirror/view';
import { syntaxHighlighting } from '@codemirror/language';
import { highlighter } from './languages.js';

const props = defineProps<{ text: string; testId?: string; look?: unknown }>();
const mount = useTemplateRef<HTMLDivElement>('mount');
let view: EditorView | null = null;
let gone = false;

onMounted(async () => {
  const look = await Promise.resolve(props.look).catch((e: unknown) => {
    console.error('[kuraa] the source’s look could not be loaded', e);
    return null;
  });
  if (gone || !mount.value) return;
  view = new EditorView({
    parent: mount.value,
    state: EditorState.create({
      doc: props.text,
      extensions: [
        lineNumbers(),
        (look ?? []) as Extension,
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

onBeforeUnmount(() => {
  gone = true;
  view?.destroy();
});
</script>

<template>
  <div ref="mount" class="editor-source" :data-testid="testId" />
</template>
