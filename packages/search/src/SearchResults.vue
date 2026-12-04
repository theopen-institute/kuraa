<script setup lang="ts">
// Search across the workspace: every text file, and open documents as they are being edited (0042, 0124). What is
// found for what is typed in navigation's search field (0156: the sidebar's, in Search's view in its strip, 0176).
// By words (0154): files with every word, in any of its forms, best first, a page at a time, each with its best lines
// (the first few, and the rest when asked for), what was found marked; "quotes" for a phrase as written. Match case: the text exactly
// as typed, file by file, each line in order. Choosing a line opens the file there (the core's openMatch); a file
// found by its title or name alone opens at its start. ↓ from the field, and ↓ and ↑, go through the results; ↑ from the
// first goes back to the field. Conditions on properties (0203: words:>2000, tag:harbour) are shown as read, and each
// file found with its values for them. A PDF's lines (0213) are said by their page; PDFs still being read are counted.
// Suggestions (0217): above what is found, the keys a word being typed may be, or after a key's colon the values in
// use; while nothing is typed, what a search can be narrowed by. One taken is put in the field (its `set`), the cursor
// after it. ↓ from the field reaches them first. Saved searches (0220): while nothing is typed, the workspace's, first,
// each put in the field when chosen, or shown as a list; while something is, Save… keeps it under a name.
import { computed, nextTick, onBeforeUnmount, reactive, ref, shallowRef, watch } from 'vue';
import { openIn, type FeatureSearchContext } from '@kuraa/feature-kit/client';
import type { SearchFile, SearchLine, SearchResult } from './search.js';
import type { PropertyList } from './properties.js';
import { narrowBy, suggest, type Suggestion } from './suggest.js';
import { sameName, sameQuery, type SavedSearch } from './saved.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: FeatureSearchContext }>();

/** Lines shown for a file by words, until more are asked for. */
const FIRST_LINES = 3;

const query = ref(props.ctx.field.query());
const caseSensitive = ref(false);
const result = shallowRef<SearchResult | null>(null);
const searched = ref('');
const error = shallowRef<{ text: string; details: string | null } | null>(null);
const searching = ref(false);
const loadingMore = ref(false);
const root = ref<HTMLElement | null>(null);
/** Where the cursor was in the field as the query last changed (0217): its end, where the field cannot say. */
const caretAt = ref(query.value.length);
/** What the workspace can be narrowed by (GET properties), and when it was asked: asked again once it is a while old. */
const properties = shallowRef<PropertyList | null>(null);
let propertiesAt = 0;
const PROPERTIES_FOR_MS = 15_000;
async function loadProperties() {
  if (propertiesAt && Date.now() - propertiesAt < PROPERTIES_FOR_MS) return;
  propertiesAt = Date.now();
  try {
    properties.value = (await props.ctx.request('GET', 'properties')) as unknown as PropertyList;
  } catch {
    // Without them, no suggestions: the search is as it was.
    propertiesAt = 0;
  }
}
const canSet = typeof props.ctx.field.set === 'function';
/** While nothing is typed: what a search can be narrowed by. */
const narrowing = computed<Suggestion[]>(() => (canSet && !query.value.trim() && properties.value ? narrowBy(properties.value) : []));
/** As something is typed: keys and values for the part where the cursor is. Not for exact text, which has no conditions. */
const suggestions = computed<Suggestion[]>(() => (canSet && query.value.trim() && !caseSensitive.value && properties.value ? suggest(query.value, caretAt.value, properties.value) : []));
function take(sg: Suggestion) {
  props.ctx.field.set?.(sg.query, sg.caret);
}
/** The workspace's saved searches (0220), as last asked; read again when the host says they changed. */
const saved = shallowRef<SavedSearch[]>([]);
async function loadSaved() {
  try {
    saved.value = ((await props.ctx.request('GET', 'searches')) as unknown as { searches: SavedSearch[] }).searches;
  } catch {
    // Without them, none offered: searching is as it was.
  }
}
void loadSaved();
const stopMessage = props.ctx.onMessage((m) => {
  if (m && typeof m === 'object' && !Array.isArray(m) && (m as { searches?: unknown }).searches) void loadSaved();
});
/** While nothing is typed: the saved searches, first. */
const savedShown = computed(() => (!query.value.trim() ? saved.value : []));
/** What is typed, saved already: under this name. */
const savedNow = computed(() => saved.value.find((s) => sameQuery(s.query, query.value)) ?? null);
/** The name being typed for what is typed, while it is being saved; null while it is not. */
const naming = ref<string | null>(null);
const nameInput = ref<HTMLInputElement | null>(null);
/** A saved search the name typed would replace. */
const replacing = computed(() => (naming.value?.trim() ? (saved.value.find((s) => sameName(s.name, naming.value!.trim()))?.name ?? null) : null));
function startSaving() {
  naming.value = query.value.trim().slice(0, 60);
  void nextTick(() => {
    nameInput.value?.focus();
    nameInput.value?.select();
  });
}
async function save() {
  const name = naming.value?.trim();
  if (!name) return;
  try {
    saved.value = ((await props.ctx.request('POST', 'searches', { save: { name, query: query.value.trim() } })) as unknown as { searches: SavedSearch[] }).searches;
    naming.value = null;
    error.value = null;
  } catch (e) {
    error.value = props.ctx.explain(e);
  }
}
async function removeSaved(s: SavedSearch) {
  try {
    saved.value = ((await props.ctx.request('POST', 'searches', { remove: s.name })) as unknown as { searches: SavedSearch[] }).searches;
  } catch (e) {
    error.value = props.ctx.explain(e);
  }
}
/** A saved search chosen: its query in the field, searched for there, to be changed or narrowed further. */
function runSaved(s: SavedSearch) {
  props.ctx.field.set?.(s.query);
}
/** A saved search as a list, in the main area (⌘: a tab of its own). */
function showList(s: SavedSearch, e?: MouseEvent) {
  props.ctx.showPage('saved', { query: s.query, title: s.name }, { in: e ? openIn(e) : 'here' });
}

