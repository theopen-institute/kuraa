<script setup lang="ts">
// The Field line as a running list (0606): the project's observations, the latest first, under the days they were
// observed, each day said as a new document's name says it ('Yesterday', 'Last Friday', 'March 3rd'), and each with the
// field memos written from it embedded; the project's favorites (1033) apart, above the days, each with its day. On the dashboard its latest few (`limit`); on the Field page every one, as the
// filter has them, an observation not dated so marked, and ＋ field memo where none is written from it.
import { computed } from 'vue';
import { dayString } from '@kuraa-writer/feature-kit';
import { journalOf, placeOf } from './calendar.js';
import WrittenEntry from './WrittenEntry.vue';
import { latestFirst, type KhaaniDocument } from './method.js';
import type { ProjectView } from './project.js';
import { S } from './strings.js';
import { spokenDay } from './words.js';

const props = defineProps<{ p: ProjectView; limit?: number; filter?: (d: KhaaniDocument) => boolean; page?: boolean }>();
/** Today, as the list was drawn: a day's words ('Yesterday') are from it. */
const today = dayString(new Date());
const shown = computed(() => {
  const docs = props.p.ofKind('observation');
  return props.filter ? docs.filter(props.filter) : docs;
});
const favorites = computed(() => latestFirst(shown.value.filter((d) => d.favorite)).slice(0, props.limit));
const days = computed(() => journalOf(shown.value.filter((d) => !d.favorite), props.limit === undefined ? undefined : props.limit - favorites.value.length));
/** The day a favorite was observed, in words, as it is under none here. */
const dayOf = (d: KhaaniDocument) => {
  const at = placeOf(d);
  return at ? spokenDay(at.day, today) : null;
};
const fullDay = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y!, m! - 1, d!).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
};
</script>

<template>
  <div class="khaani-journal" data-kind="observation" data-testid="khaani-journal">
    <section v-if="favorites.length" class="khaani-journal-day" data-testid="khaani-journal-favorites">
      <h4>{{ S.favorites }}</h4>
      <ul class="khaani-items">
        <WrittenEntry v-for="d in favorites" :key="d.path" :p="p" :d="d" kind="field-memo" :time="dayOf(d)" :undated="page && !d.dated" :meta="page ? d.location : null" :write="page" />
      </ul>
    </section>
    <section v-for="g in days" :key="g.day ?? ''" class="khaani-journal-day" :data-day="g.day">
      <h4 :title="g.day ? fullDay(g.day) : undefined">{{ g.day ? spokenDay(g.day, today) : S.noDay }}</h4>
      <ul class="khaani-items">
        <WrittenEntry v-for="x in g.entries" :key="x.doc.path" :p="p" :d="x.doc" kind="field-memo" :time="x.time" :undated="page && x.undated" :meta="page ? x.doc.location : null" :write="page" />
      </ul>
    </section>
  </div>
</template>
