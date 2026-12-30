<script setup lang="ts">
// The local graph (0572, after Obsidian's): the open document in the inspector, with what is linked with it, out to a
// depth: its links (to others, and theirs to it), or, where Coding is in use, its codes and the other documents coded
// with them. The document is drawn in the accent's colour; the rest as the graph is (./renderer.ts), with its settings
// (./GraphSettings.vue: how far it reaches, then what it shows, colours, draws and lays out), yours, the same in every
// workspace. A node clicked opens it, and the local graph follows the document opened; the whole graph is a click away.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { openIn, type Json, type OpenIn, type PageContext } from '@kuraa-writer/page-kit';
import { CODEBOOK_SERVICE, type CodedDocument } from '@kuraa-writer/coding/contract';
import { codesGraph, groupColour, linksGraph, localGraph, shownName, type Coding, type Graph, type GraphNode, type Workspace } from './model.js';
import { GraphRenderer } from './renderer.js';
import GraphSettings from './GraphSettings.vue';
import { defaults, givenGroups, groupsInForce, LOCAL, localWhich, viewOf, withLocalWhich, withView, type ViewSettings, type Which } from './settings.js';
import { GRAPH } from './routes.js';
import { S } from './strings.js';

const props = defineProps<{ page: PageContext; path: string }>();
const { page, path } = props;
/** Coding's codebook while it is in use: asked for as the components in use change, as this view, yours, may be drawn before the workspace's are (1096). */
const codebook = computed(() => page.service(CODEBOOK_SERVICE));

// ── Your settings for the local graph ─────────────────────────────────────────
const yours = () => (page.you.get() ?? {}) as Record<string, Json>;
/** Its links, or its codes (where Coding is in use here), as last chosen. */
const which = ref<Which>(codebook.value ? localWhich(yours()) : 'links');
const settings = ref<ViewSettings>(viewOf(yours(), LOCAL, which.value));
let saveTimer: ReturnType<typeof setTimeout> | undefined;
const save = () => page.you.set(withView(yours(), LOCAL, which.value, settings.value));
/** Kept a moment after the last change (a slider dragged is one change). */
function keep() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = undefined;
    save();
  }, 500);
}
/** What is waiting to be kept, kept now. */
function flush() {
  if (!saveTimer) return;
  clearTimeout(saveTimer);
  saveTimer = undefined;
  save();
}
const stopYou = page.you.onChanged(() => {
  // Changed on another computer of yours, or in another document's inspector: taken, unless something here waits.
  if (saveTimer) return;
  settings.value = viewOf(yours(), LOCAL, which.value);
});
function choose(w: Which) {
  if (w === which.value) return;
  flush();
  which.value = w;
  settings.value = viewOf(yours(), LOCAL, w);
  page.you.set(withLocalWhich(yours(), w));
}
// Coding come into use since: its codes, where those were last chosen.
watch(codebook, (now) => {
  const w = now ? localWhich(yours()) : 'links';
  if (w === which.value) return;
  flush();
  which.value = w;
  settings.value = viewOf(yours(), LOCAL, w);
});
function restore() {
  settings.value = { ...defaults(which.value, true), open: settings.value.open, shown: true };
  keep();
}
function showSettings(on: boolean) {
  settings.value.shown = on;
  keep();
}

// ── What the host and Coding say ─────────────────────────────────────────────
const workspace = shallowRef<Workspace | null>(null);
const coding = shallowRef<Coding | null>(null);
const wantsCodes = computed(() => !!codebook.value && (which.value === 'codes' || settings.value.filters.codes));
let asked = 0;
async function load() {
  const n = ++asked;
  const codes = codebook.value;
  try {
    const [ws, coded] = await Promise.all([page.route(GRAPH), wantsCodes.value && codes ? codes.ready().then(() => codes.coded()) : Promise.resolve(null as CodedDocument[] | null)]);
    if (n !== asked) return;
    workspace.value = ws;
    coding.value = codes && coded ? { codes: codes.codes(), coded } : null;
  } catch (e) {
    if (n === asked) page.notify(page.explain(e).text, 'warn');
  }
}
let loadTimer: ReturnType<typeof setTimeout> | undefined;
const loadSoon = () => {
  clearTimeout(loadTimer);
  loadTimer = setTimeout(() => void load(), 250);
};
const stopMessage = page.onMessage(loadSoon);
watch(codebook, (now, _, onCleanup) => {
  if (now) onCleanup(now.onChange(loadSoon));
}, { immediate: true });
watch(wantsCodes, (now, was) => now && !was && void load());

// ── The graph around the document ────────────────────────────────────────────
const graph = computed<Graph | null>(() => {
  const ws = workspace.value;
  if (!ws) return null;
  const s = settings.value;
  // The whole graph, every document in it (orphans too, so the document is), then the part around the document.
  const whole =
    which.value === 'codes'
      ? coding.value
        ? codesGraph(ws, coding.value, { ...s.filters, documents: true, orphans: false, search: '' })
        : { nodes: [], links: [] }
      : linksGraph(ws, coding.value, { ...s.filters, orphans: true, search: '' });
  const doc = ws.documents.find((d) => d.path === path);
  const centre: GraphNode = { id: path, kind: 'document', label: doc?.title?.trim() || shownName(path), path, color: null, weight: 0, fields: doc?.fields };
  return localGraph(whole, centre, s.around, s.filters.search);
});
// Colour groups components give (0572 §1d: Khaani's kinds), after the person's own.
const given = givenGroups(page);
const groupsKey = computed(() => JSON.stringify([settings.value.groups, settings.value.givenOff]));
const colourOf = (n: GraphNode) => groupColour(groupsInForce(settings.value, given), n);

