<script setup lang="ts">
// A note that says where in Settings something is set (0183: your key, a library switched on): that place a link
// opening Settings there (Components › Reference libraries, and one source's own settings where it names one), where
// the core can (`openSettings`); in words alone in a core from before it.
import { computed } from 'vue';
import type { FeatureClientContext } from '@kuraa/feature-kit/client';
import { S } from './strings.js';

const props = defineProps<{ ctx: FeatureClientContext; text: string; source?: string | null }>();

const parts = computed(() => {
  const i = props.text.indexOf(S.settingsPlace);
  return i < 0 ? null : { before: props.text.slice(0, i), after: props.text.slice(i + S.settingsPlace.length) };
});
function go() {
  props.ctx.openSettings?.({ section: 'components', kind: 'references', ...(props.source ? { id: props.source } : {}) });
}
</script>

<template>
  <p class="library-note" data-testid="library-empty">
    <template v-if="parts && ctx.openSettings">{{ parts.before }}<button type="button" class="library-settings-link" :title="S.settingsPlaceTitle" data-testid="library-open-settings" @click="go">{{ S.settingsPlace }}</button>{{ parts.after }}</template>
    <template v-else>{{ text }}</template>
  </p>
</template>

<style>
.library-settings-link { border: 0; background: none; padding: 0; color: var(--accent); font: inherit; cursor: pointer; text-decoration: underline; text-underline-offset: 2px; }
</style>
