<script setup lang="ts">
// The Field line's page (0606): a new observation by its title; the line's next steps (a few, observations dated from
// another field among them); each kind's own page and ＋; the observations on a calendar (0604); then every one of them
// as the dashboard's running list has its latest, under the days they were observed, each with its field memos and ＋
// one where none is; and the field memos written from no observation, apart.
import { computed } from 'vue';
import FieldJournal from './FieldJournal.vue';
import KindHead from './KindHead.vue';
import ObservationCalendar from './ObservationCalendar.vue';
import QuickObservation from './QuickObservation.vue';
import StepList from './StepList.vue';
import WrittenEntry from './WrittenEntry.vue';
import { KIND, LINES, pairsOf, stepsOf, type KhaaniDocument } from './method.js';
import type { ProjectView } from './project.js';
import { S } from './strings.js';

const props = defineProps<{ p: ProjectView; matches: (d: KhaaniDocument) => boolean; matchesWith: (d: KhaaniDocument) => boolean; filtered: boolean }>();
const p = props.p;
const line = LINES.find((l) => l.id === 'field')!;
const steps = computed(() => [...stepsOf(p.everyStep.value, p.kindOf, line.kinds), ...p.everyStep.value.filter((s) => 'dates' in s.action)]);
const loose = computed(() => pairsOf(p.documents.value, line).loose.filter(props.matches));
const shown = computed(() => p.ofKind('observation').filter(props.matchesWith).length);
</script>

<template>
  <section class="khaani-quick"><QuickObservation :p="p" /></section>
  <StepList :p="p" :steps="steps" />
  <div class="khaani-kind-links">
    <div class="khaani-kind"><KindHead :p="p" kind="observation" link /></div>
    <div class="khaani-kind"><KindHead :p="p" kind="field-memo" link /></div>
  </div>
  <ObservationCalendar :p="p" />
  <section class="khaani-line" data-line="field">
    <h3>{{ S.byDay }}</h3>
    <p v-if="!shown" class="khaani-muted">{{ filtered ? S.noMatch : S.none(KIND.observation.many) }}</p>
    <FieldJournal v-else :p="p" :filter="matchesWith" page />
  </section>
  <section v-if="loose.length" class="khaani-kind" data-kind="field-memo">
    <h4>{{ S.loose(KIND['field-memo'].many, KIND.observation.one) }} <span class="khaani-count">{{ loose.length }}</span></h4>
    <ul class="khaani-items"><WrittenEntry v-for="d in loose" :key="d.path" :p="p" :d="d" kind="field-memo" /></ul>
  </section>
</template>
