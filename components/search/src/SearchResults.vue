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
// after it. ↓ from the field reaches them first. Saved searches (0220): while nothing is typed, the workspace's, and your own after them (1117), first,
// each put in the field when chosen, or shown as a list; while something is, Save… keeps it under a name. Its documents may be opened together
// (1116), as one text. Patterns
// between slashes (0593: /sea(s|side)\b/) are regular expressions, found as phrases are; one that is not is said in the
// summary. What is found is kept live (0593): searched again as Search's host part tells that files or open documents
// changed, what is shown staying until the new answer comes.
import { computed, nextTick, onBeforeUnmount, reactive, ref, shallowRef, watch } from 'vue';
import { openIn, type PageContext, type SearchField } from '@kuraa-writer/page-kit';
import { useForHost, useForHostPages } from '@kuraa-writer/feature-ui';
import type { SearchFile, SearchLine, SearchResult } from './search.js';
import type { PropertyList } from './properties.js';
import { nameOf, narrowBy, suggest, type Suggestion } from './suggest.js';
import { ownSaved, sameName, sameQuery, withOwn, type SavedSearch } from './saved.js';
import { S } from './strings.js';
import { PROPERTIES, SAVE_SEARCH, SEARCH, SEARCHES } from './routes.js';

const props = defineProps<{ ctx: PageContext; field: SearchField }>();

/** Lines shown for a file by words, until more are asked for. */
const FIRST_LINES = 3;

const query = ref(props.field.query());
const caseSensitive = ref(false);
/** Why saving or removing a saved search failed, until the next search is answered. */
const failed = shallowRef<{ text: string; details: string | null } | null>(null);
const root = ref<HTMLElement | null>(null);
/** Where the cursor was in the field as the query last changed (0217): its end, where the field cannot say. */
const caretAt = ref(query.value.length);
/**
 * What the workspace can be narrowed by (GET properties), through the page's cache (feature-ui's useForHost, 0524): asked
 * again as something is typed, once its answer is a while old. Without them (it failed), no suggestions: the search is
 * as it was, and they are asked again as the next thing is typed.
 */
const PROPERTIES_FOR_MS = 15_000;
const propertiesAsked = useForHost<PropertyList>(['search', 'properties'], () => props.ctx.route(PROPERTIES), { freshMs: PROPERTIES_FOR_MS });
const properties = computed(() => propertiesAsked.value.value ?? null);
function loadProperties() {
  if (propertiesAsked.stale.value && !propertiesAsked.asking.value) void propertiesAsked.load();
}
const canSet = typeof props.field.set === 'function';
/** While nothing is typed: what a search can be narrowed by. */
const narrowing = computed<Suggestion[]>(() => (canSet && !query.value.trim() && properties.value ? narrowBy(properties.value) : []));
/** As something is typed: keys and values for the part where the cursor is. Not for exact text, which has no conditions. */
const suggestions = computed<Suggestion[]>(() => (canSet && query.value.trim() && !caseSensitive.value && properties.value ? suggest(query.value, caretAt.value, properties.value) : []));
function take(sg: Suggestion) {
  props.field.set?.(sg.query, sg.caret);
}
/**
 * The workspace's saved searches (0220), as last asked; read again when the host says they changed. Without them (it
 * failed), none offered: searching is as it was.
 */
const savedAsked = useForHost<SavedSearch[]>(['search', 'saved'], async () => (await props.ctx.route(SEARCHES)).searches);
/**
 * And your own (1117), in Search's settings for you, kept by the workspace: offered where the field says which one is
 * open.
 */
