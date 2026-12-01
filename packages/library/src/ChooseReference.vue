<script setup lang="ts">
// Which reference a PDF is (0215: asked the first time it is quoted, where neither a link nor its name says): an
// entry of the workspace's bibliography, or an item of one of your libraries (cited into the bibliography as it is
// quoted). Typed words narrow the bibliography's entries at once and search the libraries a moment after.
import { computed, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import type { ReferenceListItem } from '@kuraa/feature-kit/client';
import type { BibliographyEntry, SourceLink } from './index.js';
import { S } from './strings.js';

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
  <div class="choose-reference" data-testid="choose-reference" @keydown.esc.stop="emit('cancel')">
    <h3>{{ S.chooseTitle }}</h3>
    <p class="muted">{{ S.chooseAbout(file) }}</p>
    <input ref="field" v-model="text" type="search" :placeholder="S.choosePlaceholder" :aria-label="S.choosePlaceholder" data-testid="choose-reference-text">
    <ul class="choose-reference-list">
      <li v-for="e in shown" :key="e.key">
        <button type="button" :data-testid="`choose-reference:${e.key}`" @click="emit('chosen', { key: e.key })">
          <span class="choose-reference-title">{{ e.title || e.key }}</span>
          <span class="muted">{{ byline(e.authors, e.year) }} · @{{ e.key }}</span>
        </button>
      </li>
    </ul>
    <p v-if="!shown.length && !text.trim()" class="muted">{{ S.chooseNone }}</p>
    <template v-if="found.length || searching">
      <h4>{{ S.chooseFromLibraries }}</h4>
      <p v-if="searching && !found.length" class="muted">{{ S.loading }}</p>
      <ul class="choose-reference-list">
        <li v-for="i in found" :key="i.id">
          <button type="button" :data-testid="`choose-library:${i.id}`" @click="emit('chosen', { id: i.id })">
            <span class="choose-reference-title">{{ i.title }}</span>
            <span class="muted">{{ byline(i.authors, i.year) }}</span>
          </button>
        </li>
      </ul>
    </template>
    <div class="choose-reference-actions">
      <button type="button" data-testid="choose-reference-cancel" @click="emit('cancel')">{{ S.cancel }}</button>
    </div>
  </div>
</template>

<style>
.library-dialog { border: 1px solid var(--border); border-radius: var(--r-10); background: var(--surface); color: var(--text); padding: var(--sp-16); box-shadow: 0 8px 30px rgb(0 0 0 / 0.2); }
.library-dialog::backdrop { background: rgb(0 0 0 / 0.25); }
.choose-reference { width: min(520px, 90vw); max-height: 70vh; display: flex; flex-direction: column; gap: var(--sp-8); }
.choose-reference h3 { margin: 0; font-size: var(--fs-15); }
.choose-reference h4 { margin: 6px 0 0; font-size: var(--fs-12); color: var(--muted); }
.choose-reference p { margin: 0; font-size: var(--fs-12); }
.choose-reference input { width: 100%; box-sizing: border-box; }
.choose-reference-list { list-style: none; margin: 0; padding: 0; overflow: auto; }
.choose-reference-list button { all: unset; box-sizing: border-box; width: 100%; display: flex; flex-direction: column; gap: var(--sp-2); padding: var(--sp-6) var(--sp-8); border-radius: var(--r-6); cursor: pointer; font-size: var(--fs-13); }
.choose-reference-list button:hover, .choose-reference-list button:focus-visible { background: var(--accent-soft); }
.choose-reference-title { font-weight: 600; }
.choose-reference-actions { display: flex; justify-content: flex-end; }
</style>
