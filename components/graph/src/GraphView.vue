<script setup lang="ts">
// A folder in the main area (0572) as a graph: the graph of links (its documents and the links between them) or the
// graph of codes (its codes and the documents coded with them), drawn by ./renderer.ts. Over it, at the top right,
// the graph's settings (yours, for this workspace and this graph: ./GraphSettings.vue); at the bottom right, zoom and
// Show everything. A node clicked opens it (a document, a file; a code, everything coded with it); its menu (a
// right-click) says how. Asked again as the workspace or the codebook changes.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { openIn, type FolderTabFrame, type Json, type OpenIn, type PageContext } from '@kuraa-writer/page-kit';
import { CODEBOOK_SERVICE, type CodedDocument } from '@kuraa-writer/coding/contract';
import { codesGraph, groupColour, linksGraph, type Coding, type Graph, type GraphNode, type Workspace } from './model.js';
import { GraphRenderer } from './renderer.js';
import GraphSettings from './GraphSettings.vue';
import { defaults, givenGroups, groupsInForce, viewOf, withView, workspaceKey, type ViewSettings, type Which } from './settings.js';
import { GRAPH } from './routes.js';
import { S } from './strings.js';

const props = defineProps<{ page: PageContext; tab: FolderTabFrame; which: Which }>();
const { page, tab, which } = props;
const nav = tab.navigation;
const folder = tab.folder();
const selection = tab.selection();
const scope = { folder, selection };

const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);
// A folder chosen alone (a Khaani project's Graph, 0572 §1c) is named as the folder is.
const lone = selection?.length === 1 ? selection[0] : undefined;
const alone = lone?.endsWith('/') ? lone.slice(0, -1) : null;
const title = computed(() => (alone ? nameOf(alone) : selection ? S.chosen : folder ? nameOf(folder) : nav.workspaceName() || S.top));
const views = computed(() => tab.folderViews());
/** Another view of the same folder, or of the same files chosen. */
function switchTo(view: string) {
  if (view === tab.viewKey()) return;
  if (selection) nav.showFiles(selection, view);
  else nav.showFolder(folder, view);
}

// ── Your settings for this graph, in this workspace ──────────────────────────
const key = () => workspaceKey(nav.workspaceId(), nav.workspaceName());
const yours = () => (page.you.get() ?? {}) as Record<string, Json>;
const settings = ref<ViewSettings>(viewOf(yours(), key(), which));
let saveTimer: ReturnType<typeof setTimeout> | undefined;
/** Kept a moment after the last change (a slider dragged is one change). */
function keep() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = undefined;
    page.you.set(withView(yours(), key(), which, settings.value));
  }, 500);
}
const stopYou = page.you.onChanged(() => {
  // Changed on another computer of yours: taken, unless something here is waiting to be kept.
  if (saveTimer) return;
  settings.value = viewOf(yours(), key(), which);
});
function restore() {
  const d = defaults(which);
  settings.value = { ...d, open: settings.value.open, shown: true };
  keep();
}

// ── What the host and Coding say ─────────────────────────────────────────────
const workspace = shallowRef<Workspace | null>(null);
/** Coding's codebook while it is in use: asked for as the components in use change, as this view, yours, may be drawn before the workspace's are (1096). */
const codebook = computed(() => page.service(CODEBOOK_SERVICE));
const coding = shallowRef<Coding | null>(null);
/** Coding's codings asked for: the graph of codes always, the graph of links where its codes are shown. */
const wantsCodes = computed(() => !!codebook.value && (which === 'codes' || settings.value.filters.codes));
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
// Asked again a moment after anything changes (several changes, once).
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