const workspace = props.field.workspaceId?.();
const own = ref(workspace === undefined ? [] : ownSaved(props.ctx.you.get(), workspace));
const stopYou = props.ctx.you.onChanged((settings) => {
  if (workspace !== undefined) own.value = ownSaved(settings, workspace);
});
/** Keep one of your own (its query null: let go of). */
function setOwn(name: string, query: string | null) {
  props.ctx.you.set(withOwn(props.ctx.you.get(), workspace!, name, query));
  own.value = ownSaved(props.ctx.you.get(), workspace!);
}
/** Whether you may change the workspace's: without it, a search is saved for you alone. */
const mayShare = ref(true);
void props.ctx.files.mayMakeIn('').then((may) => (mayShare.value = may));
interface Kept extends SavedSearch {
  own: boolean;
}
const saved = computed<Kept[]>(() => [
  ...(savedAsked.value.value ?? []).map((s) => ({ ...s, own: false })),
  ...own.value.map((s) => ({ ...s, own: true })),
]);
const stopMessage = props.ctx.onMessage((m) => {
  if (!m || typeof m !== 'object' || Array.isArray(m)) return;
  if ((m as { searches?: unknown }).searches) void savedAsked.load();
  // What is found may have changed (0593): the search shown asked again, every page of it listed so far.
  if ((m as { found?: unknown }).found && asking.value.q.trim()) void found.load();
});
/** While nothing is typed: the saved searches, first. */
const savedShown = computed(() => (!query.value.trim() ? saved.value : []));
/** What is typed, saved already: under this name. */
const savedNow = computed(() => saved.value.find((s) => sameQuery(s.query, query.value)) ?? null);
/** The name being typed for what is typed, while it is being saved; null while it is not. */
const naming = ref<string | null>(null);
const nameInput = ref<HTMLInputElement | null>(null);
/** Whether it is saved for you alone, not for the workspace (1117). */
const onlyMe = ref(false);
const forMe = computed(() => workspace !== undefined && (onlyMe.value || !mayShare.value));
/** A saved search the name typed would replace. */
const replacing = computed(() => (naming.value?.trim() ? (saved.value.find((s) => s.own === forMe.value && sameName(s.name, naming.value!.trim()))?.name ?? null) : null));
function startSaving() {
  naming.value = query.value.trim().slice(0, 60);
  onlyMe.value = false;
  void nextTick(() => {
    nameInput.value?.focus();
    nameInput.value?.select();
  });
}
async function save() {
  const name = naming.value?.trim();
  if (!name) return;
  try {
    if (forMe.value) setOwn(name, query.value.trim());
    else savedAsked.set((await props.ctx.route(SAVE_SEARCH, { body: { save: { name, query: query.value.trim() } } })).searches);
    naming.value = null;
    failed.value = null;
  } catch (e) {
    failed.value = props.ctx.explain(e);
  }
}
async function removeSaved(s: Kept) {
  if (s.own) return setOwn(s.name, null);
  try {
    savedAsked.set((await props.ctx.route(SAVE_SEARCH, { body: { remove: s.name } })).searches);
  } catch (e) {
    failed.value = props.ctx.explain(e);
  }
}
/** A saved search chosen: its query in the field, searched for there, to be changed or narrowed further. */
function runSaved(s: SavedSearch) {
  props.field.set?.(s.query);
}
/** A saved search as a list, in the main area (⌘: a tab of its own). */
function showList(s: SavedSearch, e?: MouseEvent) {
  props.ctx.window.showPage('saved', { query: s.query, title: s.name }, { in: e ? openIn(e) : 'here' });
}

/** Files whose every line is shown. */
const open = reactive(new Set<string>());
let timer: ReturnType<typeof setTimeout> | undefined;

/** What is searched for: what is typed, once typing pauses; at once as Match case changes. */
const asking = shallowRef<{ q: string; caseSensitive: boolean }>({ q: '', caseSensitive: false });
function search() {
  clearTimeout(timer);
  asking.value = { q: query.value, caseSensitive: caseSensitive.value };
}
/** The pages found so far as one: the files of each after the first that are not listed already, and the last's `truncated`. */
function joined(pages: readonly SearchResult[]): SearchResult {
  const [first, ...rest] = pages;
  if (!rest.length) return first!;
  const files = [...first!.files];
  const listed = new Set(files.map((f) => f.path));
  for (const p of rest) {
    for (const f of p.files) {
      if (listed.has(f.path)) continue;
      listed.add(f.path);
      files.push(f);
    }
  }
  return { ...first!, files, truncated: rest[rest.length - 1]!.truncated };
}
/**
 * What is found, through the page's cache (feature-ui's useForHostPages, 0524): a page of files at a time, by words, the
 * next asked for after those listed; one search at a time; what was found for what was typed before shown until what
 * is found for this comes.
 */