/** Files whose every line is shown. */
const open = reactive(new Set<string>());
let asked = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

async function search() {
  clearTimeout(timer);
  const q = query.value;
  const n = ++asked;
  if (!q.trim()) {
    result.value = null;
    searched.value = '';
    return;
  }
  searching.value = true;
  try {
    const r = (await props.ctx.request('GET', `search?q=${encodeURIComponent(q)}${caseSensitive.value ? '&case=1' : ''}`)) as unknown as SearchResult;
    if (n !== asked) return;
    result.value = r;
    searched.value = q;
    open.clear();
    error.value = null;
  } catch (e) {
    if (n === asked) error.value = props.ctx.explain(e);
  } finally {
    if (n === asked) searching.value = false;
  }
}

// As people type, after a pause (the first letter too: these are drawn as it is typed); at once when the case choice
// changes.
const stopQuery = props.ctx.field.onQuery(() => {
  query.value = props.ctx.field.query();
  caretAt.value = props.ctx.field.caret?.() ?? query.value.length;
  void loadProperties();
});
void loadProperties();
const later = () => {
  clearTimeout(timer);
  timer = setTimeout(() => void search(), 250);
};
watch(query, later);
// The field cleared (Escape, ×): Match case with it, as when the panel went with what was typed (it stays now: 0217).
watch(query, (q) => {
  if (!q.trim()) {
    caseSensitive.value = false;
    naming.value = null;
  }
});
watch(caseSensitive, () => void search());
later();
// ↓ in the field: the first result.
const stopDown = props.ctx.field.onDown(() => root.value?.querySelector<HTMLButtonElement>('.search-suggest button, .search-results button')?.focus());
onBeforeUnmount(() => {
  stopQuery();
  stopDown();
  stopMessage();
  clearTimeout(timer);
});

const words = computed(() => result.value?.mode === 'words');
const conditions = computed(() => (words.value ? (result.value?.conditions ?? []) : []));
/** Conditions alone, none with its value yet: nothing asked for. */
const waiting = computed(() => !!conditions.value.length && conditions.value.every((c) => !c.value) && !result.value?.files.length);
/** What is typed may be saved: by words (Match case is not a search to keep), once it has been searched for. */
const canSave = computed(() => !!query.value.trim() && !caseSensitive.value && words.value && !waiting.value);

