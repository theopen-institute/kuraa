<script setup lang="ts">
// A Khaani project's dashboard (0570, pared back in 0606): the project in figures (a word over each number), the quick
// entries (a new observation by its title; a new reading response, from an item of the project's library where one is
// chosen), and the method's three lines of work side by side, each its latest few: Field, a running list of
// observations under the days they were observed, each with its field memos; Reading, the latest reading responses,
// each with its literature memos; Concepts, the latest concept maps, each with its theory memos. A line's heading is its
// own page, where its documents are managed (./LinePage.vue). What is left to tidy (documents of no kind yet, the
// project's own steps) folded at its foot, there only where there is something.
import { computed } from 'vue';
import { openIn, type FolderTabFrame, type PageContext } from '@kuraa-writer/page-kit';
import FieldJournal from './FieldJournal.vue';
import FigureTiles from './FigureTiles.vue';
import QuickObservation from './QuickObservation.vue';
import QuickReading from './QuickReading.vue';
import Tidy from './Tidy.vue';
import WrittenEntry from './WrittenEntry.vue';
import { useFigures } from './figures.js';
import { favoritesFirst, KIND, latestFirst, LINES, type Kind, type LineId } from './method.js';
import { useProject } from './project.js';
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
/** How many of a line's first kind the dashboard shows, the favorites (1033) and then the latest: the rest on the line's page. */
const LATEST: Record<LineId, number> = { field: 8, reading: 5, concepts: 5 };
const latest = (k: Kind, n: number) => favoritesFirst(latestFirst(p.ofKind(k))).slice(0, n);
const more = (line: LineId, k: Kind) => Math.max(0, p.ofKind(k).length - LATEST[line]);
/**
 * The project as a graph (0572 §1c): its folder, chosen alone, in the Graph view, as files chosen together are shown,
 * since a project's only folder view is its dashboard. Where the Graph component is off, said so.
 */
function showGraph(e: MouseEvent) {
  if (!nav.showFiles([`${folder}/`], GRAPH_VIEW, { in: openIn(e) })) ctx.notify(S.graphOff, 'warn');
}
</script>

<template>
  <div class="khaani-view" data-testid="khaani-dashboard">
    <header class="khaani-head">
      <h2>{{ p.name }}</h2>
      <button v-if="data?.project" type="button" class="khaani-graph" data-testid="khaani-graph" @click="showGraph">{{ S.graph }}</button>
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

      <div class="khaani-lines">
        <section v-for="line in LINES" :key="line.id" class="khaani-line" :data-line="line.id" :data-testid="`khaani-line:${line.id}`">
          <h3><button type="button" class="khaani-head-link" :title="S.showLine(line.label)" :data-testid="`khaani-show-line:${line.id}`" @click="p.showLine(line.id, $event)">{{ line.label }}</button></h3>
          <p v-if="!p.ofKind(line.kinds[0]).length" class="khaani-muted">{{ S.none(KIND[line.kinds[0]].many) }}</p>
          <FieldJournal v-else-if="line.id === 'field'" :p="p" :limit="LATEST.field" />
          <ul v-else class="khaani-items">
            <WrittenEntry v-for="d in latest(line.kinds[0], LATEST[line.id])" :key="d.path" :p="p" :d="d" :kind="line.kinds[1]" />
          </ul>
          <button v-if="more(line.id, line.kinds[0])" type="button" class="khaani-link khaani-more" :data-testid="`khaani-more:${line.id}`" @click="p.showLine(line.id, $event)">{{ S.more(more(line.id, line.kinds[0])) }}</button>
        </section>
      </div>

      <Tidy :p="p" />
    </template>
  </div>
</template>
