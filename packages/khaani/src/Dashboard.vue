<script setup lang="ts">
// A Khaani project's dashboard (0570): quick start at the top (a new observation by its title; under it a new reading response, from an item of the person's library where one is chosen), under them its observations on a calendar (0604), then the project in figures (its words, written today and this week, days written in a
// row, its codes; its words over time and by kind: ./figures.ts), a few next steps, at the top, each with what does it (a nudge, not all there is
// to do); then the method's three lines of work side by side (Field, Reading, Concepts), each a kind and what is written
// from it, its heading the line's own page; each kind's latest three documents as cards, and how many more, on the
// kind's own page; then the project's documents of no kind yet, each given one here. Step 2: the project's codes
// (Coding's `coding.codebook`) where the Concepts line begins. Kinds copied from another field (an import's), each of its
// values given a kind, for the documents of no kind yet.
import { computed, ref } from 'vue';
import { openIn, type FolderTabFrame, type PageContext } from '@kuraa-writer/page-kit';
import CodesBlock from './CodesBlock.vue';
import DocCard from './DocCard.vue';
import FigureTiles from './FigureTiles.vue';
import KindHead from './KindHead.vue';
import ObservationCalendar from './ObservationCalendar.vue';
import QuickObservation from './QuickObservation.vue';
import QuickReading from './QuickReading.vue';
import StepList from './StepList.vue';
import WordsChart from './WordsChart.vue';
import { useFigures } from './figures.js';
import { guessKind, KIND, KINDS, kindFields, kindFrom, latestFirst, LINES, type Kind, type KindsFrom } from './method.js';
import { useProject } from './project.js';
import { COPY_KINDS } from './routes.js';
import { makeProject } from './store.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext; tab: FolderTabFrame }>();
const { ctx, tab } = props;
const nav = tab.navigation;
const folder = tab.folder();
const p = useProject(ctx, folder, nav);
const { data } = p;
const figures = useFigures(ctx, p);
const views = computed(() => tab.folderViews());

/** The Graph component's view of documents and their links (0572), by its key. */
const GRAPH_VIEW = 'graph:links';
/** A kind's latest documents shown on the dashboard; the rest on its own page. */
const LATEST = 3;
const latest = (k: Kind) => latestFirst(p.ofKind(k)).slice(0, LATEST);
const more = (k: Kind) => Math.max(0, p.ofKind(k).length - LATEST);

// Kinds copied from another field: the field chosen (the project's, where it said one, else the likeliest), each of its
// values given the kind it seems to name, or the project's file said.
const copying = ref(false);
const copyField = ref('');
const copyValues = ref<Record<string, Kind | ''>>({});
const offered = computed(() => kindFields(data.value?.unkinded ?? []));
function pickField(field: string) {
  copyField.value = field;
  const saved = data.value?.project?.kindsFrom;
  const values = offered.value.find((o) => o.field === field)?.values ?? [];
  copyValues.value = Object.fromEntries(values.map((v) => [v.value, (saved?.field === field ? saved.values[v.value] : undefined) ?? guessKind(v.value) ?? '']));
}
function startCopy() {
  const saved = data.value?.project?.kindsFrom;
  pickField(saved && offered.value.some((o) => o.field === saved.field) ? saved.field : (offered.value[0]?.field ?? ''));
  copying.value = true;
}
const chosen = computed((): KindsFrom => ({ field: copyField.value, values: Object.fromEntries(Object.entries(copyValues.value).filter(([, k]) => k)) as Record<string, Kind> }));
const copyCount = computed(() => (data.value?.unkinded ?? []).filter((u) => kindFrom(u.fields, chosen.value)).length);
async function copyKinds(from: KindsFrom) {
  try {
    const r = await ctx.route(COPY_KINDS, { body: { folder, from } });
    copying.value = false;
    ctx.notify(S.copied(r.copied, from.field));
    void p.load();
  } catch (e) {
    ctx.notify(ctx.explain(e).text, 'warn');
  }
}
/**
 * The project as a graph (0572 §1c): its folder, chosen alone, in the Graph view, as files chosen together are shown,
 * since a project's only folder view is its dashboard. Where the Graph component is off, said so.
 */
function showGraph(e: MouseEvent) {
  if (!nav.showFiles([`${folder}/`], GRAPH_VIEW, { in: openIn(e) })) ctx.notify(S.graphOff, 'warn');
}
/** The copy step done: kinds copied as the project's file says. */
function copySaved() {
  const saved = data.value?.project?.kindsFrom;
  if (saved) void copyKinds(saved);
}
</script>

