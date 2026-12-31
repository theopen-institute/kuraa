<script setup lang="ts">
// A document's details in the inspector (0094, 0210): its synopsis (one section),
// or its label, status and keywords (another), as its header has them; each saved
// to the header as it is left (Enter, or choosing), as one edit everyone sees and
// that can be undone. Keywords are tags, each in its colour (the workspace's
// choice, else always the same one for its name), added and taken away at once, and
// each dragged onto documents, in the file tree or on a card, to give it to them (1131).
// Suggestions: the labels and keywords the workspace already uses, and its statuses.
import { computed, onBeforeUnmount, ref } from 'vue';
import { KURAA_DOCUMENTS, type PageContext } from '@kuraa-writer/page-kit';
import type { InspectorHere } from '@kuraa-writer/inspector/contract';
import FieldInput from '@kuraa-writer/feature-ui/FieldInput.vue';
import { COLOURS, colourOf, detailsOf, hasDetails, type Details } from './details.js';
import { giveKeyword, keywordColours, namesOf, remember, statusesOf, used } from './store.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: PageContext; here: InspectorHere; part: 'synopsis' | 'details' }>();
const ctx = props.ctx;
const here = props.here;

/** The document it was drawn for: drawn again for another. */
const path = here.path();
const hasHeader = ref(false);
const synopsis = ref('');
const label = ref('');
const status = ref('');
const keywords = ref<string[]>([]);
/** The keywords' box's id, for their name's label: a press on the name goes to the box. */
const keywordsId = `details-keywords-${Math.random().toString(36).slice(2, 9)}`;
/** What the header said when last read: a field is read again only if it changed there, not while it is being typed in. */
let shown: Details | null = null;

/** What is typed here and not yet in the header (a field is saved as it is left, and may not have been): by field, or null. */
function typed(): { [key: string]: unknown } | null {
  if (!shown) return null;
  const fields: { [key: string]: unknown } = {};
  const s = synopsis.value.trim() || null;
  const l = label.value.trim() || null;
  if (props.part === 'synopsis' && s !== shown.synopsis) fields.synopsis = s;
  if (props.part === 'details' && l !== shown.label) fields.label = l;
  return Object.keys(fields).length ? fields : null;
}

/**
 * Taken down (the inspector closed, another document opened) with something typed in a field not yet left (0136):
 * kept, as leaving the field would have kept it. Into the open document where it is still the one; else through the
 * host, by its path.
 */
function keepTyped() {
  const fields = typed();
  if (!path || !fields) return;
  shown = null;
  const header = here.path() === path ? here.header() : null;
  if (header) header.set(fields);
  else void ctx.service(KURAA_DOCUMENTS).setHeader(path, fields).catch(() => ctx.notify(S.notKept(path), 'warn'));
}

function read() {
  if (here.path() !== path) return;
  const header = here.header();
  if (!header) {
    // (Its editor going or not yet ready: what it last said is still what the fields are compared with.)
    if (!shown) hasHeader.value = false;
    return;
  }
  hasHeader.value = true;
  const d = detailsOf((k) => header.get(k));
  // A field changed in the header (by someone else, or undone): shown as it is.
  if (shown?.synopsis !== d.synopsis) synopsis.value = d.synopsis ?? '';
  if (shown?.label !== d.label) label.value = d.label ?? '';
  if (shown?.status !== d.status) status.value = d.status ?? '';
  if (JSON.stringify(shown?.keywords) !== JSON.stringify(d.keywords)) keywords.value = d.keywords;
  shown = d;
}
const stop = here.onDocument(read);
const first = setTimeout(read, 50);
read();
onBeforeUnmount(() => {
  stop();
  clearTimeout(first);
  keepTyped();
});

/** Fields to the header, where they changed. */
function set(fields: Partial<Record<'synopsis' | 'label' | 'status' | 'keywords', string | string[] | null>>) {
  const header = here.path() === path ? here.header() : null;
  if (!header || !path || !shown) return;
  // An empty list is no field at all: taken out of the header, never written as `[]`.
  const none = (v: unknown) => (v === undefined || (Array.isArray(v) && !v.length) ? null : v);
  const changed = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, none(v)]).filter(([k, v]) => JSON.stringify(none(shown![k as keyof Details])) !== JSON.stringify(v)));
  if (!Object.keys(changed).length) return;
  header.set(changed);
  read();
  if (shown) remember(ctx, path, shown);
}
const save = (key: 'synopsis' | 'label' | 'status') => set({ [key]: { synopsis, label, status }[key].value.trim() || null });
const setKeywords = (v: unknown) => {
  keywords.value = Array.isArray(v) ? v.map(String) : [];
  set({ keywords: keywords.value });
};

