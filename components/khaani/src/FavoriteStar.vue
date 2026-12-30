<script setup lang="ts">
// Whether a document is one of its project's favorites (1033), beside its title: pressed, it is, or is no longer. An empty
// star is shown only where the pointer or the keyboard is (always, on a touch screen); a favorite's always.
import type { KhaaniDocument } from './method.js';
import type { ProjectView } from './project.js';
import { S } from './strings.js';

defineProps<{ p: Pick<ProjectView, 'setFavorite'>; d: Pick<KhaaniDocument, 'path' | 'favorite'> }>();
</script>

<template>
  <button type="button" class="khaani-star" :aria-pressed="!!d.favorite" :aria-label="S.isFavorite" :title="d.favorite ? S.unfavorite : S.favorite" :data-testid="`khaani-favorite:${d.path}`" @click="p.setFavorite(d.path, !d.favorite)">
    <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M12 3.2l2.7 5.5 6.1.9-4.4 4.3 1 6-5.4-2.8-5.4 2.8 1-6-4.4-4.3 6.1-.9z" /></svg>
  </button>
</template>