<template>
  <div class="khaani-view" data-testid="khaani-dashboard">
    <header class="khaani-head">
      <h2>{{ p.name }}</h2>
      <span v-if="data?.project" class="khaani-summary">{{ S.documents(data.documents.length) }}</span>
      <button v-if="data?.project" type="button" class="khaani-graph" data-testid="khaani-graph" :title="S.graphHelp" @click="showGraph">{{ S.graph }}</button>
      <div v-if="views.length > 1" class="khaani-views" role="group">
        <button v-for="v in views" :key="v.key" type="button" :aria-pressed="v.key === tab.viewKey()" @click="v.key !== tab.viewKey() && nav.showFolder(folder, v.key)">{{ v.label }}</button>
      </div>
    </header>

    <p v-if="!data" class="khaani-muted">{{ S.loading }}</p>
    <p v-else-if="!data.project" class="khaani-muted">
      {{ S.notProject }} <button type="button" class="khaani-link" @click="makeProject(ctx, folder)">{{ S.makeHere }}</button>
    </p>

    <template v-else>
      <FigureTiles :p="p" :f="figures" />
      <section class="khaani-quick" data-testid="khaani-quick">
        <QuickObservation :p="p" />
        <QuickReading :p="p" />
      </section>
      <ObservationCalendar :p="p" />
      <StepList :p="p" :steps="p.everyStep.value" :copy="copySaved" />
      <WordsChart :f="figures" />

      <div class="khaani-lines">
        <section v-for="line in LINES" :key="line.id" class="khaani-line" :data-line="line.id">
          <h3><button type="button" class="khaani-head-link" :title="S.showLine(line.label)" :data-testid="`khaani-show-line:${line.id}`" @click="p.showLine(line.id, $event)">{{ line.label }}</button></h3>
          <CodesBlock v-if="line.id === 'concepts'" :p="p" />
          <div v-for="k in line.kinds" :key="k" class="khaani-kind" :data-testid="`khaani-kind:${k}`">
            <KindHead :p="p" :kind="k" link />
            <p v-if="!p.ofKind(k).length" class="khaani-muted">{{ S.none(KIND[k].many) }}</p>
            <ul class="khaani-cards">
              <DocCard v-for="d in latest(k)" :key="d.path" :p="p" :d="d" />
            </ul>
            <button v-if="more(k)" type="button" class="khaani-link khaani-more" :data-testid="`khaani-more:${k}`" @click="p.showKind(k, $event)">{{ S.more(more(k)) }}</button>
          </div>
        </section>
      </div>

      <section v-if="data.unkinded.length" class="khaani-unkinded" data-testid="khaani-unkinded">
        <h3>{{ S.unkinded }} <span class="khaani-count">{{ data.unkinded.length }}</span></h3>
        <p class="khaani-muted">{{ S.unkindedAbout }}</p>
        <div v-if="copying" class="khaani-copy" data-testid="khaani-copy">
          <label class="khaani-copy-field">
            {{ S.copyField }}
            <select class="khaani-kind-choice" :value="copyField" data-testid="khaani-copy-field" @change="pickField(($event.target as HTMLSelectElement).value)">
              <option v-for="o in offered" :key="o.field" :value="o.field">{{ S.fieldOption(o.field, o.documents) }}</option>
            </select>
          </label>
          <table class="khaani-copy-values">
            <thead><tr><th>{{ S.valueHead }}</th><th>{{ S.kindHead }}</th></tr></thead>
            <tbody>
              <tr v-for="v in offered.find((o) => o.field === copyField)?.values ?? []" :key="v.value">
                <td>{{ v.value }} <span class="khaani-count">{{ v.documents }}</span></td>
                <td>
                  <select v-model="copyValues[v.value]" class="khaani-kind-choice" :aria-label="S.kindOf(v.value)" :data-testid="`khaani-copy-value:${v.value}`">
                    <option value="">{{ S.noKind }}</option>
                    <option v-for="k in KINDS" :key="k" :value="k">{{ KIND[k].one }}</option>
                  </select>
                </td>
              </tr>
            </tbody>
          </table>
          <div class="khaani-copy-do">
            <button type="button" class="khaani-step-do" :disabled="!copyCount" data-testid="khaani-copy-go" @click="copyKinds(chosen)">{{ S.copyInto(copyCount) }}</button>
            <button type="button" class="khaani-link" @click="copying = false">{{ S.cancel }}</button>
          </div>
        </div>
        <button v-else-if="offered.length" type="button" class="khaani-link" data-testid="khaani-copy-start" @click="startCopy">{{ S.copyFrom }}</button>
        <ul>
          <li v-for="u in data.unkinded" :key="u.path">
            <button type="button" class="khaani-link" @click="p.open(u.path, $event)">{{ u.title }}</button>
            <select class="khaani-kind-choice" :aria-label="S.chooseKind" @change="p.setKind(u.path, ($event.target as HTMLSelectElement).value)">
              <option value="">{{ S.chooseKind }}</option>
              <option v-for="k in KINDS" :key="k" :value="k">{{ KIND[k].one }}</option>
            </select>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>
