<script setup lang="ts">
// A saved search shown as a list (0220): a page of Search's own in the main area, named by the search. Every file the
// search finds (up to a thousand: Search's list), its title and folder, and a column for each property a condition is
// on with the file's value for it, as the results show them. A heading sorts by its column (again: the other way). A
// row opens its file (⌘: in a tab). Searched again as the workspace's files change (their text too, as Search's host part
// tells: 0593), and on Refresh.
//
// A document's value is changed where it is listed (1117): pressed, it is a box of its kind, as in a document set, and
// is written in the document's header. While something is changed here the list stays as it is, a row that no longer
// fits its conditions too, and is searched again once the pointer and the focus have left it.
import { computed, nextTick, onBeforeUnmount, ref, shallowRef } from 'vue';
import { KURAA_DOCUMENTS, openIn, type PageContext, type PageTabFrame } from '@kuraa-writer/page-kit';
import { useForHost } from '@kuraa-writer/feature-ui';
import FieldInput from '@kuraa-writer/feature-ui/FieldInput.vue';
import type { SearchResult } from './search.js';
import type { EditableField, PropertyList } from './properties.js';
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
// The files changed: searched again, after a moment (several changes at once, one search), or once the list is left.
let timer: ReturnType<typeof setTimeout> | undefined;
const later = () => {
  if (held) return;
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

/** The properties its conditions are on that some file has a value for, or may be given one, in the order the query names them. */
const keys = computed(() => {
  const had = new Set((result.value?.files ?? []).flatMap((f) => [...(f.values ?? []), ...(f.fields ?? [])].map((v) => v.key)));
  return [...new Set((result.value?.conditions ?? []).map((c) => (c.key === 'has' ? c.value : c.key)))].filter((k) => had.has(k));
});
interface Row {
  path: string;
  title: string;
  folder: string;
  values: Map<string, string>;
  fields: Map<string, EditableField>;
}
const rows = computed<Row[]>(() =>
  (result.value?.files ?? []).map((f) => ({ path: f.path, title: f.title || nameOf(f.path), folder: folderOf(f.path), values: new Map((f.values ?? []).map((v) => [v.key, v.value])), fields: new Map((f.fields ?? []).map((v) => [v.key, v])) })),
);

// ── Values changed where they are listed (1117) ──────────────────────────────
type Value = EditableField['value'];
/** Whether you may change the workspace's files: without it, its values are only shown. */
const mayChange = ref(false);
void props.ctx.files.mayMakeIn('').then((may) => (mayChange.value = may));
/** What was changed here since the list was last searched for, by path and column. */
const changed = shallowRef(new Map<string, Value>());
const at = (r: Row, key: string) => JSON.stringify([r.path, key]);
/** A cell's field as it stands: as found, or as changed here since. */
function fieldOf(r: Row, key: string): EditableField | null {
  const f = r.fields.get(key);
  if (!f || !changed.value.has(at(r, key))) return f ?? null;
  const { imputed: _, ...rest } = f;
  return { ...rest, value: changed.value.get(at(r, key))! };
}
const kindIn = computed(() => {
  const list = properties.value.value;
  return new Map((list?.fields ?? []).map((p) => [p.key.toLowerCase(), p]));
});
/** What a field is: as its set says, else as its value is, else as the workspace's others of its name are. */
function kindOf(f: EditableField): NonNullable<EditableField['kind']> {
  if (f.kind) return f.kind;
  const others = kindIn.value.get(f.field.toLowerCase())?.kind;
  if (Array.isArray(f.value)) return 'tags';
  if (typeof f.value === 'boolean') return 'checkbox';
  if (typeof f.value === 'number') return 'number';
  // A text among days, numbers or lists is a text, but for a day written as one.
  if (typeof f.value === 'string') return others === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(f.value) ? 'date' : 'text';
  return others ?? 'text';
}
/** A row's values: each with the field it may be changed by, where it may. */
const cells = (r: Row) =>
  keys.value.map((key) => {
    const field = mayChange.value ? fieldOf(r, key) : null;
    return { key, label: propertyName(key, properties.value.value ?? null), field, kind: field && kindOf(field) };
  });
const offeredFor = (f: EditableField) => kindIn.value.get(f.field.toLowerCase())?.values.map((v) => v.value);
const shown = (v: Value) => (v === null ? '' : Array.isArray(v) ? v.join(', ') : typeof v === 'number' ? v.toLocaleString('en') : String(v));

/** The cell being changed, and the table it is in. */
const editing = ref<string | null>(null);
const table = ref<HTMLElement | null>(null);
async function edit(r: Row, key: string) {
  hold();
  editing.value = at(r, key);
  await nextTick();
  table.value?.querySelector<HTMLElement>('.search-saved-editing input, .search-saved-editing select')?.focus();
}
/** The focus gone from the cell being changed: as it reads again. */
function left(e: FocusEvent) {
  if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) editing.value = null;
}
/** The changes on their way to their documents: the list is searched again after them. */
let writing: Promise<unknown> = Promise.resolve();
function change(r: Row, key: string, value: Value) {
  const f = r.fields.get(key);
  if (!f) return;
  hold();
  changed.value = new Map(changed.value).set(at(r, key), value);
  const written = props.ctx.service(KURAA_DOCUMENTS).setHeader(r.path, { [f.field]: value }).catch((e: unknown) => {
    const was = new Map(changed.value);
    was.delete(at(r, key));
    changed.value = was;
    props.ctx.notify(S.notChanged(r.title, props.ctx.explain(e).text), 'warn');
  });
  writing = Promise.all([writing, written]);
}
/** Whether the list stays as it is, something being changed in it. */
let held = false;
function hold() {
  held = true;
  clearTimeout(timer);
}
/** The pointer or the focus gone from the list: searched again, once neither is in it. */
async function letGo(e: MouseEvent | FocusEvent) {
  if (!held) return;
  const list = e.currentTarget as HTMLElement;
  const to = e.relatedTarget as Node | null;
  if (e.type === 'focusout' ? list.contains(to) || list.matches(':hover') : list.contains(document.activeElement)) return;
  held = false;
  await writing;
  await load();
  if (!held) changed.value = new Map();
}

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
    <table v-if="result && result.files.length" ref="table" class="search-saved-list" data-testid="saved-list" @mouseleave="letGo" @focusout="letGo">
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
          <td v-for="c in cells(r)" :key="c.key" :data-testid="`saved-value:${c.key}`">
            <template v-if="!c.field">{{ r.values.get(c.key) ?? '' }}</template>
            <div v-else-if="c.kind === 'checkbox' || editing === at(r, c.key)" class="search-saved-editing" @focusout="left">
              <FieldInput :kind="c.kind!" :value="c.field.value" :imputed="c.field.imputed" :options="c.field.options" :suggestions="offeredFor(c.field)" :label="c.label" testid="saved-input" @set="(v) => change(r, c.key, v)" />
            </div>
            <button v-else type="button" :class="['search-saved-value', { 'search-saved-default': c.field.imputed || !shown(c.field.value) }]" :title="S.change(c.label, r.title)" data-testid="saved-change" @click="edit(r, c.key)">{{ shown(c.field.value) || S.noValue }}</button>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
