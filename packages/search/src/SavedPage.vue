<script setup lang="ts">
// A saved search shown as a list (0220): a page of Search's own in the main area, named by the search. Every file the
// search finds (up to a thousand: Search's list), its title and folder, and a column for each property a condition is
// on with the file's value for it, as the results show them. A heading sorts by its column (again: the other way). A
// row opens its file (⌘: in a tab). Searched again as the workspace's files change, and on Refresh.
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue';
import { openIn, type PageContext, type PageTabFrame } from '@kuraa-writer/feature-kit/client';
import type { SearchResult } from './search.js';
import { S } from './strings.js';
import { SEARCH } from './routes.js';

const props = defineProps<{ ctx: PageContext; tab: PageTabFrame }>();

const arg = props.tab.arg() as { query?: unknown; title?: unknown } | null;
const query = typeof arg?.query === 'string' ? arg.query : '';
const name = typeof arg?.title === 'string' && arg.title ? arg.title : query;

const result = shallowRef<SearchResult | null>(null);
const error = shallowRef<{ text: string; details: string | null } | null>(null);
const loading = ref(false);
let asked = 0;

async function load() {
  const n = ++asked;
  loading.value = true;
  try {
    const r = await props.ctx.route(SEARCH, { query: { q: query, list: '1' } });
    if (n !== asked) return;
    result.value = r;
    error.value = null;
  } catch (e) {
    if (n === asked) error.value = props.ctx.explain(e);
  } finally {
    if (n === asked) loading.value = false;
  }
}
void load();
// The files changed: searched again, after a moment (several changes at once, one search).
let timer: ReturnType<typeof setTimeout> | undefined;
const stopChange = props.tab.navigation.onChange(() => {
  clearTimeout(timer);
  timer = setTimeout(() => void load(), 500);
});
onBeforeUnmount(() => {
  stopChange();
  clearTimeout(timer);
});

const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);
const folderOf = (path: string) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '');

/** The properties its conditions are on that some file has a value for, in the order the query names them. */
const keys = computed(() => {
  const had = new Set((result.value?.files ?? []).flatMap((f) => (f.values ?? []).map((v) => v.key)));
  return [...new Set((result.value?.conditions ?? []).map((c) => c.key))].filter((k) => had.has(k));
});
interface Row {
  path: string;
  title: string;
  folder: string;
  values: Map<string, string>;
}
const rows = computed<Row[]>(() =>
  (result.value?.files ?? []).map((f) => ({ path: f.path, title: f.title || nameOf(f.path), folder: folderOf(f.path), values: new Map((f.values ?? []).map((v) => [v.key, v.value])) })),
);

/** The column sorted by ('title', 'folder', or a property's key), and which way; none: as the search found them. */
const sort = ref<{ by: string; down: boolean } | null>(null);
function sortBy(by: string) {
  sort.value = sort.value?.by === by ? { by, down: !sort.value.down } : { by, down: false };
}
const cell = (r: Row, by: string) => (by === 'title' ? r.title : by === 'folder' ? r.folder : (r.values.get(by) ?? ''));
const compare = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }).compare;
const sorted = computed(() => {
  const s = sort.value;
  if (!s) return rows.value;
  // Those without a value last, whichever way.
  return [...rows.value].sort((a, b) => {
    const x = cell(a, s.by);
    const y = cell(b, s.by);
    if (!x || !y) return !x && !y ? 0 : !x ? 1 : -1;
    return s.down ? compare(y, x) : compare(x, y);
  });
});
const ariaSort = (by: string) => (sort.value?.by !== by ? 'none' : sort.value.down ? 'descending' : 'ascending');
const columns = computed(() => [{ by: 'title', label: S.listTitle }, { by: 'folder', label: S.listFolder }, ...keys.value.map((k) => ({ by: k, label: k }))]);
</script>

<template>
  <div class="saved-page" data-testid="saved-page">
    <header class="saved-head">
      <h2 data-testid="saved-name">{{ name }}</h2>
      <code class="saved-query" data-testid="saved-query">{{ query }}</code>
      <span v-if="result" class="saved-count" data-testid="saved-count">{{ result.files.length ? S.listFound(result.files.length, result.truncated) : S.listNothing }}</span>
      <span v-else-if="loading" class="saved-count">{{ S.searching }}</span>
      <button type="button" class="saved-refresh" :disabled="loading" data-testid="saved-refresh" @click="load">{{ S.refresh }}</button>
    </header>
    <div v-if="error" class="banner warn" role="alert" data-testid="error">
      <span>{{ error.text }}</span>
      <details v-if="error.details" class="error-details">
        <summary>{{ S.details }}</summary>
        <pre>{{ error.details }}</pre>
      </details>
    </div>
    <table v-if="result && result.files.length" class="saved-list" data-testid="saved-list">
      <thead>
        <tr>
          <th v-for="c in columns" :key="c.by" scope="col" :aria-sort="ariaSort(c.by)">
            <button type="button" :title="S.sortBy(c.label)" :data-testid="`saved-sort:${c.by}`" @click="sortBy(c.by)">
              {{ c.label }}<span v-if="sort?.by === c.by" aria-hidden="true">{{ sort.down ? ' ↓' : ' ↑' }}</span>
            </button>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="r in sorted" :key="r.path" :data-testid="`saved-row:${r.path}`">
          <td><button type="button" class="saved-open" :title="r.path" data-testid="saved-open" @click="tab.navigation.open(r.path, { in: openIn($event) })">{{ r.title }}</button></td>
          <td class="saved-muted">{{ r.folder || S.topLevel }}</td>
          <td v-for="k in keys" :key="k" :data-testid="`saved-value:${k}`">{{ r.values.get(k) ?? '' }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style>
.saved-page { padding: var(--sp-14) var(--sp-20) var(--sp-30); font-size: var(--fs-13); overflow: auto; height: 100%; box-sizing: border-box; }
.saved-head { display: flex; align-items: baseline; gap: var(--sp-12); flex-wrap: wrap; margin-bottom: 10px; }
.saved-head h2 { margin: 0; font-size: var(--fs-18); }
.saved-query { font-family: var(--mono); font-size: var(--fs-12); color: var(--muted); overflow-wrap: anywhere; }
.saved-count { font-size: var(--fs-12); color: var(--muted); font-variant-numeric: tabular-nums; }
.saved-refresh { margin-left: auto; font-size: var(--fs-12); padding: var(--sp-3) var(--sp-10); }
.saved-list { border-collapse: collapse; width: 100%; }
.saved-list th { text-align: left; font-size: var(--fs-11); font-weight: 600; color: var(--muted); border-bottom: 1px solid var(--border); padding: 0; }
.saved-list th button { border: 0; background: none; padding: var(--sp-4) var(--sp-6); font: inherit; color: inherit; cursor: pointer; white-space: nowrap; }
.saved-list th button:hover { color: var(--text); }
.saved-list td { padding: var(--sp-3) var(--sp-6); border-bottom: 1px solid color-mix(in srgb, var(--border) 60%, transparent); vertical-align: baseline; }
.saved-open { border: 0; background: none; padding: 0; font: inherit; color: inherit; text-align: left; cursor: pointer; }
.saved-open:hover { color: var(--accent); text-decoration: underline; }
.saved-muted { color: var(--muted); }
</style>