const found = useForHostPages<SearchResult, number>(
  () => ['search', 'found', asking.value.q, asking.value.caseSensitive],
  (from) => props.ctx.route(SEARCH, { query: from ? { q: asking.value.q, from } : { q: asking.value.q, case: asking.value.caseSensitive ? '1' : undefined } }),
  {
    first: 0,
    next: (last, all) => (last.mode === 'words' && last.truncated ? joined(all).files.length : undefined),
    enabled: () => !!asking.value.q.trim(),
    keep: true,
  },
);
const result = computed<SearchResult | null>(() => (asking.value.q.trim() && found.pages.value?.length ? joined(found.pages.value) : null));
/** What `result` was found for. */
const searched = ref('');
/** Which search `searched` is (what was typed, and Match case): its files' lines folded again when another is answered. */
let searchedKey = '';
watch(found.answeredAt, () => {
  if (found.placeholder.value || !found.pages.value) return;
  const key = JSON.stringify(asking.value);
  if (key !== searchedKey) open.clear();
  searchedKey = key;
  searched.value = asking.value.q;
  failed.value = null;
  // Said to the field (1108): nothing found only where the words typed were looked for as they are, in every file.
  const r = result.value;
  props.field.found?.(asking.value.q, !r || r.mode !== 'words' || !!r.files.length || !!r.problem || !!r.reading || !!r.conditions?.length);
});
const error = computed(() => failed.value ?? (found.error.value && asking.value.q.trim() ? props.ctx.explain(found.error.value) : null));
const loadingMore = found.askingMore;

// As people type, after a pause (the first letter too: these are drawn as it is typed); at once when the case choice
// changes.
const stopQuery = props.field.onQuery(() => {
  query.value = props.field.query();
  caretAt.value = props.field.caret?.() ?? query.value.length;
  loadProperties();
});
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
const stopDown = props.field.onDown(() => root.value?.querySelector<HTMLButtonElement>('.search-suggest button, .search-results button')?.focus());
onBeforeUnmount(() => {
  stopQuery();
  stopDown();
  stopMessage();
  stopYou();
  clearTimeout(timer);
});

const words = computed(() => result.value?.mode === 'words');
const conditions = computed(() => (words.value ? (result.value?.conditions ?? []) : []));
/** Conditions alone, none with its value yet: nothing asked for. */
const waiting = computed(() => !!conditions.value.length && conditions.value.every((c) => !c.value) && !result.value?.files.length);
/** What is typed may be saved: by words (Match case is not a search to keep), once it has been searched for. */
const canSave = computed(() => !!query.value.trim() && !caseSensitive.value && words.value && !waiting.value && !result.value?.problem);

/** The next page of files found by words, after those listed. */
const more = () => found.more();
const matchCount = computed(() => result.value?.files.reduce((n, f) => n + f.lines.reduce((m, l) => m + l.marks.length, 0), 0) ?? 0);
const fileName = (path: string) => path.slice(path.lastIndexOf('/') + 1);
/** A document's title, or the one given a file that is none (1115). */
const titled = (f: { title?: string | null; called?: string }) => f.title ?? f.called ?? null;
/**
 * The files' titles as the page lists them, by path, for a file whose title the search's own index lacks (0877: a note's
 * is its file's name, which the host lists and no header holds). Told of one file edited alone (0835), that one alone.
 */
const listedTitles = shallowRef(new Map(props.ctx.files.list().map((f) => [f.path, titled(f)])));
const stopListed = props.ctx.files.onChange((file) => {
  if (file) {
    if (listedTitles.value.get(file.path) === titled(file)) return;
    const next = new Map(listedTitles.value);
    next.set(file.path, titled(file));
    listedTitles.value = next;
  } else listedTitles.value = new Map(props.ctx.files.list().map((f) => [f.path, titled(f)]));
});
onBeforeUnmount(stopListed);
/** What a file found is called: its title as indexed, else as listed, else its name. */
const titleOf = (f: SearchFile) => f.title || listedTitles.value.get(f.path) || fileName(f.path);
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
/**
 * The documents found, shown together (1116), as those chosen in the file list are: offered for two or more. By words,
 * every one found is asked for, as a saved search's list is, where only the first are listed here.
 */
