<script setup lang="ts">
// A folder in the main area (0572) as a graph: the graph of links (its documents and the links between them) or the
// graph of codes (its codes and the documents coded with them), drawn by ./renderer.ts. Over it, at the top right,
// the graph's settings (yours, for this workspace and this graph): Filters, Groups, Display, Forces, each section
// opened and closed; at the bottom right, zoom and Show everything. A node clicked opens it (a document, a file; a code,
// everything coded with it); its menu (a right-click) says how. Asked again as the workspace or the codebook changes.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { openIn, type FolderTabFrame, type Json, type OpenIn, type PageContext } from '@kuraa-writer/page-kit';
import { CODEBOOK_SERVICE, type CodedDocument } from '@kuraa-writer/coding/contract';
import { codesGraph, groupColour, linksGraph, type Coding, type Graph, type GraphNode, type Workspace } from './model.js';
import { GraphRenderer } from './renderer.js';
import { defaults, GROUP_COLOURS, viewOf, withView, workspaceKey, type Section, type ViewSettings, type Which } from './settings.js';
import { GRAPH } from './routes.js';
import { S } from './strings.js';

const props = defineProps<{ page: PageContext; tab: FolderTabFrame; which: Which }>();
const { page, tab, which } = props;
const nav = tab.navigation;
const folder = tab.folder();
const selection = tab.selection();
const scope = { folder, selection };

const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);
const title = computed(() => (selection ? S.chosen : folder ? nameOf(folder) : nav.workspaceName() || S.top));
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
  saveTimer = setTimeout(() => page.you.set(withView(yours(), key(), which, settings.value)), 500);
}
const stopYou = page.you.onChanged(() => {
  // Changed on another computer of yours: taken, unless something here is waiting to be kept.
  if (saveTimer) return;
  settings.value = viewOf(yours(), key(), which);
});
const toggleSection = (s: Section) => {
  const open = settings.value.open;
  settings.value.open = open.includes(s) ? open.filter((x) => x !== s) : [...open, s];
  keep();
};
function restore() {
  const d = defaults(which);
  settings.value = { ...d, open: settings.value.open, shown: true };
  keep();
}
function addGroup() {
  const color = GROUP_COLOURS[settings.value.groups.length % GROUP_COLOURS.length]!;
  settings.value.groups = [...settings.value.groups, { query: '', color }];
  keep();
}
function removeGroup(i: number) {
  settings.value.groups = settings.value.groups.filter((_, j) => j !== i);
  keep();
}