/** The next page of files found by words, after those listed. */
async function more() {
  const r = result.value;
  if (!r || loadingMore.value) return;
  const n = asked;
  loadingMore.value = true;
  try {
    const next = (await props.ctx.request('GET', `search?q=${encodeURIComponent(searched.value)}&from=${r.files.length}`)) as unknown as SearchResult;
    if (n !== asked) return;
    const listed = new Set(r.files.map((f) => f.path));
    result.value = { ...r, files: [...r.files, ...next.files.filter((f) => !listed.has(f.path))], truncated: next.truncated };
  } catch (e) {
    if (n === asked) error.value = props.ctx.explain(e);
  } finally {
    loadingMore.value = false;
  }
}
const matchCount = computed(() => result.value?.files.reduce((n, f) => n + f.lines.reduce((m, l) => m + l.marks.length, 0), 0) ?? 0);
const fileName = (path: string) => path.slice(path.lastIndexOf('/') + 1);
const shown = (f: SearchFile) => (words.value && !open.has(f.path) ? f.lines.slice(0, FIRST_LINES) : f.lines);
const hidden = (f: SearchFile) => (words.value && !open.has(f.path) ? f.lines.length - FIRST_LINES : 0);
/** A line in parts, each found or not. */
function parts(l: SearchLine): { text: string; found: boolean }[] {
  const out: { text: string; found: boolean }[] = [];
  let at = 0;
  for (const [s, e] of l.marks) {
    if (s > at) out.push({ text: l.text.slice(at, s), found: false });
    out.push({ text: l.text.slice(s, e), found: true });
    at = e;
  }
  if (at < l.text.length) out.push({ text: l.text.slice(at), found: false });
  return out;
}
const openLine = (path: string, l: SearchLine) => props.ctx.openMatch(path, { line: l.line, at: l.at, query: l.found, caseSensitive: true });
const openFile = (path: string, e?: MouseEvent) => props.ctx.openFile(path, undefined, { in: e ? openIn(e) : 'here' });

/** ↓ and ↑ from the field and between results. */
function move(e: KeyboardEvent, by: 1 | -1) {
  const items = [...(root.value?.querySelectorAll<HTMLButtonElement>('.search-suggest button, .search-results button') ?? [])];
  if (!items.length) return;
  e.preventDefault();
  const i = items.indexOf(document.activeElement as HTMLButtonElement);
  if (i < 0) items[by === 1 ? 0 : items.length - 1]!.focus();
  else if (i + by < 0) props.ctx.field.focus();
  else items[Math.min(i + by, items.length - 1)]!.focus();
}
</script>

