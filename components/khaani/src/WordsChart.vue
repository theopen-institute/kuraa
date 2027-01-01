<script setup lang="ts">
// A project's words over time (1149), opened from the number of its words: how many were written each day, thirty days
// at a time, a bar for each. A day pointed at or tapped says its number in the line over the bars, which says the
// whole stretch's otherwise.
import { computed, ref } from 'vue';
import { addDays } from '@kuraa-writer/feature-kit';
import type { Figures } from './figures.js';
import { S } from './strings.js';
import { spokenDay, wordsByDay } from './words.js';

const props = defineProps<{ f: Figures }>();
const DAYS = 30;
/** How many stretches back from today is shown. */
const back = ref(0);
const all = computed(() => props.f.words.value?.days ?? []);
const last = computed(() => addDays(props.f.today.value, -back.value * DAYS));
const days = computed(() => wordsByDay(all.value, last.value, DAYS));
const most = computed(() => Math.max(1, ...days.value.map((d) => d.words)));
const earlier = computed(() => all.value.some((d) => d.added > 0 && d.date < days.value[0]!.date));
const pointed = ref<string | null>(null);
const said = (day: string) => spokenDay(day, props.f.today.value);
const line = computed(() => {
  const at = days.value.find((d) => d.date === pointed.value);
  if (at) return S.wordsOn(said(at.date), at.words);
  return S.wordsOver(said(days.value[0]!.date), said(last.value), days.value.reduce((n, d) => n + d.words, 0));
});
function go(by: 1 | -1) {
  back.value = Math.max(0, back.value + by);
  pointed.value = null;
}
</script>

<template>
  <section class="khaani-words" :aria-label="S.wordsEachDay" data-testid="khaani-words">
    <div class="khaani-words-head">
      <div class="khaani-calendar-nav">
        <button type="button" :aria-label="S.wordsBack" :disabled="!earlier" data-testid="khaani-words-back" @click="go(1)">‹</button>
        <button type="button" :aria-label="S.wordsOn30" :disabled="!back" data-testid="khaani-words-on" @click="go(-1)">›</button>
      </div>
      <span data-testid="khaani-words-line">{{ line }}</span>
    </div>
    <div class="khaani-words-plot">
      <span class="khaani-words-most" aria-hidden="true">{{ most.toLocaleString() }}</span>
      <ol @pointerleave="pointed = null">
        <li v-for="d in days" :key="d.date" :class="{ 'khaani-words-pointed': d.date === pointed }" :aria-label="S.wordsOn(said(d.date), d.words)" :data-testid="`khaani-words:${d.date}`" @pointerenter="pointed = d.date" @click="pointed = d.date">
          <span v-if="d.words" class="khaani-words-bar" :style="{ height: `${(d.words / most) * 100}%` }" />
        </li>
      </ol>
    </div>
  </section>
</template>
