<script setup lang="ts">
// A kind's own page (0570): every document of the kind in the project, a row each (the project's favorites first, 1033; latest first, or by title), with
// what it was written from, what it says of its kind (what a reading response reads, a concept map's code and sections,
// a theory memo's argument), what has been written from it, and when it last changed; its next steps (a few); ＋ a new
// one. What the method says the kind is, at the top: the page a student comes to, to write one. Observations not
// dated, where another of their fields says when (0602: an import's `created-time`): dated from it, all at once.
import { computed, ref } from 'vue';
import type { PageContext, PageTabFrame } from '@kuraa-writer/page-kit';
import FavoriteStar from './FavoriteStar.vue';
import KindHead from './KindHead.vue';
import PageHead from './PageHead.vue';
import StepList from './StepList.vue';
import { dateFields, favoritesFirst, isKind, KIND, KINDS, latestFirst, lineOf, mapCode, stepsOf, type KhaaniDocument } from './method.js';
import { useProject } from './project.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext; tab: PageTabFrame }>();
const arg = (props.tab.arg() ?? {}) as { folder?: unknown; kind?: unknown };
const folder = typeof arg.folder === 'string' ? arg.folder : '';
const kind = isKind(arg.kind) ? arg.kind : 'observation';
const line = lineOf(kind);
const p = useProject(props.ctx, folder, props.tab.navigation);
const { data } = p;

/** Whether documents of this kind are written from another's, and whether another's are written from these. */
const fromKind = KIND[kind].from;
const writtenKind = KINDS.find((k) => KIND[k].from === kind) ?? null;

const filter = ref('');
const order = ref<'latest' | 'title'>('latest');
const rows = computed(() => {
  const f = filter.value.trim().toLowerCase();
  const list = p.ofKind(kind).filter((d) => !f || d.title.toLowerCase().includes(f) || (d.argument ?? '').toLowerCase().includes(f) || (d.source ?? '').toLowerCase().includes(f));
  return favoritesFirst(order.value === 'latest' ? latestFirst(list) : list);
});
const steps = computed(() => stepsOf(p.everyStep.value, p.kindOf, [kind]));
const writtenOf = (d: KhaaniDocument) => d.written.filter((w) => p.kindOf(w) === writtenKind);
/** Whether any of them names a day in its header (an observation's `date`, an import's `created`): shown, beside when it last changed. */
const anyDated = computed(() => rows.value.some((d) => d.dated));
/** Observations not dated, and the fields that could date them (the likeliest first), the one chosen. */
const undated = computed(() => (kind === 'observation' ? p.ofKind(kind).filter((d) => !d.dated) : []));
const offeredDates = computed(() => dateFields(undated.value));
const chosenDate = ref('');
const dateField = computed(() => (offeredDates.value.some((o) => o.field === chosenDate.value) ? chosenDate.value : (offeredDates.value[0]?.field ?? '')));
const dateCount = computed(() => offeredDates.value.find((o) => o.field === dateField.value)?.documents ?? 0);
/** When it last changed, as a day (its history's). */
const when = (d: KhaaniDocument) => (d.changed ? new Date(d.changed).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '');
</script>

<template>
  <div class="khaani-view khaani-page" data-testid="khaani-kind-page" :data-kind="kind">
    <PageHead v-model:filter="filter" :p="p" :line="line" :kind="kind" />
    <p v-if="!data" class="khaani-muted">{{ S.loading }}</p>
    <p v-else-if="!data.project" class="khaani-muted">{{ S.notProject }}</p>
    <template v-else>
      <StepList :p="p" :steps="steps" />
      <div v-if="offeredDates.length" class="khaani-copy khaani-dates" data-testid="khaani-dates">
        <span>{{ S.undated(undated.length) }}</span>
        <label class="khaani-copy-field">
          {{ S.dateFrom }}
          <select class="khaani-kind-choice" :value="dateField" data-testid="khaani-dates-field" @change="chosenDate = ($event.target as HTMLSelectElement).value">
            <option v-for="o in offeredDates" :key="o.field" :value="o.field">{{ S.dateOption(o.field, o.documents) }}</option>
          </select>
        </label>
        <button type="button" class="khaani-step-do" :disabled="!dateCount || !!p.busy.value" data-testid="khaani-dates-go" @click="p.takeDates(dateField)">{{ S.dateInto(dateCount) }}</button>
      </div>
      <section class="khaani-kind" :data-kind="kind">
        <div class="khaani-table-head">
          <KindHead :p="p" :kind="kind" />
          <label class="khaani-order">
            {{ S.order }}
            <select v-model="order" class="khaani-kind-choice" data-testid="khaani-order">
              <option value="latest">{{ S.orderLatest }}</option>
              <option value="title">{{ S.orderTitle }}</option>
            </select>
          </label>
        </div>
        <p v-if="!rows.length" class="khaani-muted">{{ filter ? S.noMatch : S.none(KIND[kind].many) }}</p>
        <table v-else class="khaani-table" data-testid="khaani-kind-table">
          <thead>
            <tr>
              <th>{{ S.titleHead }}</th>
              <th v-if="fromKind">{{ S.from }}</th>
              <th v-if="kind === 'reading-response'">{{ S.source }}</th>
              <th v-if="kind === 'theory-memo'">{{ S.argument }}</th>
              <th v-if="kind === 'concept-map'">{{ S.code }}</th>
              <th v-if="kind === 'concept-map'">{{ S.sections }}</th>
              <th v-if="writtenKind">{{ KIND[writtenKind].many }}</th>
              <th class="khaani-num">{{ S.wordsHead }}</th>
              <th v-if="anyDated" class="khaani-when">{{ S.datedHead }}</th>
              <th class="khaani-when">{{ S.changedHead }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="d in rows" :key="d.path" :data-kind="kind">
              <td><button type="button" class="khaani-card-title" :title="S.open(d.title)" @click="p.open(d.path, $event)">{{ d.title }}</button><FavoriteStar :p="p" :d="d" /></td>
              <td v-if="fromKind">
                <template v-for="(f, i) in d.from" :key="f"><template v-if="i">, </template><button type="button" class="khaani-link" @click="p.open(f, $event)">{{ p.titleOf(f) }}</button></template>
                <span v-if="d.fromMissing" class="khaani-warn"> {{ S.fromMissing(d.fromMissing) }}</span>
              </td>
              <td v-if="kind === 'reading-response'" :class="{ 'khaani-muted': !d.source }">{{ d.source ? p.sourceLabel(d.source) : S.noSource }}</td>
              <td v-if="kind === 'theory-memo'">{{ d.argument ? `“${d.argument}”` : '' }}</td>
              <td v-if="kind === 'concept-map'">{{ mapCode(d, p.codes.value)?.label ?? d.code ?? '' }}</td>
              <td v-if="kind === 'concept-map'" class="khaani-meta">{{ p.mapLine(d) }}</td>
              <td v-if="writtenKind">
                <template v-for="(w, i) in writtenOf(d)" :key="w"><template v-if="i">, </template><button type="button" class="khaani-link" @click="p.open(w, $event)">{{ p.titleOf(w) }}</button></template>
              </td>
              <td class="khaani-num khaani-meta">{{ d.words?.toLocaleString() ?? '' }}</td>
              <td v-if="anyDated" class="khaani-when khaani-meta">{{ d.dated ?? '' }}</td>
              <td class="khaani-when khaani-meta">{{ when(d) }}</td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>
  </div>
</template>
