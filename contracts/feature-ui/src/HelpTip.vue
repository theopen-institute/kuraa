<script setup lang="ts">
// A (?) beside a heading or a control (0152, 0930): what more there is to say about it, out of the way until asked
// for. The page's own, as Settings has it, given to components too (1157): the page says how it is drawn
// (./page-queries.ts, `drawHelp`), so that it looks and behaves alike wherever it is, and a component carries none of
// it. On a page that says nothing (a component's own tests), a plain button whose tooltip is the text.
import { drawnHelp } from './page-queries.js';

defineProps<{
  /** What it says: two or three short sentences at most. */
  text: string;
  /** What it is about, for the button's name ("About Relays"). */
  about?: string;
}>();

const drawn = drawnHelp();
</script>

<template>
  <component :is="drawn" v-if="drawn" :text="text" :about="about" />
  <button v-else type="button" :title="text" :aria-label="about" data-testid="help-tip">?</button>
</template>
