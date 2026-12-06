<script setup lang="ts">
// A document's icon (0413), where it has one: an emoji, as text, or one of the app's icons by name (Lucide's), drawn
// as file icons are (thin strokes in the text's colour). Where it has none, or its name is not one the app knows, the
// file's icon as its type defines it (FileIcon). The icons are loaded the first time one is drawn, and it is drawn
// again then.
import { computed } from 'vue';
import type { FileIcon as Icon } from '@kuraa-writer/kernel';
// Bundled into the published kit (vite.lib.config.ts): the kernel itself is not published.
import { documentIcon } from '@kuraa-writer/kernel/icons';
import FileIcon from './FileIcon.vue';
import { iconNamed, icons } from './icons.js';

const props = defineProps<{
  /** The header's `icon`, as written (NavigationFile.icon). */
  icon?: string | null;
  /** What is drawn where there is none: the type's icon. */
  fallback?: Icon;
}>();

const shown = computed(() => documentIcon(props.icon));
const node = computed(() => {
  const s = shown.value;
  // Read so that the icon is drawn again once the set has loaded.
  void icons.value;
  return s && 'name' in s ? iconNamed(s.name) : null;
});
</script>

<template>
  <span v-if="shown && 'text' in shown" class="doc-icon doc-icon-text" aria-hidden="true">{{ shown.text }}</span>
  <svg v-else-if="node" class="file-icon doc-icon doc-icon-named" viewBox="0 0 24 24" style="stroke-width: var(--doc-icon-stroke, 1.65)" aria-hidden="true" focusable="false">
    <component :is="tag" v-for="([tag, attrs], i) in node" :key="i" v-bind="attrs" />
  </svg>
  <FileIcon v-else :icon="fallback" />
</template>
