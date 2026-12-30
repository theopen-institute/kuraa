<script setup lang="ts">
// A saved search shown as a list (0220): a page of Search's own in the main area, named by the search. Every file the
// search finds (up to a thousand: Search's list), its title and folder, and a column for each property a condition is
// on with the file's value for it, as the results show them. A heading sorts by its column (again: the other way). A
// row opens its file (⌘: in a tab). Searched again as the workspace's files change (their text too, as Search's host part
// tells: 0593), and on Refresh.
import { computed, onBeforeUnmount, ref } from 'vue';
import { openIn, type PageContext, type PageTabFrame } from '@kuraa-writer/page-kit';
import { useForHost } from '@kuraa-writer/feature-ui';
import type { SearchResult } from './search.js';
import type { PropertyList } from './properties.js';
import { S } from './strings.js';
import { PROPERTIES, SEARCH } from './routes.js';
import { nameOf as propertyName } from './suggest.js';

const props = defineProps<{ ctx: PageContext; tab: PageTabFrame }>();

const arg = props.tab.arg() as { query?: unknown; title?: unknown } | null;
const query = typeof arg?.query === 'string' ? arg.query : '';
const name = typeof arg?.title === 'string' && arg.title ? arg.title : query;

/**
 * The list, through the page's cache of answers (feature-ui's useForHost, 0524): one search at a time, those asked for
 * meanwhile (the files changed again, Refresh) one more after it; the list shown stays while it is searched again, and
 * where that fails.
 */
const asked = useForHost<SearchResult>(['search', 'list', query], () => props.ctx.route(SEARCH, { query: { q: query, list: '1' } }));
const result = computed(() => asked.value.value ?? null);
const error = computed(() => (asked.error.value ? props.ctx.explain(asked.error.value) : null));
const loading = asked.asking;
const load = asked.load;
/** What the workspace's properties are called (GET properties, the panel's answer where it has one): its columns' headings. */
const properties = useForHost<PropertyList>(['search', 'properties'], () => props.ctx.route(PROPERTIES), { freshMs: 15_000 });
// The files changed: searched again, after a moment (several changes at once, one search).
let timer: ReturnType<typeof setTimeout> | undefined;
const later = () => {
  clearTimeout(timer);
  timer = setTimeout(() => void load(), 500);
};
// Not for one file edited alone (0834: a title typed, not yet the host's).
const stopChange = props.tab.navigation.onChange((file) => {
  if (!file) later();
});
const stopMessage = props.ctx.onMessage((m) => {
  if (m && typeof m === 'object' && !Array.isArray(m) && (m as { found?: unknown }).found) later();
});
onBeforeUnmount(() => {
  stopChange();
  stopMessage();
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
/** Its documents shown together (1116), as those chosen in the file list are: offered for two or more. */
const documents = computed(() => rows.value.map((r) => r.path).filter((p) => props.ctx.files.typeOf(p)?.prose));
function openTogether(e: MouseEvent) {
  if (!props.ctx.window.showFiles(documents.value, undefined, { in: openIn(e) })) props.ctx.notify(S.togetherOff, 'warn');
}
const ariaSort = (by: string) => (sort.value?.by !== by ? 'none' : sort.value.down ? 'descending' : 'ascending');
const columns = computed(() => [{ by: 'title', label: S.listTitle }, { by: 'folder', label: S.listFolder }, ...keys.value.map((k) => ({ by: k, label: propertyName(k, properties.value.value ?? null) }))]);
</script>

<template>
  <div class="search-saved-page" data-testid="saved-page">
    <header class="search-saved-head">
      <h2 data-testid="saved-name">{{ name }}</h2>
      <code class="search-saved-query" data-testid="saved-query">{{ query }}</code>
      <span v-if="result?.problem" class="search-saved-count search-problem" data-testid="saved-problem">{{ result.problem }}</span>
      <span v-else-if="result" class="search-saved-count" data-testid="saved-count">{{ result.files.length ? S.listFound(result.files.length, result.truncated) : S.listNothing }}</span>
      <span v-else-if="loading" class="search-saved-count">{{ S.searching }}</span>
      <button v-if="documents.length > 1" type="button" class="search-save" data-testid="saved-together" @click="openTogether">{{ S.together }}</button>
      <button type="button" class="search-saved-refresh" :disabled="loading" data-testid="saved-refresh" @click="load">{{ S.refresh }}</button>
    </header>
    <div v-if="error" class="banner warn" role="alert" data-testid="error">
      <span>{{ error.text }}</span>
      <details v-if="error.details" class="error-details">
        <summary>{{ S.details }}</summary>
        <pre>{{ error.details }}</pre>
      </details>
    </div>
    <table v-if="result && result.files.length" class="search-saved-list" data-testid="saved-list">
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
          <td><button type="button" class="search-saved-open" :title="r.path" data-testid="saved-open" @click="tab.navigation.open(r.path, { in: openIn($event) })">{{ r.title }}</button></td>
          <td class="muted">{{ r.folder || S.topLevel }}</td>
          <td v-for="k in keys" :key="k" :data-testid="`saved-value:${k}`">{{ r.values.get(k) ?? '' }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