const stage = useTemplateRef<HTMLDivElement>('stage');
let renderer: GraphRenderer | null = null;
const hovered = shallowRef<GraphNode | null>(null);

/** A node opened: a document or a file, as the click says (⌘ a tab, ⌥ beside); a code, everything coded with it. */
function open(node: GraphNode, how: OpenIn) {
  if (node.kind === 'code') codebook.value?.retrieve(node.id.slice(5));
  else if (node.path && node.kind !== 'missing' && (node.path !== path || how !== 'here')) page.files.open(node.path, undefined, { in: how });
}
function menu(node: GraphNode, at: { x: number; y: number }) {
  if (node.kind === 'missing') return;
  const items = node.kind === 'code'
    ? [{ label: S.retrieve, run: () => open(node, 'here') }]
    : [
        ...(node.path === path ? [] : [{ label: S.open, run: () => open(node, 'here') }]),
        ...page.window.waysToOpen().filter((w) => w.in !== 'here').map((w) => ({ label: w.menu, run: () => open(node, w.in) })),
      ];
  void page.window.menu(at, items);
}
/** The whole graph, in the main area: of links, or of codes. */
const showWhole = () => page.window.showFolder('', which.value === 'codes' ? 'graph:codes' : 'graph:links');

onMounted(() => {
  renderer = new GraphRenderer(stage.value!, {
    open: (node, e) => open(node, openIn(e)),
    menu,
    hover: (n) => (hovered.value = n),
  });
  renderer.setDisplay(settings.value.display);
  renderer.setForces(settings.value.forces);
  renderer.setCurrent(path);
  if (graph.value) renderer.set(graph.value, colourOf);
});
watch(graph, (g) => g && renderer?.set(g, colourOf));
watch(groupsKey, () => renderer?.recolour(colourOf));
watch(() => JSON.stringify(settings.value.display), () => renderer?.setDisplay(settings.value.display));
watch(() => JSON.stringify(settings.value.forces), () => renderer?.setForces(settings.value.forces));
void load();

onBeforeUnmount(() => {
  asked++;
  clearTimeout(loadTimer);
  flush();
  stopYou();
  stopMessage();
  renderer?.destroy();
  renderer = null;
});

const empty = computed(() => {
  const g = graph.value;
  if (!g || g.nodes.length > 1) return null;
  if (which.value === 'codes') return S.localNoCodes;
  return S.localAlone;
});
const ariaLabel = computed(() => (graph.value ? S.localCanvas(graph.value.nodes.length - 1, graph.value.links.length) : S.loading));
</script>

<template>
  <div class="graph-local" :data-which="which" data-testid="graph-local">
    <div class="graph-local-head">
      <div v-if="codebook" class="graph-views" role="group" :aria-label="S.localViews">
        <button type="button" :aria-pressed="which === 'links'" data-testid="graph-local-links" @click="choose('links')">{{ S.localLinks }}</button>
        <button type="button" :aria-pressed="which === 'codes'" data-testid="graph-local-codes" @click="choose('codes')">{{ S.localCodes }}</button>
      </div>
      <button type="button" class="graph-icon graph-whole" :title="which === 'codes' ? S.codesCommand : S.command" :aria-label="which === 'codes' ? S.codesCommand : S.command" @click="showWhole">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M9.5 2.5h4v4M13.5 2.5 8.5 7.5M6.5 13.5h-4v-4M2.5 13.5l5-5" /></svg>
      </button>
    </div>
    <div ref="stage" class="graph-stage" role="img" :aria-label="ariaLabel" data-testid="graph-local-stage">
      <p v-if="!graph" class="graph-note">{{ S.loading }}</p>
      <p v-else-if="empty" class="graph-local-note">{{ empty }}</p>
      <div v-if="hovered && hovered.kind === 'code'" class="graph-hover" aria-hidden="true">{{ hovered.label }} · {{ S.codedIn(hovered.weight) }}</div>

      <button v-if="!settings.shown" type="button" class="graph-cog" :title="S.settings" :aria-label="S.settings" data-testid="graph-settings" @click="showSettings(true)">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 5.6a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8Zm5.6 3.5.1-1.1-.1-1.1 1.3-1-1.3-2.3-1.5.6a5 5 0 0 0-1.9-1.1L10 1.5H6l-.2 1.6a5 5 0 0 0-1.9 1.1l-1.5-.6L1.1 5.9l1.3 1-.1 1.1.1 1.1-1.3 1 1.3 2.3 1.5-.6a5 5 0 0 0 1.9 1.1l.2 1.6h4l.2-1.6a5 5 0 0 0 1.9-1.1l1.5.6 1.3-2.3Z" /></svg>
      </button>
      <GraphSettings v-else v-model:settings="settings" :which="which" :coding="!!codebook" :given="given" local @keep="keep" @restore="restore" @close="showSettings(false)" />

      <div class="graph-zoom">
        <button type="button" class="graph-icon" :title="S.fit" :aria-label="S.fit" @click="renderer?.fit()">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10" /></svg>
        </button>
      </div>
    </div>
  </div>
</template>
