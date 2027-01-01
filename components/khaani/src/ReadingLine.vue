<script setup lang="ts">
// The Reading line's page (0606): a new reading response, found in the project's library as it is typed; the line's
// next steps (a few); each kind's own page and ＋; then every reading response, the favorites (1033) and then the latest first, each with what it
// reads (an item of the library by its authors, year and title; said where it reads nothing yet) and the literature
// memos discussing it, ＋ one where none does; and the literature memos discussing no reading response, apart.
import { computed } from 'vue';
import KindHead from './KindHead.vue';
import QuickReading from './QuickReading.vue';
import StepList from './StepList.vue';
import WrittenEntry from './WrittenEntry.vue';
import { favoritesFirst, KIND, latestFirst, LINES, pairsOf, stepsOf, type KhaaniDocument } from './method.js';
import type { ProjectView } from './project.js';
import { S } from './strings.js';

const props = defineProps<{ p: ProjectView; matches: (d: KhaaniDocument) => boolean; matchesWith: (d: KhaaniDocument) => boolean; filtered: boolean }>();
const p = props.p;
const line = LINES.find((l) => l.id === 'reading')!;
const steps = computed(() => stepsOf(p.everyStep.value, p.kindOf, line.kinds));
const responses = computed(() => favoritesFirst(latestFirst(p.ofKind('reading-response').filter(props.matchesWith))));
/** What one reads, and that it is not in the project's library, where it is an item of another (1155). */
function reads(d: KhaaniDocument): string {
  if (!d.source) return S.noSource;
  const label = p.sourceLabel(d.source);
  const outside = p.outsideOf(d.source);
  return outside ? `${label} · ${S.sourceOutside(outside)}` : label;
}
const loose = computed(() => favoritesFirst(pairsOf(p.documents.value, line).loose.filter(props.matches)));
</script>

<template>
  <section class="khaani-quick"><QuickReading :p="p" /></section>
  <StepList :p="p" :steps="steps" />
  <div class="khaani-kind-links">
    <div class="khaani-kind"><KindHead :p="p" kind="reading-response" link /></div>
    <div class="khaani-kind"><KindHead :p="p" kind="literature-memo" link /></div>
  </div>
  <section class="khaani-line" data-line="reading">
    <p v-if="!responses.length" class="khaani-muted">{{ filtered ? S.noMatch : S.none(KIND['reading-response'].many) }}</p>
    <ul v-else class="khaani-items">
      <WrittenEntry v-for="d in responses" :key="d.path" :p="p" :d="d" kind="literature-memo" :meta="reads(d)" :warn="!d.source || !!p.outsideOf(d.source)" write />
    </ul>
  </section>
  <section v-if="loose.length" class="khaani-kind" data-kind="literature-memo">
    <h4>{{ S.loose(KIND['literature-memo'].many, KIND['reading-response'].one) }} <span class="khaani-count">{{ loose.length }}</span></h4>
    <ul class="khaani-items"><WrittenEntry v-for="d in loose" :key="d.path" :p="p" :d="d" kind="literature-memo" /></ul>
  </section>
</template>
