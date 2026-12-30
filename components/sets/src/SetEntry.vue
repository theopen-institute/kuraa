<script setup lang="ts">
// A document on a set's calendar (1117): a line of its time of day, where its date has one, and its title; in the list of
// a day chosen, its values under it too. Its click, its menu and its keys are its owner's (SetCalendar.vue), ✎ asks for
// its fields.
import type { Chip } from './chips.js';
import SetChips from './SetChips.vue';
import type { SetItem } from './values.js';
import { S } from './strings.js';

defineProps<{
  item: SetItem;
  title: string;
  time: string | null;
  /** Its values: under it where `full`, else in its tooltip. */
  chips: readonly Chip[];
  full?: boolean;
  finished: boolean;
  mayChange: boolean;
  /** Whether Tab stops at it. */
  stop: boolean;
}>();
const emit = defineEmits<{ fields: [e: MouseEvent] }>();
</script>

<template>
  <li
    :class="['sets-entry', { 'sets-entry-full': full, 'sets-entry-finished': finished }]"
    :title="[title, ...chips.map((c) => (c.name ? `${c.name} ${c.text}` : c.text))].join(' · ')"
    :data-testid="`set-entry:${item.path}`"
    :data-path="item.path"
  >
    <!-- Its click is the entry's. -->
    <button type="button" class="sets-entry-title" :tabindex="stop ? undefined : -1" :aria-keyshortcuts="mayChange && !item.file ? 'Alt+Shift+ArrowLeft Alt+Shift+ArrowRight Alt+Shift+ArrowUp Alt+Shift+ArrowDown' : undefined">
      <span v-if="time" class="sets-entry-time">{{ time }}</span>{{ title }}
    </button>
    <button
      v-if="mayChange && !item.file"
      type="button"
      class="sets-x sets-entry-fields"
      :tabindex="stop ? undefined : -1"
      :title="S.fieldsOf(title)"
      :aria-label="S.fieldsOf(title)"
      :data-testid="`set-entry-fields:${item.path}`"
      @click.stop="emit('fields', $event)"
    >✎</button>
    <div v-if="full && chips.length" class="sets-card-values sets-card-read"><SetChips :chips="chips" /></div>
  </li>
</template>
