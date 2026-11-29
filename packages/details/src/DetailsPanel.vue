<script setup lang="ts">
// The Details panel (0094): the open document's synopsis, label, status and
// keywords, as its header has them; each saved to the header as it is left
// (Enter, or choosing), as one edit everyone sees and that can be undone.
// Suggestions: the labels and keywords the workspace already uses, and its
// statuses.
import { computed, onBeforeUnmount, ref } from 'vue';
import type { FeaturePanelContext } from '@kuraa/feature-kit/client';
import { detailsOf, keywordsOf, type Details } from './details.js';
import { remember, statusesOf, used } from './store.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: FeaturePanelContext }>();
const ctx = props.ctx;

const path = ref<string | null>(null);
const hasHeader = ref(false);
const synopsis = ref('');
const label = ref('');
const status = ref('');
const keywords = ref('');
/** What the header said when last read: a field is read again only if it changed there, not while it is being typed in. */
let shown: Details | null = null;

/** What is typed here and not yet in the header (a field is saved as it is left, and may not have been): by field, or null. */
function typed(): { [key: string]: unknown } | null {
  if (!shown) return null;
  const now: Details = { synopsis: synopsis.value.trim() || null, label: label.value.trim() || null, status: status.value.trim() || null, keywords: keywordsOf(keywords.value) };
  const fields: { [key: string]: unknown } = {};
  for (const k of ['synopsis', 'label', 'status', 'keywords'] as const) if (JSON.stringify(now[k]) !== JSON.stringify(shown[k])) fields[k] = now[k];
  return Object.keys(fields).length ? fields : null;
}

/**
 * The panel closing (Esc), or another document opened, with something typed in a field not yet left (0136): kept, as
 * leaving the field would have kept it. Into the open document where it is still the one; else through the host,
 * by its path.
 */
function keepTyped() {
  const was = path.value;
  const fields = typed();
  if (!was || !fields) return;
  shown = null;
  const header = ctx.path() === was ? ctx.header() : null;
  if (header) header.set(fields);
  else void ctx.host.documents.setHeader(was, fields).catch(() => ctx.notify(S.notKept(was), 'warn'));
}

function read() {
  const p = ctx.path();
  if (p !== path.value) keepTyped();
  const header = ctx.header();
  hasHeader.value = !!header;
  const d = header ? detailsOf((k) => header.get(k)) : null;
  const other = p !== path.value;
  path.value = p;
  if (!d) {
    // (The same document with no header to read just now, its editor going or not yet ready: what it last said is
    // still what the fields are compared with, so what is typed in them can be kept as another document opens.)
    if (other) shown = null;
    return;
  }
  // Another document, or a field changed in the header (by someone else, or undone): shown as it is.
  if (other || shown?.synopsis !== d.synopsis) synopsis.value = d.synopsis ?? '';
  if (other || shown?.label !== d.label) label.value = d.label ?? '';
  if (other || shown?.status !== d.status) status.value = d.status ?? '';
  if (other || JSON.stringify(shown?.keywords) !== JSON.stringify(d.keywords)) keywords.value = d.keywords.join(', ');
  shown = d;
}
const stop = ctx.onDocument(read);
const first = setTimeout(read, 50);
read();
onBeforeUnmount(() => {
  stop();
  clearTimeout(first);
  keepTyped();
});

/** One field to the header, if it changed. */
function save(key: 'synopsis' | 'label' | 'status' | 'keywords') {
  const header = ctx.header();
  const p = ctx.path();
  if (!header || !p || !shown) return;
  const value = key === 'keywords' ? keywordsOf(keywords.value) : { synopsis, label, status }[key].value.trim() || null;
  const was = shown[key];
  if (JSON.stringify(was) === JSON.stringify(key === 'keywords' ? value : value ?? null)) return;
  header.set({ [key]: value });
  read();
  if (shown) remember(ctx, p, shown);
}

const statuses = computed(() => {
  const list = statusesOf(ctx);
  return status.value && !list.includes(status.value) ? [...list, status.value] : list;
});
const labels = computed(() => used((d) => [d.label]));
const knownKeywords = computed(() => used((d) => d.keywords));
</script>

<template>
  <div class="details-panel" data-testid="details-panel">
    <p v-if="!path" class="details-about">{{ S.noDocument }}</p>
    <p v-else-if="!hasHeader" class="details-about">{{ S.noHeader }}</p>
    <template v-else>
      <label class="details-field">
        <span>{{ S.synopsis }}</span>
        <textarea v-model="synopsis" rows="4" :placeholder="S.synopsisPlaceholder" data-testid="details-synopsis" @change="save('synopsis')" />
      </label>
      <label class="details-field">
        <span>{{ S.label }}</span>
        <input v-model="label" type="text" list="details-labels" :placeholder="S.labelPlaceholder" data-testid="details-label" @change="save('label')" @keydown.enter="save('label')" />
        <datalist id="details-labels"><option v-for="l in labels" :key="l" :value="l" /></datalist>
      </label>
      <label class="details-field">
        <span>{{ S.status }}</span>
        <select v-model="status" data-testid="details-status" @change="save('status')">
          <option value="">{{ S.noStatus }}</option>
          <option v-for="s in statuses" :key="s" :value="s">{{ s }}</option>
        </select>
      </label>
      <label class="details-field">
        <span>{{ S.keywords }}</span>
        <input v-model="keywords" type="text" list="details-keywords" :placeholder="S.keywordsPlaceholder" data-testid="details-keywords" @change="save('keywords')" @keydown.enter="save('keywords')" />
        <datalist id="details-keywords"><option v-for="k in knownKeywords" :key="k" :value="k" /></datalist>
      </label>
      <p class="details-about">{{ S.about }}</p>
    </template>
  </div>
</template>

<style>
.details-panel { display: grid; gap: 12px; padding: 10px 12px; align-content: start; }
.details-field { display: grid; gap: 3px; }
.details-field > span { color: var(--muted); font-size: 12px; }
.details-field > textarea { resize: vertical; font: inherit; }
.details-about { margin: 0; color: var(--muted); font-size: 12px; }
</style>
