<script setup lang="ts">
// The way back to the set (0167) or the documents (0574) a file is in, at its pane's top left: a document's, and a file
// shown as it is (0764).
import DocIcon from '@kuraa-writer/feature-ui/DocIcon.vue';
import type { Crumb } from './folderViews.js';
import { S } from './strings.js';

defineProps<{
  crumbs: Crumb[];
  /** Along the window's top: the window is dragged by the band the crumbs are over (what in it is not a control). */
  windowTop: boolean;
}>();
const emit = defineEmits<{ follow: [Crumb] }>();
</script>

<template>
  <template v-if="crumbs.length">
    <div v-if="windowTop" class="crumbs-band" data-tauri-drag-region="deep" />
    <nav class="document-crumbs" :aria-label="S.app.documentCrumbs" :data-tauri-drag-region="windowTop ? 'deep' : undefined" data-testid="document-crumbs">
      <template v-for="(c, i) in crumbs" :key="c.path">
        <span v-if="i" class="document-crumb-sep" aria-hidden="true">›</span>
        <button type="button" class="document-crumb" :data-testid="`document-crumb:${c.path}`" :title="c.name" @click="emit('follow', c)"><DocIcon v-if="c.icon" :icon="c.icon" />{{ c.name }}</button>
      </template>
    </nav>
  </template>
</template>
