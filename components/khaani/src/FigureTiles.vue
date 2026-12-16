<script setup lang="ts">
// A Khaani project's figures, at the top of its dashboard (0570, 0606): a row of them, each a word or two over its
// number and nothing else, unboxed: its words, those written today and this week, days written in a row, and its codes
// (where Coding is in use: pressed, their page, 0609).
import type { Figures } from './figures.js';
import type { ProjectView } from './project.js';
import { S } from './strings.js';

defineProps<{ p: ProjectView; f: Figures }>();
const fmt = (x: number) => x.toLocaleString();
</script>

<template>
  <dl class="khaani-figures" :aria-label="S.figures" data-testid="khaani-figures">
    <div class="khaani-figure" data-testid="khaani-figure:words">
      <dt>{{ S.totalWords }}</dt>
      <dd>{{ f.words.value ? fmt(f.words.value.total) : '…' }}</dd>
    </div>
    <div class="khaani-figure" data-testid="khaani-figure:today">
      <dt>{{ S.wordsToday }}</dt>
      <dd>{{ f.words.value ? fmt(f.writtenToday.value) : '…' }}</dd>
    </div>
    <div class="khaani-figure" data-testid="khaani-figure:week">
      <dt>{{ S.wordsThisWeek }}</dt>
      <dd>{{ f.words.value ? fmt(f.writtenThisWeek.value) : '…' }}</dd>
    </div>
    <div class="khaani-figure" data-testid="khaani-figure:row">
      <dt>{{ S.inARow }}</dt>
      <dd>{{ f.words.value ? fmt(f.inARow.value) : '…' }}</dd>
    </div>
    <div v-if="p.codebook" class="khaani-figure" data-testid="khaani-figure:codes">
      <dt>{{ S.codesTile }}</dt>
      <dd><button v-if="p.root.value" type="button" class="khaani-link khaani-figure-link" :title="S.manageCodesAbout" @click="p.showCodes($event)">{{ f.codes.value === null ? '–' : fmt(f.codes.value) }}</button><template v-else>{{ f.codes.value === null ? '–' : fmt(f.codes.value) }}</template></dd>
    </div>
  </dl>
</template>
