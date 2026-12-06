<script setup lang="ts">
// A problem, in plain words with what to do next, and what was actually said behind Details for whoever wants it, as the
// page says errors (`ctx.explain`, its part's context): the client's banner, drawn by the editor itself (0423 step 4).
import { S } from './strings.js';

defineProps<{
  /** The error as the page explains it (`ctx.explain`). */
  explained: { text: string; details: string | null };
  /** Said first: what was being done ("Could not open Field notes."). */
  lead?: string;
}>();
</script>

<template>
  <div class="banner warn" role="alert" data-testid="error">
    <span>
      <!-- The space in the expression: Vue drops one left in the template, after the last thing in it. -->
      <template v-if="lead">{{ `${lead} ` }}</template>{{ explained.text }}
    </span>
    <slot />
    <details v-if="explained.details" class="error-details">
      <summary>{{ S.common.details }}</summary>
      <pre>{{ explained.details }}</pre>
    </details>
  </div>
</template>
