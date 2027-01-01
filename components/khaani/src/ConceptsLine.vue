<script setup lang="ts">
// The Concepts line's page (0606): the line's next steps (a few); beside the project's codes (each with its passages and
// concept maps, ＋ one), every concept map, the favorites (1033) and then the latest first, with the code it explains (chosen here where it names
// none of the project's), what its sections hold, its categories (1147), and each of its arguments with the theory memos taking it up, ＋ one
// where none does; its other theory memos under them; and the theory memos taking up no concept map, apart.
import { computed } from 'vue';
import CodesBlock from './CodesBlock.vue';
import KindHead from './KindHead.vue';
import StepList from './StepList.vue';
import WrittenEntry from './WrittenEntry.vue';
import { argumentsOf, favoritesFirst, KIND, latestFirst, LINES, mapCode, pairsOf, stepsOf, type KhaaniDocument } from './method.js';
import { indent, type ProjectView } from './project.js';
import { S } from './strings.js';

const props = defineProps<{ p: ProjectView; matches: (d: KhaaniDocument) => boolean; matchesWith: (d: KhaaniDocument) => boolean; filtered: boolean }>();
const p = props.p;
const line = LINES.find((l) => l.id === 'concepts')!;
const steps = computed(() => stepsOf(p.everyStep.value, p.kindOf, line.kinds));
const maps = computed(() => favoritesFirst(latestFirst(p.ofKind('concept-map').filter(props.matchesWith))));
const loose = computed(() => favoritesFirst(pairsOf(p.documents.value, line).loose.filter(props.matches)));
/** Each concept map's arguments, each with the theory memos taking it up, and its other theory memos. */
const claimsOf = computed(() => new Map(p.ofKind('concept-map').map((m) => [m.path, argumentsOf(m, p.documents.value)])));
const claims = (m: KhaaniDocument) => claimsOf.value.get(m.path) ?? { claims: [], other: [] };
/** A map's categories of observations, each with how many locations it has (1147). */
const categories = (m: KhaaniDocument) => (m.map?.observations ?? []).filter((o) => o.category);
/** A map's code, among the project's; and whether one is to be chosen (it names none of them, or it is being changed). */
const codeOf = (m: KhaaniDocument) => mapCode(m, p.codes.value);
const choosing = (m: KhaaniDocument) => !!p.root.value && (p.choosingCode.value === m.path || !codeOf(m));
</script>

<template>
  <StepList :p="p" :steps="steps" />
  <div class="khaani-concepts">
    <aside class="khaani-concepts-codes"><CodesBlock :p="p" /></aside>
    <div class="khaani-concepts-maps">
      <div class="khaani-kind-links">
        <div class="khaani-kind"><KindHead :p="p" kind="concept-map" link /></div>
        <div class="khaani-kind"><KindHead :p="p" kind="theory-memo" link /></div>
      </div>
      <section class="khaani-line" data-line="concepts">
        <p v-if="!maps.length" class="khaani-muted">{{ filtered ? S.noMatch : S.none(KIND['concept-map'].many) }}</p>
        <ul v-else class="khaani-items">
          <WrittenEntry v-for="m in maps" :key="m.path" :p="p" :d="m" kind="theory-memo" :meta="p.mapLine(m)">
            <p v-if="p.root.value" class="khaani-item-meta" :class="{ 'khaani-warn': !codeOf(m) }">
              {{ S.code }}:
              <select v-if="choosing(m)" class="khaani-kind-choice" :aria-label="S.chooseCode" @change="p.setMapCode(m.path, ($event.target as HTMLSelectElement).value)">
                <option value="">{{ S.chooseCode }}</option>
                <option v-for="c in p.codes.value" :key="c.id" :value="c.id">{{ indent(c.depth) }}{{ c.label }}</option>
              </select>
              <button v-else type="button" class="khaani-link" :title="S.chooseCode" @click="p.chooseCode(m.path)">{{ codeOf(m)!.label }}</button>
            </p>
            <p v-else-if="m.code" class="khaani-item-meta">{{ S.code }}: {{ m.code }}</p>
            <ul v-if="categories(m).length" class="khaani-categories" :aria-label="S.categories">
              <li v-for="(c, i) in categories(m)" :key="i">{{ c.category }} <span class="khaani-count" :title="S.locations(c.count)">{{ c.count }}</span></li>
            </ul>
            <div class="khaani-claims">
              <div v-for="c in claims(m).claims" :key="c.claim" class="khaani-claim" data-kind="theory-memo">
                <p class="khaani-claim-text">“{{ c.claim }}”</p>
                <button v-for="t in c.memos" :key="t.path" type="button" class="khaani-item-link" @click="p.open(t.path, $event)">{{ t.title }}</button>
                <button v-if="!c.memos.length" type="button" class="khaani-link khaani-quiet" @click="p.writeFrom(m, 'theory-memo', $event, c.claim)">＋ {{ KIND['theory-memo'].one.toLowerCase() }}</button>
              </div>
              <ul v-if="claims(m).other.length" class="khaani-item-written" data-kind="theory-memo">
                <li v-for="t in claims(m).other" :key="t.path"><button type="button" class="khaani-item-link" @click="p.open(t.path, $event)">{{ t.title }}</button></li>
              </ul>
            </div>
          </WrittenEntry>
        </ul>
      </section>
      <section v-if="loose.length" class="khaani-kind" data-kind="theory-memo">
        <h4>{{ S.loose(KIND['theory-memo'].many, KIND['concept-map'].one) }} <span class="khaani-count">{{ loose.length }}</span></h4>
        <ul class="khaani-items"><WrittenEntry v-for="d in loose" :key="d.path" :p="p" :d="d" kind="theory-memo" /></ul>
      </section>
    </div>
  </div>
</template>
