<script setup lang="ts">
// The find bar (⌘F): find in the document, or in all shown as one text with it (1113), the next and previous match, how
// many there are, case, and replacing one or all. Replacing is ordinary editing.
// Drawn over its editor's top right, in the shell's frame there (a surface in the over-editor layer: 0313, 0417 §2,
// which closes it on Escape and gives focus back to the editor), in the page's colours and sizes (its variables).
import { computed, nextTick, onMounted, ref, useTemplateRef, watch } from 'vue';
import type { Finder } from './finder.js';
import { S, SAID } from './strings.js';

const props = defineProps<{
  /** What finds: in the document, or in all shown as one text with it. */
  finder: Finder;
  /** Goes up with every change to their editors, so the count follows. */
  tick: number;
  /** What to look for when opened (the selected text). */
  initial: string;
  /** Goes up each time ⌘F is pressed again while open. */
  focusKey: number;
  /** Every match replaced, asked about first where that is in several documents. */
  replaceAll: (replacement: string) => Promise<void>;
}>();
const emit = defineEmits<{ close: [] }>();

const query = ref(props.initial);
const replacement = ref('');
const caseSensitive = ref(false);
const replacing = ref(false);
/** All being replaced, document after document. */
const busy = ref(false);
const input = useTemplateRef<HTMLInputElement>('input');

const counts = computed(() => {
  void props.tick;
  return props.finder.count();
});
/** Something may be changed: replacing is offered (an editor's `editable` is not followed by Vue, and changes with the workspace's rules). */
const editable = computed(() => {
  void props.tick;
  return props.finder.mayReplace();
});

const look = () => props.finder.look(query.value, caseSensitive.value);
watch([query, caseSensitive], look);
onMounted(() => {
  look();
  input.value?.select();
});
watch(() => props.focusKey, () => {
  if (props.initial) query.value = props.initial;
  void nextTick(() => input.value?.select());
});

function onKey(e: KeyboardEvent) {
  if (e.key === 'Enter' && (e.target as HTMLElement).dataset.role === 'find') {
    e.preventDefault();
    go(e.shiftKey ? -1 : 1);
  } else if (e.key === 'Enter' && (e.target as HTMLElement).dataset.role === 'replace') {
    e.preventDefault();
    one();
  } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'g') {
    e.preventDefault();
    go(e.shiftKey ? -1 : 1);
  } else if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'f') {
    // ⌘F again, in the bar: what is typed selected, to type over (not the browser's own find).
    e.preventDefault();
    e.stopPropagation();
    input.value?.select();
  }
}

/** Its buttons leave the cursor in the field being typed in, so Enter goes on finding. */
function keepFocus(e: MouseEvent) {
  if ((e.target as HTMLElement).closest('button')) e.preventDefault();
}

const go = (dir: 1 | -1) => void props.finder.step(dir);
const one = () => void props.finder.replaceOne(replacement.value);
async function all() {
  busy.value = true;
  try {
    await props.replaceAll(replacement.value);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="find-bar" data-testid="find-bar" @keydown="onKey" @mousedown="keepFocus">
    <div class="find-row">
      <input
        ref="input"
        v-model="query"
        data-role="find"
        data-testid="find-input"
        :placeholder="S.find"
        :aria-label="S.find"
        spellcheck="false"
      >
      <span class="find-count" data-testid="find-count">{{ query ? (counts.total ? S.of(counts.current || '–', counts.total) : S.none) : '' }}</span>
      <button
        type="button"
        :class="['find-case', { 'find-active': caseSensitive }]"
        :aria-pressed="caseSensitive"
        :title="S.matchCase"
        data-testid="find-case"
        @click="caseSensitive = !caseSensitive"
      >Aa</button>
      <button type="button" :title="`${S.previous} (${SAID.shiftEnter})`" :aria-label="S.previous" data-testid="find-previous" :disabled="!counts.total" @click="go(-1)">↑</button>
      <button type="button" :title="`${S.next} (${SAID.enter})`" :aria-label="S.next" data-testid="find-next" :disabled="!counts.total" @click="go(1)">↓</button>
      <button v-if="editable" type="button" :class="{ 'find-active': replacing }" :aria-pressed="replacing" data-testid="find-toggle-replace" @click="replacing = !replacing">{{ S.replace }}</button>
      <button type="button" :title="`${S.close} (${SAID.escape})`" :aria-label="S.close" data-testid="find-close" @click="emit('close')">✕</button>
    </div>
    <div v-if="replacing && editable" class="find-row">
      <input v-model="replacement" data-role="replace" data-testid="replace-input" :placeholder="S.replaceWith" :aria-label="S.replaceWith" spellcheck="false">
      <button type="button" data-testid="replace-one" :disabled="!counts.total || busy" @click="one">{{ S.replace }}</button>
      <button type="button" data-testid="replace-all" :disabled="!counts.total || busy" @click="all">{{ S.replaceAll }}</button>
    </div>
  </div>
</template>
