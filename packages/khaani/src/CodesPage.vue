<script setup lang="ts">
// A project's codes' own page (0609), as qualitative software keeps a code system (MAXQDA's Code System, ATLAS.ti's Code
// Manager, NVivo's Codes): every code under the project's, as arranged (folded, a folded code's uses with those under
// it) or by uses or by name, each with its uses (pressed: Retrieve), its synonyms, and its concept map (one, none to
// write, several or named otherwise to put right). Each code renamed (its map with it), put under another (from its
// menu, or dragged onto it), merged into another as its synonym (the maps folded into one), or split into new codes
// (under it or beside it) whose passages are then sorted, one by one. Concept maps naming no code, at the foot.
import { computed, nextTick, ref } from 'vue';
import type { PageContext, PageTabFrame } from '@kuraa-writer/page-kit';
import { codesUnder, type CodebookCode } from '@kuraa-writer/coding/contract';
import PassageSorter from './PassageSorter.vue';
import { codeRows, mismatched, rowsShown, type CodeFilter, type CodeOrder, type CodeRow } from './codes.js';
import { LINES, mapCode } from './method.js';
import { useProject } from './project.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext; tab: PageTabFrame }>();
const arg = (props.tab.arg() ?? {}) as { folder?: unknown };
const folder = typeof arg.folder === 'string' ? arg.folder : '';
const p = useProject(props.ctx, folder, props.tab.navigation);
const { data } = p;
const concepts = LINES.find((l) => l.id === 'concepts')!;

const filter = ref<CodeFilter>('all');
const order = ref<CodeOrder>('tree');
const text = ref('');
const folded = ref(new Set<string>());
const rows = computed(() => codeRows(p.codes.value, p.counts.value, p.ofKind('concept-map')));
const shown = computed(() => rowsShown(rows.value, { filter: filter.value, order: order.value, folded: folded.value, text: text.value }));
const flat = computed(() => order.value !== 'tree' || filter.value !== 'all' || !!text.value.trim());
/** Concept maps naming none of the project's codes. */
const loose = computed(() => (p.root.value ? p.ofKind('concept-map').filter((m) => !mapCode(m, p.codes.value)) : []));

