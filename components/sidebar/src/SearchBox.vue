<script setup lang="ts">
// Search's field (0156): the magnifier, the placeholder, its keys while nothing is typed, × once something is. Drawn in
// the bar above Search's view (0190), or built in above a notes workspace's files (0877). What is typed is the layout's
// (`v-model`), which tells the search of it; the layout puts the cursor in it through what this exposes.
import { useTemplateRef } from 'vue';
import type { PageContext } from '@kuraa-writer/page-kit';
import { S } from './strings.js';

defineProps<{ ctx: PageContext; search: { placeholder: string; hint?: string; keys?: string } }>();
const query = defineModel<string>({ required: true });
const emit = defineEmits<{ escape: []; down: [e: KeyboardEvent]; enter: [] }>();
const input = useTemplateRef<HTMLInputElement>('input');
function clear() {
  query.value = '';
  input.value?.focus();
}
defineExpose({
  focus: () => input.value?.focus(),
  select: () => input.value?.select(),
  /** The cursor put at `at`, the field focused. */
  caretTo: (at: number) => {
    const el = input.value;
    if (!el) return;
    el.focus();
    el.setSelectionRange(at, at);
  },
  /** Where the cursor is; null where the field is not drawn. */
  caret: (): number | null => input.value?.selectionStart ?? null,
});
</script>

<template>
  <label class="sidebar-search" :title="search.hint">
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M11.5 7a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0zM10.5 10.5 14 14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" /></svg>
    <input
      ref="input"
      v-model="query"
      type="search"
      :placeholder="search.placeholder"
      :aria-label="search.placeholder"
      :aria-keyshortcuts="search.keys ? ctx.keyLabel(search.keys) : undefined"
      spellcheck="false"
      autocomplete="off"
      data-testid="search-input"
      @keydown.esc.prevent="emit('escape')"
      @keydown.down="emit('down', $event)"
      @keydown.enter="$event.isComposing || emit('enter')"
    >
    <kbd v-if="search.keys && !query" aria-hidden="true">{{ ctx.keyLabel(search.keys) }}</kbd>
    <button v-if="query" type="button" class="sidebar-search-clear" :title="S.clearSearch" :aria-label="S.clearSearch" data-testid="search-clear" @click="clear">
      <svg viewBox="0 0 10 10" width="9" height="9" aria-hidden="true"><path d="M2 2l6 6M8 2 2 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" /></svg>
    </button>
  </label>
</template>
