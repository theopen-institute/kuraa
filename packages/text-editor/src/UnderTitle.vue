<script setup lang="ts">
// The line under a document's title (0375): each feature's part of it (a set's
// fields: its contributions to `editor.underTitle`, 0417 §1), side by side in the
// order components are listed, drawn for the document opened. The element it is drawn in is put under the title by the
// editor, which draws the title (docHeader.ts), and hidden while every part is empty.
// What a part is told of the document (it was edited, whether it may be changed)
// goes to whoever it asked to be told.
import { computed, onBeforeUnmount, watch } from 'vue';
import { type TitleDocument, type UnderTitlePart } from '@kuraa-writer/editor/contract';
import type { EditorView } from 'prosemirror-view';
import type { OpenDocumentHeader } from '@kuraa-writer/format-kit';
import type { Contributed } from '@kuraa-writer/feature-kit/client';
import FeatureMount from '@kuraa-writer/feature-ui/FeatureMount.vue';

const props = defineProps<{
  /** What the components in use contribute here, as the editor reads its point (`ctx.contributions`), each guarded. */
  parts: Contributed<UnderTitlePart>[];
  path: string;
  view: () => EditorView | null;
  /** The open document's header (docHeader.ts), asked each time: none where its type's header is no block. */
  header: () => OpenDocumentHeader | null;
  readOnly: boolean;
  /** Goes up whenever the document is edited, or its editor drawn anew. */
  tick: number;
}>();

const listeners = new Set<() => void>();
watch(() => [props.tick, props.readOnly], () => {
  for (const fn of [...listeners]) {
    try {
      fn();
    } catch (e) {
      console.error('[kuraa] a part of the line under the title failed on a change', e);
    }
  }
});
onBeforeUnmount(() => listeners.clear());

/** Whether a part is drawn for this document: a part whose `shows` fails is not. */
function shows(from: string, part: UnderTitlePart): boolean {
  try {
    // (Guarded: one that throws says nothing, and is not drawn.)
    return !part.shows || part.shows(props.path) === true;
  } catch (e) {
    console.error(`[kuraa] the feature ${from} could not say whether it draws under the title`, e);
    return false;
  }
}

/** Each part drawn here, with how to draw it: drawn again only for another document, or as features change. */
const parts = computed(() => props.parts.filter(({ from, value }) => shows(from, value)).map(({ from, value: part }) => {
  const ctx: TitleDocument = {
    path: () => props.path,
    view: () => props.view(),
    header: () => props.header(),
    readOnly: () => props.readOnly,
    onDocument: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
  return { key: `${from}:${part.id}`, mount: (el: HTMLElement) => part.mount(el, ctx) };
}));
</script>

<template>
  <FeatureMount v-for="p in parts" :key="`${path}|${p.key}`" class="editor-under-title-part" :testid="`under-title:${p.key}`" :mount="p.mount" />
</template>
