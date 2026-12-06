<script setup lang="ts">
// The history panel (0317): the open document's versions; one is shown in the document's place, read only, by the
// core (to compare with now, and restore). The host's own saves are grouped into editing sessions, opened to see each
// save; named versions and merges stand on their own. It stays open while a version is shown, and lists again as the
// history has a version more.
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue';
import type { DocumentVersion, PageContext, SurfaceFrame } from '@kuraa-writer/feature-kit/client';
import { groupHistory, partsOf, peopleOf } from './history.js';
import { S, when } from './strings.js';

const props = defineProps<{ ctx: PageContext; surface: SurfaceFrame }>();
const ctx = props.ctx;
/** The open document, as the surface's frame has it (beside the document, it has one). */
const doc = props.surface.document!;
const documents = ctx.service('kuraa.documents');

const path = ref(doc.path());
const viewing = ref(doc.shownVersion());
const versions = shallowRef<DocumentVersion[]>([]);
const error = ref<string | null>(null);

let asked = 0;
/** The open document's versions, the last asked for winning; another file's never offered while this one's load. */
async function load() {
  const p = path.value;
  const n = ++asked;
  if (!p) {
    versions.value = [];
    return;
  }
  try {
    const list = await documents.history(p);
    if (n !== asked) return;
    versions.value = list;
    error.value = null;
  } catch (e) {
    if (n === asked) error.value = ctx.explain(e).text;
  }
}
const offDocument = doc.onChange(() => {
  viewing.value = doc.shownVersion();
  const p = doc.path();
  if (p === path.value) return;
  path.value = p;
  versions.value = [];
  void load();
});
const offHistory = documents.onHistory(() => void load());
onBeforeUnmount(() => {
  offDocument();
  offHistory();
});
void load();

const people = (v: DocumentVersion) => peopleOf([v]);
/**
 * What a version is called in the list: a named one by its name; a merge, or a save the host made, by what happened,
 * in words rather than its message.
 */
const title = (v: DocumentVersion) => {
  if (v.kind === 'merge') return S.merged;
  if (v.kind === 'not-kept') return S.notKept(v.author.name);
  if (v.kind === 'autosave') {
    const parts = partsOf([v]);
    return parts.length ? S.savedParts(parts.join(', ')) : S.saved;
  }
  return v.subject;
};
const entries = computed(() => groupHistory(versions.value));
const open = ref(new Set<string>());
function toggle(id: string) {
  const next = new Set(open.value);
  if (!next.delete(id)) next.add(id);
  open.value = next;
}
const latest = computed(() => versions.value[0]?.id);
const summary = (vs: DocumentVersion[]) => {
  const parts = partsOf(vs);
  const shown = parts.length > 3 ? S.more(parts.slice(0, 3).join(', '), parts.length - 3) : parts.join(', ');
  return S.saves(vs.length, shown);
};
/** Show a version in the document's place, or (chosen again) the document. */
const show = (v: DocumentVersion) => doc.showVersion(viewing.value === v.id ? null : v);
</script>

<template>
  <p v-if="!path" class="history-empty">{{ S.openFile }}</p>
  <p v-if="error" class="history-error" role="alert">{{ error }}</p>
  <ol class="history" data-testid="history">
    <template v-for="e in entries" :key="e.kind === 'session' ? e.id : e.version.id">
      <li v-if="e.kind === 'version'" :class="['history-' + e.version.kind, { selected: viewing === e.version.id }]">
        <button type="button" @click="show(e.version)">
          <span class="history-subject">{{ title(e.version) }}</span>
          <span class="history-meta">{{ when(e.version.date) }}{{ e.version.id === latest ? S.latest : '' }}</span>
          <span class="history-people">{{ people(e.version) }}</span>
        </button>
      </li>
      <li v-else class="history-session" data-testid="history-session">
        <button type="button" :aria-expanded="open.has(e.id)" @click="toggle(e.id)">
          <span class="history-subject"><span class="history-caret" aria-hidden="true">{{ open.has(e.id) ? '▾' : '▸' }}</span> {{ summary(e.versions) }}</span>
          <span class="history-meta">{{ when(e.versions[e.versions.length - 1]!.date) }} – {{ when(e.versions[0]!.date) }}{{ e.versions[0]!.id === latest ? S.latest : '' }}</span>
          <span class="history-people">{{ peopleOf(e.versions) }}</span>
        </button>
        <ol v-if="open.has(e.id)" class="history-saves">
          <li v-for="v in e.versions" :key="v.id" :class="{ selected: viewing === v.id }">
            <button type="button" @click="show(v)">
              <span class="history-subject">{{ when(v.date) }}</span>
              <span class="history-meta">{{ people(v) }}{{ partsOf([v]).length ? ` · ${partsOf([v]).join(', ')}` : '' }}</span>
            </button>
          </li>
        </ol>
      </li>
    </template>
  </ol>
</template>

<style>
/* History (0317): editing sessions fold their saves; saves inside are quieter; versions stand out. */
.history { list-style: none; margin: 0; padding: 0 var(--sp-6) var(--sp-12); }
.history li button { display: grid; gap: var(--sp-1); width: 100%; text-align: left; border: 0; border-radius: var(--r-6); padding: var(--sp-6) var(--sp-8); }
.history li.selected button { background: var(--accent-soft); }
.history-subject { font-weight: 600; }
.history-meta, .history-people { font-size: var(--fs-12); color: var(--muted); }
.history-session > button .history-subject { font-weight: 500; }
.history-caret { display: inline-block; width: 1em; color: var(--muted); }
.history-saves { list-style: none; margin: 0 0 4px 14px; padding: 0; border-left: 1px solid var(--border); }
.history-saves .history-subject { font-weight: 400; font-size: var(--fs-13); }
.history-merge .history-subject { font-weight: 500; color: var(--muted); }
.history-not-kept .history-subject { font-style: italic; color: var(--muted); }
.history-empty { margin: 0; padding: var(--sp-8) var(--sp-12); color: var(--muted); }
.history-error { margin: var(--sp-6) var(--sp-8); padding: var(--sp-6) var(--sp-8); border-radius: var(--r-6); background: var(--warn-soft, var(--accent-soft)); }
</style>