const isDocument = (f: SearchFile) => !!props.ctx.files.typeOf(f.path)?.prose;
const mayOpenTogether = computed(() => (result.value?.files.filter(isDocument).length ?? 0) > 1);
async function openTogether(e: MouseEvent) {
  const how = { in: openIn(e) };
  try {
    const all = words.value && result.value?.truncated ? await props.ctx.route(SEARCH, { query: { q: searched.value, list: '1' } }) : result.value;
    const paths = (all?.files ?? []).filter(isDocument).map((f) => f.path);
    if (!props.ctx.window.showFiles(paths, undefined, how)) props.ctx.notify(S.togetherOff, 'warn');
  } catch (err) {
    failed.value = props.ctx.explain(err);
  }
}
const openLine = (path: string, l: SearchLine) => props.ctx.files.openMatch(path, { line: l.line, at: l.at, query: l.found, caseSensitive: true });
const openFile = (path: string, e?: MouseEvent) => props.ctx.files.open(path, undefined, { in: e ? openIn(e) : 'here' });
/** A result's menu (1115): the ways of opening it that fit the window now (1016: a tab, beside, a peek over the page). */
function menuOf(path: string, e: MouseEvent) {
  e.preventDefault();
  const { window: win, files } = props.ctx;
  void win.menu({ x: e.clientX, y: e.clientY }, win.waysToOpen().map((w) => ({ label: w.in === 'here' ? S.open : w.menu, testid: `search-open-${w.in}`, run: () => files.open(path, undefined, { in: w.in }) })));
}

/** Space on a result peeks at it (1158), where Enter opens it: neither pressed as a button is by it. */
function peek(path: string, e: KeyboardEvent) {
  if (e.type === 'keydown' && !e.repeat) props.ctx.files.open(path, undefined, { in: 'peek' });
}

/** ↓ and ↑ from the field and between results. */
function move(e: KeyboardEvent, by: 1 | -1) {
  const items = [...(root.value?.querySelectorAll<HTMLButtonElement>('.search-suggest button, .search-results button') ?? [])];
  if (!items.length) return;
  e.preventDefault();
  const i = items.indexOf(document.activeElement as HTMLButtonElement);
  if (i < 0) items[by === 1 ? 0 : items.length - 1]!.focus();
  else if (i + by < 0) props.field.focus();
  else items[Math.min(i + by, items.length - 1)]!.focus();
}
</script>