// ── The graph ─────────────────────────────────────────────────────────────────
const graph = computed<Graph | null>(() => {
  const ws = workspace.value;
  if (!ws) return null;
  const f = settings.value.filters;
  if (which === 'codes') return coding.value ? codesGraph(ws, coding.value, f, scope) : { nodes: [], links: [] };
  return linksGraph(ws, coding.value, f, scope);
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
  else if (node.path && node.kind !== 'missing') nav.open(node.path, { in: how });
}
function menu(node: GraphNode, at: { x: number; y: number }) {
  if (node.kind === 'missing') return;
  const items = node.kind === 'code'
    ? [{ label: S.retrieve, run: () => open(node, 'here') }]
    : [
        { label: S.open, run: () => open(node, 'here') },
        ...page.window.waysToOpen().filter((w) => w.in !== 'here').map((w) => ({ label: w.menu, run: () => open(node, w.in) })),
      ];
  void page.window.menu(at, items);
}

onMounted(() => {
  renderer = new GraphRenderer(stage.value!, {
    open: (node, e) => open(node, openIn(e)),
    menu,
    hover: (n) => (hovered.value = n),
  });
  renderer.setDisplay(settings.value.display);
  renderer.setForces(settings.value.forces);
  renderer.setCurrent(nav.selected());
  if (graph.value) renderer.set(graph.value, colourOf);
});
watch(graph, (g) => g && renderer?.set(g, colourOf));
watch(groupsKey, () => renderer?.recolour(colourOf));
watch(() => JSON.stringify(settings.value.display), () => renderer?.setDisplay(settings.value.display));
watch(() => JSON.stringify(settings.value.forces), () => renderer?.setForces(settings.value.forces));
// One file edited alone (0834: its title typed) is not yet the host's: the graph asked again once the files are.
const stopNav = nav.onChange((file) => {
  if (file) return;
  renderer?.setCurrent(nav.selected());
  loadSoon();
});
void load();

onBeforeUnmount(() => {
  asked++;
  clearTimeout(loadTimer);
  if (saveTimer) {
    clearTimeout(saveTimer);
    page.you.set(withView(yours(), key(), which, settings.value));
  }
  stopYou();
  stopMessage();
  stopNav();
  renderer?.destroy();
  renderer = null;
});

const summary = computed(() => (graph.value ? S.summary(graph.value.nodes.length, graph.value.links.length) : ''));
const empty = computed(() => {
  const g = graph.value;
  if (!g || g.nodes.length) return null;
  if (which === 'codes' && !codebook.value) return S.noCoding;
  if (settings.value.filters.search.trim()) return S.nothingFound;
  return which === 'codes' ? S.emptyCodes : S.emptyLinks;
});
const ariaLabel = computed(() => (graph.value ? S.canvas(graph.value.nodes.length, graph.value.links.length) : S.loading));

function showSettings(on: boolean) {
  settings.value.shown = on;
  keep();
}
</script>

<template>
  <div class="graph-view" :data-which="which">
    <div class="graph-head">
      <h2>{{ title }}</h2>
      <span class="graph-summary">{{ summary }}</span>
      <div v-if="views.length > 1" class="graph-views" role="group" :aria-label="S.views">
        <button v-for="v in views" :key="v.key" type="button" :aria-pressed="v.key === tab.viewKey()" @click="switchTo(v.key)">{{ v.label }}</button>
      </div>
    </div>
    <div ref="stage" class="graph-stage" role="img" :aria-label="ariaLabel" data-testid="graph-stage">
      <p v-if="!graph" class="graph-note">{{ S.loading }}</p>
      <p v-else-if="empty" class="graph-note" data-testid="graph-empty">{{ empty }}</p>

      <!-- The node under the pointer, said where the canvas cannot (its kind, a code's codings). -->
      <div v-if="hovered && hovered.kind === 'code'" class="graph-hover" aria-hidden="true">{{ hovered.label }} · {{ S.codedIn(hovered.weight) }}</div>

      <button v-if="!settings.shown" type="button" class="graph-cog" :title="S.settings" :aria-label="S.settings" data-testid="graph-settings" @click="showSettings(true)">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 5.6a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8Zm5.6 3.5.1-1.1-.1-1.1 1.3-1-1.3-2.3-1.5.6a5 5 0 0 0-1.9-1.1L10 1.5H6l-.2 1.6a5 5 0 0 0-1.9 1.1l-1.5-.6L1.1 5.9l1.3 1-.1 1.1.1 1.1-1.3 1 1.3 2.3 1.5-.6a5 5 0 0 0 1.9 1.1l.2 1.6h4l.2-1.6a5 5 0 0 0 1.9-1.1l1.5.6 1.3-2.3Z" /></svg>
      </button>
      <GraphSettings v-else v-model:settings="settings" :which="which" :coding="!!codebook" :given="given" @keep="keep" @restore="restore" @close="showSettings(false)" />

      <div class="graph-zoom">
        <button type="button" class="graph-icon" :title="S.zoomIn" :aria-label="S.zoomIn" @click="renderer?.zoomBy(1.3)">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10" /></svg>
        </button>
        <button type="button" class="graph-icon" :title="S.zoomOut" :aria-label="S.zoomOut" @click="renderer?.zoomBy(1 / 1.3)">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10" /></svg>
        </button>
        <button type="button" class="graph-icon" :title="S.fit" :aria-label="S.fit" data-testid="graph-fit" @click="renderer?.fit()">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10" /></svg>
        </button>
      </div>
    </div>
  </div>
</template>