const statuses = computed(() => {
  const list = statusesOf(ctx);
  return status.value && !list.includes(status.value) ? [...list, status.value] : list;
});
const labels = computed(() => used((d) => [d.label]));
const knownKeywords = computed(() => used((d) => d.keywords));
const dragKeyword = (el: HTMLElement, keyword: string) => ctx.drag.item(el, {
  onFiles: {
    takes: (p) => hasDetails(ctx.files.typeOf(p)),
    drop: (paths) => void giveKeyword(ctx, keyword, paths).then((n) => ctx.notify(S.given(keyword, n)), (e: unknown) => ctx.notify(ctx.explain(e).text, 'warn')),
  },
});
const keywordColour = (k: string) => colourOf(k, keywordColours(ctx));
/** What the label and the status are called here (1118). */
const names = computed(() => namesOf(ctx));

// A keyword's colour, chosen from a few beside its dot: the workspace's, for everyone (Settings, where this person may not).
const choosing = ref<{ keyword: string; top: number; left: number } | null>(null);
function chooseColour(keyword: string, at: HTMLElement) {
  const box = at.getBoundingClientRect();
  choosing.value = choosing.value?.keyword === keyword ? null : { keyword, top: box.bottom + 4, left: Math.max(8, Math.min(box.left - 8, window.innerWidth - 200)) };
}
async function colour(c: string | null) {
  const k = choosing.value?.keyword;
  choosing.value = null;
  if (!k) return;
  const all = { ...keywordColours(ctx) };
  if (c) all[k] = c;
  else delete all[k];
  try {
    await ctx.settings.save({ ...ctx.status().settings, keywordColours: Object.keys(all).length ? all : null });
  } catch (e) {
    ctx.notify(ctx.explain(e).text, 'warn');
  }
}
</script>

<template>
  <p v-if="!hasHeader" class="details-section-quiet">{{ S.noHeader }}</p>
  <label v-else-if="part === 'synopsis'" class="details-section-field details-synopsis">
    <textarea v-model="synopsis" rows="4" :aria-label="S.synopsis" :placeholder="S.synopsisPlaceholder" data-testid="details-synopsis" @change="save('synopsis')" />
  </label>
  <template v-else>
    <label class="details-section-field">
      <span>{{ names.label }}</span>
      <input v-model="label" type="text" :list="`details-labels-${path}`" :placeholder="names.label === S.label ? S.labelPlaceholder : ''" data-testid="details-label" @change="save('label')" @keydown.enter="save('label')" />
      <datalist :id="`details-labels-${path}`"><option v-for="l in labels" :key="l" :value="l" /></datalist>
    </label>
    <label class="details-section-field">
      <span>{{ names.status }}</span>
      <select v-model="status" data-testid="details-status" @change="save('status')">
        <option value="">{{ S.noStatus }}</option>
        <option v-for="s in statuses" :key="s" :value="s">{{ s }}</option>
      </select>
    </label>
    <div class="details-section-field">
      <label :for="keywordsId">{{ S.keywords }}</label>
      <FieldInput
        kind="tags"
        :value="keywords"
        :label="S.keywords"
        :input-id="keywordsId"
        :placeholder="S.keywordsPlaceholder"
        :suggestions="knownKeywords"
        :colour-of="keywordColour"
        :drag-tag="dragKeyword"
        testid="details-keywords"
        @set="setKeywords"
        @colour="chooseColour"
      />
    </div>
    <div v-if="choosing" class="details-colours" :style="{ top: `${choosing.top}px`, left: `${choosing.left}px` }" role="dialog" :aria-label="S.colourOf(choosing.keyword)" data-testid="details-colours" @keydown.esc="choosing = null">
      <button v-for="c in COLOURS" :key="c" type="button" class="details-colour" :style="{ backgroundColor: c }" :aria-label="c" :data-testid="`details-colour-${c}`" @click="colour(c)" />
      <button type="button" class="details-colour-auto" :title="S.colourAuto" data-testid="details-colour-auto" @click="colour(null)">{{ S.colourAuto }}</button>
    </div>
  </template>
</template>