<template>
  <div ref="root" class="search-panel" data-testid="search-panel" @keydown.down="move($event, 1)" @keydown.up="move($event, -1)">
    <section v-if="savedShown.length" class="search-suggest search-saved" :aria-label="S.saved" data-testid="search-saved">
      <h3 class="muted">{{ S.saved }}</h3>
      <ul>
        <li v-for="s in savedShown" :key="`${s.own}:${s.name}`" class="search-saved-item" :data-testid="`${s.own ? 'search-own' : 'search-saved'}:${s.name}`">
          <button type="button" class="search-saved-run" :title="s.query" data-testid="search-saved-run" @click="runSaved(s)"><span class="search-saved-name">{{ s.name }}</span> <span v-if="s.own" class="muted search-saved-own">{{ S.own }}</span> <span class="muted search-suggest-label search-suggest-key">{{ s.query }}</span></button>
          <button type="button" class="search-saved-action" :title="S.showListHint" :aria-label="S.showList" data-testid="search-saved-list" @click="showList(s, $event)">▤</button>
          <button v-if="s.own || mayShare" type="button" class="search-saved-action" :title="S.removeHint(s.name)" :aria-label="S.removeHint(s.name)" data-testid="search-saved-remove" @click="removeSaved(s)">×</button>
        </li>
      </ul>
    </section>
    <section v-if="narrowing.length" class="search-suggest search-narrow" :aria-label="S.narrowBy" data-testid="search-narrow">
      <h3 class="muted">{{ S.narrowBy }}</h3>
      <ul>
        <li v-for="sg in narrowing" :key="sg.label">
          <button type="button" :title="sg.key ? `${sg.key}:` : sg.detail" data-testid="search-suggestion" @click="take(sg)"><span class="search-suggest-label">{{ sg.label }}</span> <span v-if="sg.detail" class="muted">{{ sg.detail }}</span></button>
        </li>
      </ul>
    </section>
    <ul v-if="suggestions.length" class="search-suggest" :aria-label="S.suggestions" data-testid="search-suggestions">
      <li v-for="sg in suggestions" :key="sg.label">
        <button type="button" :title="sg.key" data-testid="search-suggestion" @click="take(sg)"><span class="search-suggest-label">{{ sg.label }}</span> <span class="muted">{{ sg.detail }}</span></button>
      </li>
    </ul>
    <div v-if="query.trim()" class="search-bar">
      <p v-if="result && searched" class="search-summary" data-testid="search-summary">
        <span v-if="result.problem" class="search-problem" data-testid="search-problem">{{ result.problem }}</span>
        <template v-else-if="waiting">{{ S.waiting }}</template>
        <template v-else-if="!result.files.length">{{ S.nothing(searched) }}</template>
        <template v-else-if="words">{{ S.found(result.total ?? result.files.length, result.total == null && result.truncated) }}</template>
        <template v-else>{{ S.summary(matchCount, result.files.length, result.truncated) }}</template>
      </p>
      <p v-else class="search-summary">{{ S.searching }}</p>
      <p v-if="result?.reading" class="search-summary search-reading" data-testid="search-reading">{{ S.reading(result.reading) }}</p>
      <span class="search-bar-tools">
        <button v-if="mayOpenTogether" type="button" class="search-save" data-testid="search-together" @click="openTogether">{{ S.together }}</button>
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
      <label v-if="workspace !== undefined" class="search-save-mine"><input type="checkbox" :checked="forMe" :disabled="!mayShare" data-testid="search-save-mine" @change="onlyMe = ($event.target as HTMLInputElement).checked"> {{ S.onlyMe }}</label>
      <p v-if="replacing" class="search-save-note muted" data-testid="search-save-replaces">{{ S.replaces(replacing) }}</p>
    </form>
    <p v-if="conditions.length && query.trim()" class="search-where" data-testid="search-where">
      <span class="muted">{{ S.where }}</span>
      <span v-for="(c, i) in conditions" :key="i" class="search-condition" data-testid="search-condition">{{ S.condition(nameOf(c.key, properties), c.op, c.key === 'has' ? nameOf(c.value, properties) : c.value, c.to, c.not) }}</span>
    </p>
    <div v-if="error" class="banner warn" role="alert" data-testid="error">
      <span>{{ error.text }}</span>
      <details v-if="error.details" class="error-details">
        <summary>{{ S.details }}</summary>
        <pre>{{ error.details }}</pre>
      </details>
    </div>
    <ol v-if="result && query.trim()" class="search-results" data-testid="search-results">
      <li v-for="f in result.files" :key="f.path" class="search-file" :data-testid="`search-file:${f.path}`" @contextmenu="menuOf(f.path, $event)">
        <button type="button" class="search-file-name" :title="f.path" data-testid="search-file-open" @click="openFile(f.path, $event)" @keydown.space.exact.prevent="peek(f.path, $event)" @keyup.space.prevent>
          <span class="search-file-title">{{ titleOf(f) }}</span>
          <span v-if="f.title || f.path.includes('/')" class="muted search-file-path">{{ f.path }}</span>
          <span v-if="f.values?.length" class="search-values" data-testid="search-values">
            <span v-for="v in f.values" :key="v.key"><span class="muted">{{ nameOf(v.key, properties) }}</span> {{ v.value }}</span>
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
