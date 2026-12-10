<script setup lang="ts">
// A line of work's own page (0570): Field, Reading or Concepts, whole. Its next steps (a few); then each document of its
// first kind beside what of its second was written from it (an observation and its field memos, a reading response and
// its literature memos), one written offered where none is, quietly: not every observation becomes a field memo. On
// Concepts, the project's codes first, and each concept map beside its arguments, each with the theory memos taking it
// up. Those of its second kind written from none of its first, apart. Each kind's heading its own page.
import { computed, ref } from 'vue';
import type { PageContext, PageTabFrame } from '@kuraa-writer/page-kit';
import CodesBlock from './CodesBlock.vue';
import DocCard from './DocCard.vue';
import KindHead from './KindHead.vue';
import PageHead from './PageHead.vue';
import StepList from './StepList.vue';
import { argumentsOf, isLine, KIND, LINES, makeStep, pairsOf, stepsOf, titleFrom, type KhaaniDocument, type Kind } from './method.js';
import { useProject } from './project.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext; tab: PageTabFrame }>();
const arg = (props.tab.arg() ?? {}) as { folder?: unknown; line?: unknown };
const folder = typeof arg.folder === 'string' ? arg.folder : '';
const line = LINES.find((l) => l.id === (isLine(arg.line) ? arg.line : 'field'))!;
const p = useProject(props.ctx, folder, props.tab.navigation);
const { data } = p;
const [first, second] = line.kinds;

const filter = ref('');
const matches = (d: KhaaniDocument) => !filter.value.trim() || d.title.toLowerCase().includes(filter.value.trim().toLowerCase());
const steps = computed(() => stepsOf(p.everyStep.value, p.kindOf, line.kinds));
const paired = computed(() => {
  const { pairs, loose } = pairsOf(p.documents.value, line);
  return { pairs: pairs.filter((x) => matches(x.doc) || x.written.some(matches)), loose: loose.filter(matches) };
});
/** Each concept map's arguments, each with the theory memos taking it up, and its other theory memos. */
const claimsOf = computed(() => new Map(line.id === 'concepts' ? p.ofKind('concept-map').map((m) => [m.path, argumentsOf(m, p.documents.value)]) : []));
const claims = (m: KhaaniDocument) => claimsOf.value.get(m.path) ?? { claims: [], other: [] };
/** A document of the second kind made from one of the first (an argument of a map taken up), as its step would. */
function write(from: KhaaniDocument, kind: Kind, e: MouseEvent, argument?: string) {
  const s = makeStep(p.everyStep.value, from.path, kind, argument);
  if (s) void p.run(s, e);
  else void p.make(kind, titleFrom(kind, from.title, argument), { from: from.path, argument });
}
</script>

<template>
  <div class="khaani-view khaani-page" data-testid="khaani-line-page" :data-line="line.id">
    <PageHead v-model:filter="filter" :p="p" :line="line" />
    <p v-if="!data" class="khaani-muted">{{ S.loading }}</p>
    <p v-else-if="!data.project" class="khaani-muted">{{ S.notProject }}</p>
    <template v-else>
      <StepList :p="p" :steps="steps" />
      <CodesBlock v-if="line.id === 'concepts'" :p="p" />

      <div class="khaani-pairs" :data-line="line.id">
        <div class="khaani-kind"><KindHead :p="p" :kind="first" link /></div>
        <div class="khaani-kind"><KindHead :p="p" :kind="second" link /></div>
        <p v-if="!paired.pairs.length" class="khaani-muted khaani-pair-wide">{{ filter ? S.noMatch : S.none(KIND[first].many) }}</p>
        <template v-for="x in paired.pairs" :key="x.doc.path">
          <ul class="khaani-cards"><DocCard :p="p" :d="x.doc" /></ul>
          <div v-if="line.id === 'concepts'" class="khaani-claims">
            <p v-if="!claims(x.doc).claims.length" class="khaani-muted">{{ S.noArguments }}</p>
            <div v-for="c in claims(x.doc).claims" :key="c.claim" class="khaani-claim" data-kind="theory-memo">
              <p class="khaani-claim-text">“{{ c.claim }}”</p>
              <button v-for="m in c.memos" :key="m.path" type="button" class="khaani-link" @click="p.open(m.path, $event)">{{ m.title }}</button>
              <button v-if="!c.memos.length" type="button" class="khaani-link khaani-quiet" @click="write(x.doc, second, $event, c.claim)">＋ {{ KIND[second].one.toLowerCase() }}</button>
            </div>
            <ul v-if="claims(x.doc).other.length" class="khaani-cards">
              <DocCard v-for="m in claims(x.doc).other" :key="m.path" :p="p" :d="m" />
            </ul>
          </div>
          <div v-else class="khaani-written-col">
            <ul v-if="x.written.length" class="khaani-cards"><DocCard v-for="w in x.written" :key="w.path" :p="p" :d="w" /></ul>
            <button v-else type="button" class="khaani-link khaani-quiet" :data-testid="`khaani-write:${x.doc.path}`" @click="write(x.doc, second, $event)">＋ {{ KIND[second].one.toLowerCase() }}</button>
          </div>
        </template>
      </div>

      <section v-if="paired.loose.length" class="khaani-kind">
        <h4>{{ S.loose(KIND[second].many, KIND[first].one) }} <span class="khaani-count">{{ paired.loose.length }}</span></h4>
        <ul class="khaani-cards"><DocCard v-for="d in paired.loose" :key="d.path" :p="p" :d="d" /></ul>
      </section>
    </template>
  </div>
</template>
