<script setup lang="ts">
// A line of work's own page (0570), where its documents are managed, each line in a way of its own (0606): Field, its
// observations on a calendar and as a running list by day (./FieldLine.vue); Reading, its reading responses by what each
// reads (./ReadingLine.vue); Concepts, the project's codes beside its concept maps, each with its arguments taken up
// (./ConceptsLine.vue). Above each, where it is in the project, a filter by title, and what the method says it is.
import { ref } from 'vue';
import type { PageContext, PageTabFrame } from '@kuraa-writer/page-kit';
import ConceptsLine from './ConceptsLine.vue';
import FieldLine from './FieldLine.vue';
import PageHead from './PageHead.vue';
import ReadingLine from './ReadingLine.vue';
import { isLine, LINES, type KhaaniDocument } from './method.js';
import { useProject } from './project.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext; tab: PageTabFrame }>();
const arg = (props.tab.arg() ?? {}) as { folder?: unknown; line?: unknown };
const folder = typeof arg.folder === 'string' ? arg.folder : '';
const line = LINES.find((l) => l.id === (isLine(arg.line) ? arg.line : 'field'))!;
const p = useProject(props.ctx, folder, props.tab.navigation);
const { data } = p;

const filter = ref('');
/** Whether a document is one the filter asks for: its title, or what it reads or argues, has the words typed. */
const matches = (d: KhaaniDocument) => {
  const f = filter.value.trim().toLowerCase();
  return !f || [d.title, d.argument, d.source && p.sourceLabel(d.source), d.location].some((x) => !!x && x.toLowerCase().includes(f));
};
/** A document of the line's first kind the filter asks for: it, or one written from it. */
const matchesWith = (d: KhaaniDocument) => matches(d) || d.written.some((w) => {
  const doc = p.byPath.value.get(w);
  return !!doc && matches(doc);
});
</script>

<template>
  <div class="khaani-view khaani-page" data-testid="khaani-line-page" :data-line="line.id">
    <PageHead v-model:filter="filter" :p="p" :line="line" />
    <p v-if="!data" class="khaani-muted">{{ S.loading }}</p>
    <p v-else-if="!data.project" class="khaani-muted">{{ S.notProject }}</p>
    <FieldLine v-else-if="line.id === 'field'" :p="p" :matches="matches" :matches-with="matchesWith" :filtered="!!filter.trim()" />
    <ReadingLine v-else-if="line.id === 'reading'" :p="p" :matches="matches" :matches-with="matchesWith" :filtered="!!filter.trim()" />
    <ConceptsLine v-else :p="p" :matches="matches" :matches-with="matchesWith" :filtered="!!filter.trim()" />
  </div>
</template>
