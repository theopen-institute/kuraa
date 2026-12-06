<script setup lang="ts">
// The line under a document's title (0375): each feature's part of it (a set's
// fields: its contributions to `editor.underTitle`, 0417 §1), side by side in the
// order components are listed, drawn for the document opened. The element it is drawn in is put under the title by the
// format's editor (EditorContext.underTitle), and hidden while every part is empty.
// What a part is told of the document (it was edited, whether it may be changed)
// goes to whoever it asked to be told.
import { computed, onBeforeUnmount, watch } from 'vue';
import { EDITOR_UNDER_TITLE, type TitleDocument, type UnderTitlePart } from '@kuraa-writer/editor/contract';
import type { EditorView } from 'prosemirror-view';
import type { HeaderSpec } from '@kuraa-writer/editor-kit';
import type { ActiveFeature } from './features.js';
import FeatureMount from './FeatureMount.vue';
import { contributedTo } from './pointsInUse.js';

const props = defineProps<{
  features: ActiveFeature[];
  path: string;
  view: () => EditorView | null;
  headerSpec: HeaderSpec | null;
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
function shows(active: ActiveFeature, part: UnderTitlePart): boolean {
  try {
    return part.shows?.(props.path) ?? true;
  } catch (e) {
    console.error(`[kuraa] the feature ${active.feature.id} could not say whether it draws under the title`, e);
    return false;
  }
}

/** Each part drawn here, with how to draw it: drawn again only for another document, or as features change. */
const parts = computed(() => contributedTo(props.features, EDITOR_UNDER_TITLE).filter(({ active, value }) => shows(active, value)).map(({ active, value: part }) => {
  const ctx: TitleDocument = {
    path: () => props.path,
    view: () => props.view(),
    header: () => {
      const view = props.view();
      return view && props.headerSpec?.fieldsOf ? props.headerSpec.fieldsOf(view) : null;
    },
    readOnly: () => props.readOnly,
    onDocument: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
  return { key: `${active.feature.id}:${part.id}`, mount: (el: HTMLElement) => part.mount(el, ctx) };
}));
</script>

<template>
  <FeatureMount v-for="p in parts" :key="`${path}|${p.key}`" class="under-title-part" :testid="`under-title:${p.key}`" :mount="p.mount" />
</template>
