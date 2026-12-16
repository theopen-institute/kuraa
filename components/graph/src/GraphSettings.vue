<script setup lang="ts">
// The graph's settings (0572), over the graph at the top right: Filters, Groups, Display, Forces, each section opened
// and closed by its head, as Obsidian's. Changed in place (`settings`, the view's); `keep` said as each change is made,
// for the view to keep them. The local graph's Filters say how far it reaches (Depth, Incoming, Outgoing and Neighbor
// links), and leave out what it has no use for (Orphans; codes alone, used together).
import { computed } from 'vue';
import { GROUP_COLOURS, type Given, type Section, type ViewSettings, type Which } from './settings.js';
import { S } from './strings.js';

const props = defineProps<{ which: Which; coding: boolean; local?: boolean; given?: readonly Given[] }>();
const settings = defineModel<ViewSettings>('settings', { required: true });
const emit = defineEmits<{ keep: []; restore: []; close: [] }>();
const keep = () => emit('keep');

const toggleSection = (s: Section) => {
  const open = settings.value.open;
  settings.value.open = open.includes(s) ? open.filter((x) => x !== s) : [...open, s];
  keep();
};
function addGroup() {
  const color = GROUP_COLOURS[settings.value.groups.length % GROUP_COLOURS.length]!;
  settings.value.groups = [...settings.value.groups, { query: '', color }];
  keep();
}
function removeGroup(i: number) {
  settings.value.groups = settings.value.groups.filter((_, j) => j !== i);
  keep();
}
/** A component's colour groups (0572 §1d) switched on or off here. */
const givenOn = (from: string) => !settings.value.givenOff.includes(from);
function flipGiven(from: string) {
  settings.value.givenOff = givenOn(from) ? [...settings.value.givenOff, from] : settings.value.givenOff.filter((x) => x !== from);
  keep();
}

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
function setDepth(e: Event) {
  settings.value.around.depth = Number((e.target as HTMLInputElement).value);
  keep();
}

/** The switches of Filters, for this graph: how far a local graph reaches, then what is shown. */
const toggles = computed(() => {
  const around = props.local
    ? [
        ...(props.which === 'links'
          ? [
              { group: 'around', field: 'incoming', label: S.incoming, help: S.incomingHelp },
              { group: 'around', field: 'outgoing', label: S.outgoing, help: S.outgoingHelp },
            ]
          : []),
        { group: 'around', field: 'neighbours', label: S.neighbours, help: S.neighboursHelp },
      ]
    : [];
  const shown =
    props.which === 'links'
      ? [
          ...(props.coding ? [{ group: 'filters', field: 'codes', label: S.showCodes, help: S.showCodesHelp }] : []),
          { group: 'filters', field: 'attachments', label: S.attachments, help: S.attachmentsHelp },
          { group: 'filters', field: 'existingOnly', label: S.existingOnly, help: S.existingOnlyHelp },
          ...(props.local ? [] : [{ group: 'filters', field: 'orphans', label: S.orphans, help: S.orphansHelp }]),
        ]
      : [
          ...(props.local ? [] : [{ group: 'filters', field: 'documents', label: S.documents, help: S.documentsHelp }]),
          { group: 'filters', field: 'tree', label: S.tree, help: S.treeHelp },
          ...(props.local ? [] : [{ group: 'filters', field: 'orphans', label: S.orphanCodes, help: S.orphanCodesHelp }]),
        ];
  return [...around, ...shown] as { group: 'around' | 'filters'; field: string; label: string; help: string }[];
});
const toggleOn = (group: 'around' | 'filters', field: string) => (settings.value[group] as unknown as Record<string, boolean>)[field]!;
function flip(group: 'around' | 'filters', field: string) {
  (settings.value[group] as unknown as Record<string, boolean>)[field] = !toggleOn(group, field);
  keep();
}
const sections: { id: Section; label: string }[] = [
  { id: 'filters', label: S.filters },
  { id: 'groups', label: S.groups },
  { id: 'display', label: S.display },
  { id: 'forces', label: S.forces },
];
</script>

<template>
  <aside class="graph-settings" :aria-label="S.settings" data-testid="graph-settings-box">
    <div class="graph-settings-top">
      <button type="button" class="graph-icon" :title="S.restore" :aria-label="S.restore" @click="emit('restore')">
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8a5 5 0 1 0 1.5-3.6M3 2.5v2.5h2.5" /></svg>
      </button>
      <button type="button" class="graph-icon" :title="S.closeSettings" :aria-label="S.closeSettings" @click="emit('close')">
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
          <label v-if="local" class="graph-slider" :title="S.depthHelp">
            <span>{{ S.depth }} <b class="graph-depth">{{ settings.around.depth }}</b></span>
            <input type="range" min="1" max="5" step="1" :value="settings.around.depth" data-testid="graph-depth" @input="setDepth" />
          </label>
          <label v-for="t in toggles" :key="`${t.group}.${t.field}`" class="graph-row" :title="t.help">
            <span>{{ t.label }}</span>
            <button type="button" role="switch" class="graph-switch" :aria-checked="toggleOn(t.group, t.field)" :aria-label="t.label" @click="flip(t.group, t.field)" />
          </label>
          <div v-if="which === 'codes' && !local && !settings.filters.documents" class="graph-row">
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
          <!-- Those components give (Khaani's kinds), after the person's own: a switch for each component's, and what each finds. -->
          <div v-for="g in given ?? []" :key="g.from" class="graph-given" :data-testid="`graph-given:${g.from}`">
            <label class="graph-row" :title="S.givenHelp">
              <span>{{ g.label }}</span>
              <button type="button" role="switch" class="graph-switch" :aria-checked="givenOn(g.from)" :aria-label="g.label" @click="flipGiven(g.from)" />
            </label>
            <ul v-if="givenOn(g.from)" class="graph-given-list">
              <li v-for="x in g.groups" :key="x.query" :title="x.query"><span class="graph-given-dot" :style="{ backgroundColor: x.color }" />{{ x.label }}</li>
            </ul>
          </div>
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
</template>
