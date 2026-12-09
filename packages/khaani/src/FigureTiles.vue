<script setup lang="ts">
// A Khaani project's figures in a row of tiles, at the top of its dashboard (0570): its words, those written today and
// this week, days written in a row, and its codes with their coded passages (where Coding is in use).
import { computed } from 'vue';
import type { Figures } from './figures.js';
import type { ProjectView } from './project.js';
import { S } from './strings.js';

const props = defineProps<{ p: ProjectView; f: Figures }>();
const fmt = (x: number) => x.toLocaleString();
const weekday = computed(() => {
  const [y, m, d] = props.f.week.value.split('-').map(Number);
  return new Date(y!, m! - 1, d!).toLocaleDateString(undefined, { weekday: 'long' });
});
const docs = computed(() => (props.p.data.value?.documents.length ?? 0) + (props.p.data.value?.unkinded.length ?? 0));
</script>

<template>
  <section class="khaani-tiles" :aria-label="S.figures" data-testid="khaani-figures">
    <div class="khaani-tile" data-testid="khaani-tile:words">
      <span class="khaani-tile-label">{{ S.totalWords }}</span>
      <strong class="khaani-tile-value">{{ f.words.value ? fmt(f.words.value.total) : '…' }}</strong>
      <span class="khaani-tile-about">{{ S.inDocuments(docs) }}</span>
    </div>
    <div class="khaani-tile" data-testid="khaani-tile:today">
      <span class="khaani-tile-label">{{ S.wordsToday }}</span>
      <strong class="khaani-tile-value">{{ f.words.value ? fmt(f.writtenToday.value) : '…' }}</strong>
      <span class="khaani-tile-about">{{ S.writtenTile }}</span>
    </div>
    <div class="khaani-tile" data-testid="khaani-tile:week">
      <span class="khaani-tile-label">{{ S.wordsThisWeek }}</span>
      <strong class="khaani-tile-value">{{ f.words.value ? fmt(f.writtenThisWeek.value) : '…' }}</strong>
      <span class="khaani-tile-about">{{ S.since(weekday) }}</span>
    </div>
    <div class="khaani-tile" data-testid="khaani-tile:row">
      <span class="khaani-tile-label">{{ S.inARow }}</span>
      <strong class="khaani-tile-value">{{ f.words.value ? fmt(f.inARow.value) : '…' }}</strong>
      <span class="khaani-tile-about">{{ S.inARowAbout(f.inARow.value) }}</span>
    </div>
    <div v-if="p.codebook" class="khaani-tile" data-testid="khaani-tile:codes">
      <span class="khaani-tile-label">{{ S.codesTile }}</span>
      <strong class="khaani-tile-value">{{ f.codes.value === null ? '–' : fmt(f.codes.value) }}</strong>
      <span class="khaani-tile-about">{{ f.codes.value === null ? S.noProjectCode : S.codedPassages(f.passages.value) }}</span>
    </div>
  </section>
</template>
