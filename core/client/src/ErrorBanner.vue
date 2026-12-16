<script setup lang="ts">
// A problem, in plain words with what to do next (errors.ts), and what was actually said behind Details for whoever
// wants it: feature-ui's banner (0423 step 5, the page's one copy), given whatever was thrown, explained as the core
// explains errors. Actions (Try again, Dismiss) go in the default slot.
import { computed } from 'vue';
import Banner from '@kuraa-writer/feature-ui/ErrorBanner.vue';
import { explain } from './errors.js';
import { S } from './strings.js';

const props = defineProps<{
  error: unknown;
  /** Said first: what was being done ("Could not open Field notes."). */
  lead?: string;
  /** A banner across the page (the default), or a line inside a panel or dialog. */
  inline?: boolean;
}>();
const shown = computed(() => explain(props.error));
</script>

<template>
  <Banner :explained="shown" :lead="lead" :inline="inline" :details-label="S.common.details"><slot /></Banner>
</template>
