<script setup lang="ts">
// A merge asked first (0843): what it changes, said plainly and counted (the passages and documents that will be coded
// as the code kept, the names that will find it, the codes that move, the concept maps folded or renamed), what can be
// undone and what cannot, and beside it the way that changes nothing but where the codes sit: put under it instead.
// Merge is pressed only once what it does is known; Cancel has focus.
import { computed, onMounted, ref } from 'vue';
import type { MergeFacts } from './project.js';
import { S } from './strings.js';

const props = defineProps<{ facts: Promise<MergeFacts>; from: string[]; into: string; under: boolean; already: boolean }>();
const emit = defineEmits<{ merge: []; under: []; cancel: [] }>();

const f = ref<MergeFacts | null>(null);
const cancel = ref<HTMLButtonElement | null>(null);
onMounted(async () => {
  cancel.value?.focus();
  f.value = await props.facts;
});
const one = props.from.length === 1;

/** What happens to each concept map: folded into the kept one's, made it (the first, where the kept code has none), or left. */
const maps = computed(() => {
  const x = f.value;
  if (!x) return [];
  const out: { text: string; warn: boolean }[] = [];
  if (x.intoMaps.length > 1) {
    if (x.each.some((e) => e.maps.length)) out.push({ text: S.mergeSeveral(props.into), warn: false });
    return out;
  }
  let kept = x.intoMaps[0] ?? null;
  for (const e of x.each) {
    if (e.maps.length > 1) out.push({ text: S.mergeSeveral(e.code.label), warn: false });
    else if (e.maps.length === 1 && kept) out.push({ text: S.mergeFold(e.maps[0]!, kept), warn: true });
    else if (e.maps.length === 1) {
      out.push({ text: S.mergeBecomes(e.maps[0]!, props.into), warn: false });
      kept = props.into;
    }
  }
  return out;
});
const passages = computed(() => (f.value ? f.value.each.reduce((s, e) => s + e.passages, 0) : 0));
const documents = computed(() => (f.value ? f.value.each.reduce((s, e) => s + e.documents, 0) : 0));
</script>

<template>
  <div class="khaani-merge" data-testid="khaani-merge-ask">
    <h3 class="khaani-merge-title">{{ S.mergeTitle(from, into) }}</h3>
    <p>{{ S.mergeLead(from, into) }}</p>
    <p v-if="!f" class="khaani-muted">{{ S.mergeLoading }}</p>
    <ul v-else class="khaani-merge-list">
      <li data-testid="khaani-merge-passages">{{ S.mergePassages(passages, documents, into, one) }}</li>
      <li>{{ S.mergeFinds(from, into) }}</li>
      <li v-if="f.children.length">{{ S.mergeChildren(f.children, into) }}</li>
      <li v-for="(m, k) in maps" :key="k" :class="{ 'khaani-merge-warn': m.warn }" data-testid="khaani-merge-map">{{ m.text }}</li>
    </ul>
    <p class="khaani-muted">{{ S.mergeUndo(one) }}</p>
    <div v-if="under" class="khaani-merge-instead">
      <p>{{ S.mergeInstead(from, into) }}</p>
      <button type="button" class="khaani-step-do" data-testid="khaani-merge-under" @click="emit('under')">{{ S.mergeInsteadOk(into) }}</button>
    </div>
    <div v-else-if="already" class="khaani-merge-instead">
      <p>{{ S.mergeAlready(from, into) }}</p>
    </div>
    <div class="khaani-merge-actions">
      <button ref="cancel" type="button" class="khaani-merge-cancel" data-testid="khaani-merge-cancel" @click="emit('cancel')">{{ S.cancel }}</button>
      <button type="button" class="khaani-merge-ok" :disabled="!f" data-testid="khaani-merge-ok" @click="emit('merge')">{{ S.mergeOk }}</button>
    </div>
  </div>
</template>