<template>
  <div ref="root" class="search-panel" data-testid="search-panel" @keydown.down="move($event, 1)" @keydown.up="move($event, -1)">
    <section v-if="savedShown.length" class="search-suggest search-saved" :aria-label="S.saved" data-testid="search-saved">
      <h3 class="muted">{{ S.saved }}</h3>
      <ul>
        <li v-for="s in savedShown" :key="s.name" class="search-saved-item" :data-testid="`search-saved:${s.name}`">
          <button type="button" class="search-saved-run" :title="s.query" data-testid="search-saved-run" @click="runSaved(s)"><span class="search-saved-name">{{ s.name }}</span> <span class="muted search-suggest-label search-suggest-key">{{ s.query }}</span></button>
          <button type="button" class="search-saved-action" :title="S.showListHint" :aria-label="S.showList" data-testid="search-saved-list" @click="showList(s, $event)">▤</button>
          <button type="button" class="search-saved-action" :title="S.removeHint(s.name)" :aria-label="S.removeHint(s.name)" data-testid="search-saved-remove" @click="removeSaved(s)">×</button>
        </li>
      </ul>
    </section>
    <section v-if="narrowing.length" class="search-suggest search-narrow" :aria-label="S.narrowBy" data-testid="search-narrow">
      <h3 class="muted">{{ S.narrowBy }}</h3>
      <ul>
        <li v-for="sg in narrowing" :key="sg.label">
          <button type="button" :title="sg.detail" data-testid="search-suggestion" @click="take(sg)"><span class="search-suggest-label search-suggest-key">{{ sg.label }}</span> <span class="muted">{{ sg.detail }}</span></button>
        </li>
      </ul>
    </section>
    <ul v-if="suggestions.length" class="search-suggest" :aria-label="S.suggestions" data-testid="search-suggestions">
      <li v-for="sg in suggestions" :key="sg.label">
        <button type="button" data-testid="search-suggestion" @click="take(sg)"><span class="search-suggest-label" :class="{ 'search-suggest-key': sg.label.endsWith(':') }">{{ sg.label }}</span> <span class="muted">{{ sg.detail }}</span></button>
      </li>
    </ul>
    <div v-if="query.trim()" class="search-bar">
      <p v-if="result && searched" class="search-summary" data-testid="search-summary">
        <template v-if="waiting">{{ S.waiting }}</template>
        <template v-else-if="!result.files.length">{{ S.nothing(searched) }}</template>
        <template v-else-if="words">{{ S.found(result.total ?? result.files.length, result.total == null && result.truncated) }}</template>
        <template v-else>{{ S.summary(matchCount, result.files.length, result.truncated) }}</template>
      </p>
      <p v-else class="search-summary">{{ S.searching }}</p>
      <p v-if="result?.reading" class="search-summary search-reading" data-testid="search-reading">{{ S.reading(result.reading) }}</p>
      <span class="search-bar-tools">
        <template v-if="canSave">
          <span v-if="savedNow" class="search-saved-as" data-testid="search-saved-as">{{ S.savedAs(savedNow.name) }}</span>
          <button v-else-if="naming === null" type="button" class="search-save" :title="S.saveHint" data-testid="search-save" @click="startSaving">{{ S.save }}</button>
        </template>
        <label class="search-case" :title="S.matchCaseHint"><input v-model="caseSensitive" type="checkbox" data-testid="search-case"> {{ S.matchCase }}</label>
      </span>
    </div>
    <form v-if="naming !== null && query.trim()" class="search-save-form" data-testid="search-save-form" @submit.prevent="save">
      <input ref="nameInput" v-model="naming" :aria-label="S.saveName" :placeholder="S.saveName" data-testid="search-save-name" @keydown.escape.stop.prevent="naming = null" @keydown.down.stop @keydown.up.stop>
      <button type="submit" :disabled="!naming.trim()" data-testid="search-save-ok">{{ S.saveAs }}</button>
      <button type="button" @click="naming = null">{{ S.cancel }}</button>
      <p v-if="replacing" class="search-save-note muted" data-testid="search-save-replaces">{{ S.replaces(replacing) }}</p>
    </form>
    <p v-if="conditions.length && query.trim()" class="search-where" data-testid="search-where">
      <span class="muted">{{ S.where }}</span>
      <span v-for="(c, i) in conditions" :key="i" class="search-condition" data-testid="search-condition">{{ S.condition(c.key, c.op, c.value, c.to, c.not) }}</span>
    </p>
    <div v-if="error" class="banner warn" role="alert" data-testid="error">
      <span>{{ error.text }}</span>
      <details v-if="error.details" class="error-details">
        <summary>{{ S.details }}</summary>
        <pre>{{ error.details }}</pre>
      </details>
    </div>
    <ol v-if="result && query.trim()" class="search-results" data-testid="search-results">
      <li v-for="f in result.files" :key="f.path" class="search-file" :data-testid="`search-file:${f.path}`">
        <button type="button" class="search-file-name" :title="f.path" data-testid="search-file-open" @click="openFile(f.path, $event)">
          <span class="search-file-title">{{ f.title || fileName(f.path) }}</span>
          <span v-if="f.title || f.path.includes('/')" class="muted search-file-path">{{ f.path }}</span>
          <span v-if="f.values?.length" class="search-values" data-testid="search-values">
            <span v-for="v in f.values" :key="v.key"><span class="muted">{{ v.key }}</span> {{ v.value }}</span>
          </span>
        </button>
        <ol class="search-matches">
          <li v-for="l in shown(f)" :key="l.line">
            <button type="button" data-testid="search-match" @click="openLine(f.path, l)">
              <span class="search-line" :title="l.page ? S.pageHint(l.page) : undefined">{{ l.page ? S.page(l.page) : l.line }}</span>
              <span class="search-text"><template v-for="(p, i) in parts(l)" :key="i"><mark v-if="p.found">{{ p.text }}</mark><template v-else>{{ p.text }}</template></template></span>
            </button>
          </li>
        </ol>
        <button v-if="hidden(f) > 0" type="button" class="search-more" data-testid="search-more" @click="open.add(f.path)">{{ S.moreLines(hidden(f), f.more) }}</button>
      </li>
      <li v-if="words && result.truncated" class="search-file">
        <button type="button" class="search-more-files" :disabled="loadingMore" data-testid="search-more-files" @click="more">{{ loadingMore ? S.searching : S.moreFiles }}</button>
      </li>
    </ol>
  </div>
</template>