function toggle(id: string) {
  const next = new Set(folded.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  folded.value = next;
}

// A code renamed in its row: Enter keeps it, Escape lets it go, leaving the field keeps it.
const renaming = ref<string | null>(null);
const draft = ref('');
const field = ref<HTMLInputElement[]>([]);
async function startRename(c: CodebookCode) {
  renaming.value = c.id;
  draft.value = c.label;
  await nextTick();
  field.value[0]?.focus();
  field.value[0]?.select();
}
async function endRename(c: CodebookCode, keep: boolean) {
  if (renaming.value !== c.id) return;
  renaming.value = null;
  const now = draft.value.trim();
  if (!keep || !now || now === c.label) return;
  const map = p.mapsNaming(c).length === 1;
  if (await p.renameCode(c, now)) p.ctx.notify(S.renamed(c.label, now, map));
}

// A new code at the project's top.
const adding = ref(false);
const newName = ref('');
const newField = ref<HTMLInputElement | null>(null);
async function startAdd() {
  adding.value = true;
  newName.value = '';
  await nextTick();
  newField.value?.focus();
}
async function add() {
  const label = newName.value.trim();
  adding.value = false;
  newName.value = '';
  if (label) await p.addCode(label);
}

/** The codes a code may go under, or be merged into: the project's but it and those under it. */
const othersThan = (c: CodebookCode) => {
  const below = new Set(codesUnder(p.codes.value, c.id).map((x) => x.id));
  return p.codes.value.filter((x) => x.id !== c.id && !below.has(x.id));
};
const indented = (c: { label: string; depth: number }) => `${' '.repeat(c.depth * 2)}${c.label}`;

async function chooseUnder(c: CodebookCode, at: HTMLElement) {
  const to = await p.ctx.window.choose<string>([{ label: S.projectTop, value: '' }, ...othersThan(c).map((x) => ({ label: indented(x), value: x.id, swatch: x.color, checked: x.id === c.broader }))], { at });
  if (to !== null) await p.moveCode(c, to || null);
}
async function chooseMerge(c: CodebookCode, at: HTMLElement) {
  const id = await p.ctx.window.choose<string>(othersThan(c).map((x) => ({ label: indented(x), value: x.id, swatch: x.color })), { at });
  const into = id ? p.codes.value.find((x) => x.id === id) : null;
  if (!into) return;
  const mine = p.mapsNaming(c).length === 1;
  const theirs = p.mapsNaming(into).length === 1;
  if (!(await p.ctx.window.confirm(S.mergeAsk(c.label, into.label, mine && theirs ? 'fold' : mine ? 'keep' : 'none'), S.mergeOk, true))) return;
  const said = await p.mergeCode(c, into);
  if (said) p.ctx.notify(said);
}

// A code split: the new codes' names, and where they go; then its passages sorted among them.
const splitting = ref<string | null>(null);
const splitNames = ref<string[]>(['', '']);
const splitUnder = ref(true);
function startSplit(c: CodebookCode) {
  sorting.value = null;
  splitting.value = c.id;
  splitNames.value = ['', ''];
  splitUnder.value = true;
}
async function split(c: CodebookCode) {
  const ids = await p.splitCode(c, splitNames.value, splitUnder.value);
  splitting.value = null;
  if (ids.length) sorting.value = { code: c.id, into: ids };
}
/** The code whose passages are being sorted, and the codes offered for them (those made by a split, else those under it). */
const sorting = ref<{ code: string; into: string[] } | null>(null);
function startSort(c: CodebookCode) {
  splitting.value = null;
  sorting.value = { code: c.id, into: p.codes.value.filter((x) => x.broader === c.id).map((x) => x.id) };
}
const sortInto = computed(() => (sorting.value ? sorting.value.into.map((id) => p.codes.value.find((x) => x.id === id)).filter((x): x is CodebookCode & { depth: number } => !!x) : []));

async function actions(r: CodeRow, at: HTMLElement) {
  const c = r.code;
  await p.ctx.window.menu(at, [
    { label: S.rename, run: () => void startRename(c) },
    { label: S.moveUnder, run: () => void chooseUnder(c, at) },
    { label: S.mergeInto, run: () => void chooseMerge(c, at) },
    { label: S.split, run: () => startSplit(c) },
    { label: S.sortPassages, run: () => startSort(c), disabled: !r.own },
    { label: S.showPassages, run: () => p.codebook?.retrieve(c.id), divided: true },
  ]);
}

// Dragged onto another code: put under it; onto the head: at the project's top.
const dragged = ref<string | null>(null);
const over = ref<string | null>(null);
function drop(target: string | null) {
  const c = p.codes.value.find((x) => x.id === dragged.value);
  dragged.value = null;
  over.value = null;
  if (c && target !== c.id) void p.moveCode(c, target);
}
</script>

<template>
  <div class="khaani-view khaani-page khaani-codes-page" data-testid="khaani-codes-page">
    <header class="khaani-page-head" data-line="concepts">
      <nav class="khaani-crumbs" :aria-label="S.where">
        <button type="button" class="khaani-link" data-testid="khaani-crumb:dashboard" @click="p.showDashboard($event)">{{ p.name }}</button>
        <span aria-hidden="true">›</span>
        <button type="button" class="khaani-link" data-testid="khaani-crumb:concepts" @click="p.showLine('concepts', $event)">{{ concepts.label }}</button>
      </nav>
      <div class="khaani-head">
        <h2>{{ S.codes }} <span v-if="p.root.value" class="khaani-count">{{ p.codes.value.length }}</span></h2>
        <input v-model="text" class="khaani-filter" type="search" :placeholder="S.filterCodes" :aria-label="S.filterCodes" />
      </div>
      <p class="khaani-about">{{ S.codesAbout }}</p>
    </header>

    <p v-if="!data" class="khaani-muted">{{ S.loading }}</p>
    <p v-else-if="!data.project" class="khaani-muted">{{ S.notProject }}</p>
    <p v-else-if="!p.codebook" class="khaani-muted">{{ S.codingOff }}</p>
    <p v-else-if="!p.root.value" class="khaani-muted">{{ data.project.code ? S.codeGone : S.noCode }}</p>
    <template v-else>
      <div class="khaani-codes-bar">
        <label>{{ S.show }}
          <select v-model="filter" class="khaani-kind-choice" data-testid="khaani-codes-filter">
            <option v-for="(label, f) in S.codeFilters" :key="f" :value="f">{{ label }}</option>
          </select>
        </label>
        <label>{{ S.order }}
          <select v-model="order" class="khaani-kind-choice" data-testid="khaani-codes-order">
            <option v-for="(label, o) in S.codeOrders" :key="o" :value="o">{{ label }}</option>
          </select>
        </label>
        <button type="button" class="khaani-add" :title="S.addCode(p.root.value.label)" :aria-label="S.addCode(p.root.value.label)" data-testid="khaani-codes-add" @click="startAdd">＋</button>
      </div>
      <input v-if="adding" ref="newField" v-model="newName" class="khaani-new" :placeholder="S.codePlaceholder" @keydown.enter.prevent="add" @keydown.escape.prevent="adding = false" @blur="add" />

      <div class="khaani-code-table" role="table" :aria-label="S.codes">
        <div class="khaani-code-tr khaani-code-th" role="row" :class="{ 'khaani-drop': over === '' }" @dragover.prevent="dragged && (over = '')" @dragleave="over = null" @drop.prevent="drop(null)">
          <span role="columnheader">{{ S.codeHead }}</span>
          <span role="columnheader" class="khaani-code-uses">{{ S.usesHead }}</span>
          <span role="columnheader">{{ S.mapHead }}</span>
          <span />
        </div>
        <p v-if="!shown.length" class="khaani-muted">{{ rows.length ? S.noMatch : S.noCodes }}</p>
        <template v-for="r in shown" :key="r.code.id">
          <div
            class="khaani-code-tr"
            role="row"
            :class="{ 'khaani-drop': over === r.code.id }"
            :data-testid="`khaani-code-row:${r.code.label}`"
            :draggable="renaming !== r.code.id"
            @dragstart="dragged = r.code.id"
            @dragend="dragged = null; over = null"
            @dragover.prevent="dragged && dragged !== r.code.id && (over = r.code.id)"
            @dragleave="over === r.code.id && (over = null)"
            @drop.prevent="drop(r.code.id)"
          >
            <span role="cell" class="khaani-code-name" :style="{ paddingLeft: flat ? '0' : `${r.code.depth * 16}px` }">
              <button v-if="!flat && r.children" type="button" class="khaani-fold" :aria-expanded="!folded.has(r.code.id)" :title="folded.has(r.code.id) ? S.unfold(r.code.label) : S.fold(r.code.label)" @click="toggle(r.code.id)">{{ folded.has(r.code.id) ? '▸' : '▾' }}</button>
              <span v-else class="khaani-fold" aria-hidden="true" />
              <span class="khaani-code-swatch" :style="{ backgroundColor: r.code.color ?? 'var(--muted)' }" />
              <input
                v-if="renaming === r.code.id"
                ref="field"
                v-model="draft"
                class="khaani-new khaani-code-rename"
                data-testid="khaani-code-rename"
                @keydown.enter.prevent="endRename(r.code, true)"
                @keydown.escape.prevent="endRename(r.code, false)"
                @blur="endRename(r.code, true)"
              />
              <span v-else class="khaani-code-label" @dblclick="startRename(r.code)">{{ r.code.label }}</span>
              <span v-if="r.code.synonyms?.length" class="khaani-muted khaani-code-synonyms" :title="S.synonymsAbout">{{ S.synonyms(r.code.synonyms) }}</span>
            </span>
            <span role="cell" class="khaani-code-uses">
              <button type="button" class="khaani-link" :class="{ 'khaani-quiet': !r.own }" :title="S.usesAbout(r.code.label)" data-testid="khaani-code-uses" @click="p.codebook?.retrieve(r.code.id)">{{ S.uses(r.own) }}</button>
              <span v-if="r.children && (flat || folded.has(r.code.id)) && r.total !== r.own" class="khaani-muted"> · {{ S.inAll(r.total) }}</span>
            </span>
            <span role="cell" class="khaani-code-map">
              <template v-if="r.maps.length === 1">
                <button type="button" class="khaani-item-link" data-testid="khaani-code-map" @click="p.open(r.maps[0]!.path, $event)">{{ r.maps[0]!.title }}</button>
                <span v-if="mismatched(r)" class="khaani-warn khaani-code-mismatch" data-testid="khaani-code-mismatch">
                  <button type="button" class="khaani-link" data-testid="khaani-map-as-code" @click="p.nameMap(r.maps[0]!.path, r.code.label, r.code.id)">{{ S.nameMapAsCode }}</button>
                  ·
                  <button type="button" class="khaani-link" data-testid="khaani-code-as-map" @click="p.renameCode(r.code, r.maps[0]!.title)">{{ S.nameCodeAsMap }}</button>
                </span>
              </template>
              <template v-else-if="r.maps.length > 1">
                <span class="khaani-warn">{{ S.severalMaps(r.maps.length) }}</span>
                <button v-for="m in r.maps" :key="m.path" type="button" class="khaani-item-link" @click="p.open(m.path, $event)">{{ m.title }}</button>
              </template>
              <template v-else>
                <span class="khaani-muted">{{ S.noMap }}</span>
                <button type="button" class="khaani-link" :title="S.writeMapAbout(r.code.label)" data-testid="khaani-code-write-map" @click="p.writeMap(r.code)">{{ S.writeMap }}</button>
              </template>
            </span>
            <span role="cell">
              <button type="button" class="khaani-link khaani-code-more" :aria-label="S.actions(r.code.label)" :title="S.actions(r.code.label)" data-testid="khaani-code-actions" @click="actions(r, $event.currentTarget as HTMLElement)">⋯</button>
            </span>
          </div>

          <form v-if="splitting === r.code.id" class="khaani-code-panel" data-testid="khaani-code-split" @submit.prevent="split(r.code)">
            <p class="khaani-code-panel-head">{{ S.splitHead(r.code.label) }}</p>
            <input v-for="(_, k) in splitNames" :key="k" v-model="splitNames[k]" class="khaani-new" :placeholder="S.splitName(k + 1)" :autofocus="k === 0" />
            <button type="button" class="khaani-link" @click="splitNames.push('')">{{ S.splitAnother }}</button>
            <label><input v-model="splitUnder" type="radio" :value="true" /> {{ S.splitUnder(r.code.label) }}</label>
            <label><input v-model="splitUnder" type="radio" :value="false" /> {{ S.splitBeside(r.code.label) }}</label>
            <div class="khaani-code-panel-actions">
              <button type="submit" class="khaani-step-do" :disabled="!splitNames.some((x) => x.trim())">{{ S.splitOk }}</button>
              <button type="button" class="khaani-link" @click="splitting = null">{{ S.cancel }}</button>
            </div>
          </form>
          <PassageSorter v-if="sorting?.code === r.code.id" :p="p" :code="r.code" :into="sortInto" @done="sorting = null" />
        </template>
      </div>

      <section v-if="loose.length" class="khaani-kind" data-kind="concept-map">
        <h4>{{ S.mapsWithoutCode }} <span class="khaani-count">{{ loose.length }}</span></h4>
        <ul class="khaani-items">
          <li v-for="m in loose" :key="m.path" class="khaani-item">
            <button type="button" class="khaani-item-link" @click="p.open(m.path, $event)">{{ m.title }}</button>
            <button type="button" class="khaani-link" @click="p.codeForMap(m)">{{ S.makeItsCode }}</button>
            <select class="khaani-kind-choice" :aria-label="S.chooseCode" @change="p.setMapCode(m.path, ($event.target as HTMLSelectElement).value)">
              <option value="">{{ S.chooseCode }}</option>
              <option v-for="c in p.codes.value" :key="c.id" :value="c.id">{{ indented(c) }}</option>
            </select>
          </li>
        </ul>
      </section>
    </template>
  </div>
</template>
