<script setup lang="ts">
// A problem, in plain words with what to do next, and what was actually said behind Details for whoever wants it
// (0423 step 5: the page's one banner, the core's and the components'). Given the error as the page explains it (a
// part's `ctx.explain`, the core's errors.ts), and the word for Details in the page's language, as feature-ui has no
// words of its own. Actions (Try again, Dismiss) go in the default slot. Drawn with the page's common classes alone
// (`banner warn`, `error-line`, `error-details`: COMMON_CLASSES).
defineProps<{
  /** The error as the page explains it: what happened in plain words, and what was actually said (null: the same). */
  explained: { text: string; details: string | null };
  /** Said first: what was being done ("Could not open Field notes."). */
  lead?: string;
  /** A banner across the page (the default), or a line inside a panel or dialog. */
  inline?: boolean;
  /** The disclosure's word, in the page's language: Details, if not given. */
  detailsLabel?: string;
}>();
</script>

<template>
  <div :class="inline ? 'error-line' : 'banner warn'" role="alert" data-testid="error">
    <span>
      <!-- The space in the expression: Vue drops one left in the template, after the last thing in it. -->
      <template v-if="lead">{{ `${lead} ` }}</template>{{ explained.text }}
    </span>
    <slot />
    <details v-if="explained.details" class="error-details">
      <summary>{{ detailsLabel ?? 'Details' }}</summary>
      <pre>{{ explained.details }}</pre>
    </details>
  </div>
</template>