// ── What the host and Coding say ─────────────────────────────────────────────
const workspace = shallowRef<Workspace | null>(null);
const codebook = page.service(CODEBOOK_SERVICE);
const coding = shallowRef<Coding | null>(null);
/** Coding's codings asked for: the graph of codes always, the graph of links where its codes are shown. */
const wantsCodes = computed(() => !!codebook && (which === 'codes' || settings.value.filters.codes));
let asked = 0;
async function load() {
  const n = ++asked;
  try {
    const [ws, coded] = await Promise.all([page.route(GRAPH), wantsCodes.value && codebook ? codebook.ready().then(() => codebook.coded()) : Promise.resolve(null as CodedDocument[] | null)]);
    if (n !== asked) return;
    workspace.value = ws;
    coding.value = codebook && coded ? { codes: codebook.codes(), coded } : null;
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
const stopCodes = codebook?.onChange(loadSoon) ?? (() => {});
watch(wantsCodes, (now, was) => now && !was && void load());

// ── The graph ─────────────────────────────────────────────────────────────────
const graph = computed<Graph | null>(() => {
  const ws = workspace.value;
  if (!ws) return null;
  const f = settings.value.filters;
  if (which === 'codes') return coding.value ? codesGraph(ws, coding.value, f, scope) : { nodes: [], links: [] };
  return linksGraph(ws, coding.value, f, scope);
});
const groupsKey = computed(() => JSON.stringify(settings.value.groups));
const colourOf = (n: GraphNode) => groupColour(settings.value.groups, n);

const stage = useTemplateRef<HTMLDivElement>('stage');
let renderer: GraphRenderer | null = null;
const hovered = shallowRef<GraphNode | null>(null);

/** A node opened: a document or a file, as the click says (⌘ a tab, ⌥ beside); a code, everything coded with it. */
function open(node: GraphNode, how: OpenIn) {
  if (node.kind === 'code') codebook?.retrieve(node.id.slice(5));
  else if (node.path && node.kind !== 'missing') nav.open(node.path, { in: how });
}
function menu(node: GraphNode, at: { x: number; y: number }) {
  if (node.kind === 'missing') return;
  const items = node.kind === 'code'
    ? [{ label: S.retrieve, run: () => open(node, 'here') }]
    : [
        { label: S.open, run: () => open(node, 'here') },
        { label: S.openTab, run: () => open(node, 'tab') },
        { label: S.openBeside, run: () => open(node, 'beside') },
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
const stopNav = nav.onChange(() => {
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
  stopCodes();
  stopNav();
  renderer?.destroy();
  renderer = null;
});

const summary = computed(() => (graph.value ? S.summary(graph.value.nodes.length, graph.value.links.length) : ''));
const empty = computed(() => {
  const g = graph.value;
  if (!g || g.nodes.length) return null;
  if (which === 'codes' && !codebook) return S.noCoding;
  if (settings.value.filters.search.trim()) return S.nothingFound;
  return which === 'codes' ? S.emptyCodes : S.emptyLinks;
});
const ariaLabel = computed(() => (graph.value ? S.canvas(graph.value.nodes.length, graph.value.links.length) : S.loading));

/** A slider's setting: its section, its field, its range and step, its name. */
const sliders = {
  display: [
    { field: 'textFade', label: S.textFade, min: -3, max: 3, step: 0.1 },
    { field: 'nodeSize', label: S.nodeSize, min: 0.2, max: 3, step: 0.05 },
    { field: 'linkThickness', label: S.linkThickness, min: 0.2, max: 3, step: 0.05 },
  ],
  forces: [
    { field: 'center', label: S.center, min: 0, max: 1, step: 0.01 },
    { field: 'repel', label: S.repel, min: 0, max: 20, step: 0.1 },
    { field: 'link', label: S.linkForce, min: 0, max: 1, step: 0.01 },
    { field: 'distance', label: S.distance, min: 10, max: 300, step: 1 },
  ],
} as const;
const sliderValue = (section: 'display' | 'forces', field: string) => (settings.value[section] as unknown as Record<string, number>)[field]!;
function setSlider(section: 'display' | 'forces', field: string, e: Event) {
  (settings.value[section] as unknown as Record<string, number>)[field] = Number((e.target as HTMLInputElement).value);
  keep();
}
/** The toggles of Filters, for this graph. */
const toggles = computed(() =>
  which === 'links'
    ? [
        ...(codebook ? [{ field: 'codes', label: S.showCodes, help: S.showCodesHelp }] : []),
        { field: 'attachments', label: S.attachments, help: S.attachmentsHelp },
        { field: 'existingOnly', label: S.existingOnly, help: S.existingOnlyHelp },
        { field: 'orphans', label: S.orphans, help: S.orphansHelp },
      ]
    : [
        { field: 'documents', label: S.documents, help: S.documentsHelp },
        { field: 'tree', label: S.tree, help: S.treeHelp },
        { field: 'orphans', label: S.orphanCodes, help: S.orphanCodesHelp },
      ],
);
const toggleOn = (field: string) => (settings.value.filters as unknown as Record<string, boolean>)[field]!;
function flip(field: string) {
  (settings.value.filters as unknown as Record<string, boolean>)[field] = !toggleOn(field);
  keep();
}
const sections: { id: Section; label: string }[] = [
  { id: 'filters', label: S.filters },
  { id: 'groups', label: S.groups },
  { id: 'display', label: S.display },
  { id: 'forces', label: S.forces },
];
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
      <aside v-else class="graph-settings" :aria-label="S.settings" data-testid="graph-settings-box">
        <div class="graph-settings-top">
          <button type="button" class="graph-icon" :title="S.restore" :aria-label="S.restore" @click="restore">
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8a5 5 0 1 0 1.5-3.6M3 2.5v2.5h2.5" /></svg>
          </button>
          <button type="button" class="graph-icon" :title="S.closeSettings" :aria-label="S.closeSettings" @click="showSettings(false)">
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8" /></svg>
          </button>
        </div>
        <section v-for="sec in sections" :key="sec.id" class="graph-section">
          <button type="button" class="graph-section-head" :aria-expanded="settings.open.includes(sec.id)" @click="toggleSection(sec.id)">
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m6 4 4 4-4 4" /></svg>{{ sec.label }}
          </button>
          <div v-if="settings.open.includes(sec.id)" class="graph-section-body">
            <template v-if="sec.id === 'filters'">
              <input v-model="settings.filters.search" class="graph-search" type="search" :placeholder="which === 'codes' ? S.searchCodes : S.search" :aria-label="S.searchLabel" :title="S.searchLabel" data-testid="graph-search" @input="keep" />
              <label v-for="t in toggles" :key="t.field" class="graph-row" :title="t.help">
                <span>{{ t.label }}</span>
                <button type="button" role="switch" class="graph-switch" :aria-checked="toggleOn(t.field)" :aria-label="t.label" @click="flip(t.field)" />
              </label>
              <div v-if="which === 'codes' && !settings.filters.documents" class="graph-row">
                <span>{{ S.together }}</span>
                <select v-model="settings.filters.together" class="graph-select" :aria-label="S.together" @change="keep">
                  <option value="passage">{{ S.inPassage }}</option>
                  <option value="document">{{ S.inDocument }}</option>
                </select>
              </div>
            </template>
            <template v-else-if="sec.id === 'groups'">
              <div v-for="(g, i) in settings.groups" :key="i" class="graph-group">
                <input v-model="g.query" class="graph-search" type="text" :placeholder="S.groupQuery" :aria-label="S.groupQueryLabel" :title="S.groupQueryLabel" @input="keep" />
                <input v-model="g.color" class="graph-colour" type="color" :aria-label="S.groupColour" @input="keep" />
                <button type="button" class="graph-icon" :title="S.removeGroup" :aria-label="S.removeGroup" @click="removeGroup(i)">
                  <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8" /></svg>
                </button>
              </div>
              <button type="button" class="graph-new-group" @click="addGroup">{{ S.newGroup }}</button>
            </template>
            <template v-else>
              <label v-if="sec.id === 'display'" class="graph-row">
                <span>{{ S.arrows }}</span>
                <button type="button" role="switch" class="graph-switch" :aria-checked="settings.display.arrows" :aria-label="S.arrows" @click="settings.display.arrows = !settings.display.arrows; keep()" />
              </label>
              <label v-for="s in sliders[sec.id as 'display' | 'forces']" :key="s.field" class="graph-slider">
                <span>{{ s.label }}</span>
                <input type="range" :min="s.min" :max="s.max" :step="s.step" :value="sliderValue(sec.id as 'display' | 'forces', s.field)" @input="setSlider(sec.id as 'display' | 'forces', s.field, $event)" />
              </label>
            </template>
          </div>
        </section>
      </aside>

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