<style>
.search-panel { flex: 1; min-height: 0; display: flex; flex-direction: column; }
/* What was found, and Match case, above the results. */
.search-bar { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: var(--sp-2) var(--sp-10); padding: var(--sp-6) var(--sp-12); border-bottom: 1px solid var(--border); font-size: var(--fs-12); color: var(--muted); }
.search-summary { margin: 0; min-width: 0; }
.search-reading { flex-basis: 100%; order: 3; }
.search-case { display: flex; align-items: center; gap: var(--sp-4); white-space: nowrap; }
.search-results { list-style: none; margin: 0; padding: 0 var(--sp-6) var(--sp-12); overflow: auto; flex: 1; }
.search-file { margin-top: 8px; }
.search-file-name { display: grid; width: 100%; text-align: left; border: 0; border-radius: var(--r-5); padding: var(--sp-2) var(--sp-6); background: none; }
.search-file-title { font-weight: 600; font-size: var(--fs-13); }
.search-file-path { font-size: var(--fs-11); }
/* The conditions as read (0203), and a file's values for them. */
.search-where { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--sp-4); margin: 0; padding: var(--sp-6) var(--sp-12) 0; font-size: var(--fs-12); }
.search-condition { padding: 0 var(--sp-6); border-radius: var(--r-9); background: var(--accent-soft); white-space: nowrap; max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
.search-values { display: flex; flex-wrap: wrap; gap: 0 var(--sp-10); font-size: var(--fs-11); }
/* Saved searches (0220): while nothing is typed, first; Save… beside Match case, its name asked below the bar. */
.search-bar-tools { display: flex; align-items: baseline; gap: var(--sp-10); margin-left: auto; }
.search-save { border: 0; background: none; padding: 0; font: inherit; color: var(--accent); cursor: pointer; white-space: nowrap; }
.search-save:hover { text-decoration: underline; }
.search-saved-as { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 14em; }
.search-save-form { display: flex; flex-wrap: wrap; gap: var(--sp-6); align-items: center; padding: var(--sp-6) var(--sp-12); border-bottom: 1px solid var(--border); font-size: var(--fs-12); }
.search-save-form input { flex: 1; min-width: 8em; font: inherit; padding: var(--sp-2) var(--sp-6); }
.search-save-form button { font-size: var(--fs-12); padding: var(--sp-2) var(--sp-8); }
.search-save-note { flex-basis: 100%; margin: 0; }
.search-saved-item { display: flex; align-items: center; }
.search-suggest .search-saved-run { flex: 1; min-width: 0; }
.search-saved-name { font-weight: 600; white-space: nowrap; }
.search-suggest .search-saved-action { width: auto; flex: none; padding: var(--sp-3) var(--sp-6); color: var(--muted); visibility: hidden; }
.search-saved-item:hover .search-saved-action, .search-saved-action:focus-visible { visibility: visible; }
/* A touch screen points at nothing (0345): always there. */
@media (hover: none) { .search-suggest .search-saved-action { visibility: visible; } }
.search-suggest .search-saved-action:hover { color: var(--text); }
/* Suggestions (0217): above what is found; while nothing is typed, what a search can be narrowed by. */
.search-suggest { list-style: none; margin: 0; padding: var(--sp-4) var(--sp-6); border-bottom: 1px solid var(--border); }
.search-suggest ul { list-style: none; margin: 0; padding: 0; }
.search-suggest h3 { margin: 4px 6px 2px; font-size: var(--fs-11); font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; }
.search-suggest button { display: flex; align-items: baseline; gap: var(--sp-8); width: 100%; text-align: left; border: 0; border-radius: var(--r-5); padding: var(--sp-3) var(--sp-6); background: none; font-size: var(--fs-12); }
.search-suggest button:hover, .search-suggest button:focus-visible { background: var(--selected); }
.search-suggest-label { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
/* A key as it is typed (`status:`); a value as written. */
.search-suggest-key { font-family: var(--font-mono, ui-monospace, monospace); }
.search-narrow { border-bottom: 0; overflow: auto; }
.search-matches { list-style: none; margin: 0; padding: 0; }
.search-matches button { display: flex; gap: var(--sp-8); width: 100%; text-align: left; border: 0; border-radius: var(--r-5); padding: var(--sp-3) var(--sp-6); background: none; font-size: var(--fs-12); }
.search-results button:hover, .search-results button:focus-visible { background: var(--selected); }
.search-line { color: var(--muted); min-width: 2.5em; text-align: right; font-variant-numeric: tabular-nums; }
.search-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.search-text mark { background: var(--accent-soft); color: inherit; border-radius: var(--r-2); }
.search-more { border: 0; background: none; padding: 2px 6px 2px calc(2.5em + 14px); font-size: var(--fs-12); color: var(--accent); }
.search-more-files { width: 100%; font-size: var(--fs-12); padding: var(--sp-4) var(--sp-6); }
</style>
