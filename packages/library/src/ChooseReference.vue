<script setup lang="ts">
// Which reference a PDF is (0215: asked the first time it is quoted, where neither a link nor its name says): an
// entry of the workspace's bibliography, or an item of one of your libraries (cited into the bibliography as it is
// quoted). Typed words narrow the bibliography's entries at once and search the libraries a moment after.
import { computed, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue';

import type { BibliographyEntry, SourceLink } from './index.js';
import { S } from './strings.js';
import type { ReferenceListItem } from './contract.js';

const props = defineProps<{
  file: string;
  entries: () => Promise<BibliographyEntry[]>;
  search: (text: string) => Promise<ReferenceListItem[]>;
}>();
const emit = defineEmits<{ chosen: [link: SourceLink]; cancel: [] }>();

const field = useTemplateRef<HTMLInputElement>('field');
const text = ref('');
const all = shallowRef<BibliographyEntry[]>([]);
const found = shallowRef<ReferenceListItem[]>([]);
const searching = ref(false);

const words = (s: string) => s.toLowerCase().split(/\s+/).filter(Boolean);
const shown = computed(() => {
  const want = words(text.value);
  const fits = (e: BibliographyEntry) => {
    const hay = `${e.key} ${e.title} ${e.authors.join(' ')} ${e.year}`.toLowerCase();
    return want.every((w) => hay.includes(w));
  };
  return all.value.filter(fits).slice(0, 30);
});

let timer: ReturnType<typeof setTimeout> | undefined;
let asked = 0;
watch(text, (t) => {
  clearTimeout(timer);
  found.value = [];
  if (t.trim().length < 3) return;
  const mine = ++asked;
  timer = setTimeout(() => {
    searching.value = true;
    void props.search(t.trim()).then((items) => {
      if (mine === asked) found.value = items.filter((i) => !i.key || !all.value.some((e) => e.key === i.key));
    }, () => undefined).finally(() => {
      if (mine === asked) searching.value = false;
    });
  }, 300);
});

onMounted(async () => {
  field.value?.focus();
  all.value = await props.entries().catch(() => []);
});

const byline = (authors: string[], year: string) => [authors.slice(0, 2).join(', ') + (authors.length > 2 ? ' et al.' : ''), year].filter(Boolean).join(', ');
</script>

<template>
  <div class="library-choose-reference" data-testid="choose-reference" @keydown.esc.stop="emit('cancel')">
    <h3>{{ S.chooseTitle }}</h3>
    <p class="muted">{{ S.chooseAbout(file) }}</p>
    <input ref="field" v-model="text" type="search" :placeholder="S.choosePlaceholder" :aria-label="S.choosePlaceholder" data-testid="choose-reference-text">
    <ul class="library-choose-reference-list">
      <li v-for="e in shown" :key="e.key">
        <button type="button" :data-testid="`choose-reference:${e.key}`" @click="emit('chosen', { key: e.key })">
          <span class="library-choose-reference-title">{{ e.title || e.key }}</span>
          <span class="muted">{{ byline(e.authors, e.year) }} · @{{ e.key }}</span>
        </button>
      </li>
    </ul>
    <p v-if="!shown.length && !text.trim()" class="muted">{{ S.chooseNone }}</p>
    <template v-if="found.length || searching">
      <h4>{{ S.chooseFromLibraries }}</h4>
      <p v-if="searching && !found.length" class="muted">{{ S.loading }}</p>
      <ul class="library-choose-reference-list">
        <li v-for="i in found" :key="i.id">
          <button type="button" :data-testid="`choose-library:${i.id}`" @click="emit('chosen', { id: i.id })">
            <span class="library-choose-reference-title">{{ i.title }}</span>
            <span class="muted">{{ byline(i.authors, i.year) }}</span>
          </button>
        </li>
      </ul>
    </template>
    <div class="library-choose-reference-actions">
      <button type="button" data-testid="choose-reference-cancel" @click="emit('cancel')">{{ S.cancel }}</button>
    </div>
  </div>
</template>

