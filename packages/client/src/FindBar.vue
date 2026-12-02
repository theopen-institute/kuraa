<script setup lang="ts">
// The find bar (⌘F): find in the document, the next and previous match, how
// many there are, case, and replacing one or all. Replacing is ordinary editing.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue';
import type { EditorView } from 'prosemirror-view';
import { getSearchState } from 'prosemirror-search';
import { findCount, placeOf, putBack, replaceAll, replaceOne, setQuery, step, type Place } from './find.js';
import { keyLabel } from './keys.js';
import { S } from './strings.js';

const props = defineProps<{
  view: EditorView;
  /** Goes up with every change to the editor, so the count follows. */
  tick: number;
  /** What to look for when opened (the selected text). */
  initial: string;
  /** Goes up each time ⌘F is pressed again while open. */
  focusKey: number;
  /** The document may be changed: replacing is offered (the view's `editable` is not followed by Vue, and changes with the workspace's rules). */
  editable: boolean;
}>();
const emit = defineEmits<{ close: [] }>();

const query = ref(props.initial);
const replacement = ref('');
const caseSensitive = ref(false);
const replacing = ref(false);
const input = useTemplateRef<HTMLInputElement>('input');

const counts = computed(() => {
  void props.tick;
  return findCount(props.view.state);
});

/**
 * Where the cursor was as the bar opened: what is typed is looked for from there (the match
 * found selected, as typing goes there), and closing the bar puts the cursor back, until a
 * match is gone to or replaced (null).
 */
let origin: Place | null = placeOf(props.view);
const look = (v = props.view) => setQuery(v, query.value, caseSensitive.value, origin ? Math.min(origin.anchor, origin.head) : undefined);
watch([query, caseSensitive], () => look());
onMounted(() => {
  look();
  input.value?.select();
});
// The bar gone however it went (Source shown, not only Escape or ×): nothing is looked for, so
// nothing stays highlighted with no bar to clear it (0136). A view opened again under the bar
// (the workspace's features changed) is asked for what the bar still says.
onBeforeUnmount(() => {
  if (!props.view.isDestroyed && getSearchState(props.view.state)?.query.valid) setQuery(props.view, '', caseSensitive.value);
});
watch(() => props.view, (v) => {
  origin = placeOf(v);
  look(v);
});
watch(() => props.focusKey, () => {
  if (props.initial) query.value = props.initial;
  void nextTick(() => input.value?.select());
});

function close() {
  setQuery(props.view, '', caseSensitive.value);
  if (origin) putBack(props.view, origin);
  emit('close');
  props.view.focus();
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') {
    e.preventDefault();
    close();
  } else if (e.key === 'Enter' && (e.target as HTMLElement).dataset.role === 'find') {
    e.preventDefault();
    go(e.shiftKey ? -1 : 1);
  } else if (e.key === 'Enter' && (e.target as HTMLElement).dataset.role === 'replace') {
    e.preventDefault();
    one();
  } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'g') {
    e.preventDefault();
    go(e.shiftKey ? -1 : 1);
  }
}

/** Its buttons leave the cursor in the field being typed in, so Enter goes on finding. */
function keepFocus(e: MouseEvent) {
  if ((e.target as HTMLElement).closest('button')) e.preventDefault();
}

function go(dir: 1 | -1) {
  origin = null;
  step(props.view, dir);
}
function one() {
  origin = null;
  replaceOne(props.view, replacement.value);
}
function all() {
  origin = null;
  replaceAll(props.view, replacement.value);
}
</script>

<template>
  <div class="find-bar" role="search" :aria-label="S.find.find" data-testid="find-bar" @keydown="onKey" @mousedown="keepFocus">
    <div class="find-row">
      <input
        ref="input"
        v-model="query"
        data-role="find"
        data-testid="find-input"
        :placeholder="S.find.find"
        :aria-label="S.find.find"
        spellcheck="false"
      >
      <span class="find-count" data-testid="find-count">{{ query ? (counts.total ? S.find.of(counts.current || '–', counts.total) : S.find.none) : '' }}</span>
      <button
        type="button"
        :class="['find-case', { active: caseSensitive }]"
        :aria-pressed="caseSensitive"
        :title="S.find.matchCase"
        data-testid="find-case"
        @click="caseSensitive = !caseSensitive"
      >Aa</button>
      <button type="button" :title="`${S.find.previous} (${keyLabel('Shift-Enter')})`" :aria-label="S.find.previous" data-testid="find-previous" :disabled="!counts.total" @click="go(-1)">↑</button>
      <button type="button" :title="`${S.find.next} (${keyLabel('Enter')})`" :aria-label="S.find.next" data-testid="find-next" :disabled="!counts.total" @click="go(1)">↓</button>
      <button v-if="props.editable" type="button" :class="{ active: replacing }" :aria-pressed="replacing" data-testid="find-toggle-replace" @click="replacing = !replacing">{{ S.find.replace }}</button>
      <button type="button" :title="`${S.find.close} (${keyLabel('Escape')})`" :aria-label="S.find.close" data-testid="find-close" @click="close">✕</button>
    </div>
    <div v-if="replacing && props.editable" class="find-row">
      <input v-model="replacement" data-role="replace" data-testid="replace-input" :placeholder="S.find.replaceWith" :aria-label="S.find.replaceWith" spellcheck="false">
      <button type="button" data-testid="replace-one" :disabled="!counts.total" @click="one">{{ S.find.replace }}</button>
      <button type="button" data-testid="replace-all" :disabled="!counts.total" @click="all">{{ S.find.replaceAll }}</button>
    </div>
  </div>
</template>
