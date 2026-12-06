<script setup lang="ts">
// The Library (0177, step 2), a navigation view: your reference libraries
// browsed. One library at a time (chosen at the top where more than one is
// switched on), searched as you type, its collections as a tree to narrow it to
// one, its items in pages in the order chosen, each marked where the workspace
// cites it. An item chosen opens below itself: its details, Cite (in the
// document last written in, at its cursor, as typing @ does) and Open in Zotero.
// Cited entries that differ from the library now are counted at the foot, with
// Update: never on their own, as a changed entry changes the rendered documents.
// The person's (0429): what was chosen in it (the library, the collection, what is
// typed, the order, the tree, how far down) is kept for them in this browser,
// whichever workspace is open, and the view drawn again on a switch starts as it
// was (store.ts: lastShown) while it looks again.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { browserStorage, openIn } from '@kuraa-writer/feature-kit/client';
import type { PageContext, ViewNavigation } from '@kuraa-writer/feature-kit/client';
import { REFERENCE_DRAG_TYPE } from './contract.js';
import NoteList from './NoteList.vue';
import SettingsNote from './SettingsNote.vue';
import { lastDocument, lastShown } from './store.js';
import { S } from './strings.js';
import type { CitedEntryView, ReferenceCollectionView, ReferenceLinkView, ReferenceListItem, ReferenceNoteView, ReferenceService, ReferenceSourceView } from './contract.js';
import { REFERENCE_SERVICE } from './contract.js';

// Its feature's context, and what navigation gives a view.
const props = defineProps<{ ctx: PageContext; nav: ViewNavigation }>();
const PAGE = 50;
const KEPT = 'kuraa:library';
/** The collections tree's entry for notes on their own (a library's, not an item's). */
const ON_THEIR_OWN = '\u0000notes';

/** The core's reference libraries; absent in a core from before them. */
const refs: ReferenceService | undefined = props.ctx.service<ReferenceService>(REFERENCE_SERVICE) ?? undefined;

type Sort = 'author' | 'year' | 'title' | 'added';
/**
 * What this browser keeps of the view for you (0173: your own storage; 0429: yours whichever workspace is open): the
 * library shown, the order, what is typed, the collection, the tree and its open collections, and how far down the
 * list was (`scroll`, with `count`, the items it showed then).
 */
interface Kept { library?: string; sort?: Sort; text?: string; collection?: string | null; treeOpen?: boolean; expanded?: string[]; scroll?: number; count?: number }
function kept(): Kept {
  try {
    return JSON.parse(browserStorage().local.get(KEPT) ?? '{}') as Kept;
  } catch {
    return {};
  }
}
function keep(v: Kept) {
  try {
    browserStorage().local.set(KEPT, JSON.stringify({ ...kept(), ...v }));
  } catch { /* not kept: no matter */ }
}

const was = kept();
/** Which list the items are: the library, the collection, what is typed, the order. */
const queryOf = (library: string | null | undefined, c: string | null | undefined, t: string | undefined, o: Sort | undefined) =>
  JSON.stringify([library ?? null, c ?? null, t ?? '', o ?? 'author']);
/** The view as last drawn, where it was of what is kept (0429): drawn at once, looked at again. */
const before = lastShown.sources && lastShown.library === (was.library ?? null) ? lastShown : null;
const sources = shallowRef<ReferenceSourceView[] | null>(before?.sources ?? null);
const failed = ref<string | null>(null);
/** The library shown, as `source library`. */
const chosen = ref<string>(was.library ?? '');
const libraries = computed(() => (sources.value ?? []).flatMap((s) => s.libraries.map((l) => ({ value: `${s.id} ${l.id}`, source: s, library: l }))));
const shown = computed(() => libraries.value.find((l) => l.value === chosen.value) ?? libraries.value[0] ?? null);

const collections = shallowRef<ReferenceCollectionView[]>(before?.collections ?? []);
const copy = shallowRef<{ updated: string | null; size: number; problem: string | null } | null>(before?.copy ?? null);
const collection = ref<string | null>(before ? was.collection ?? null : null);
const treeOpen = ref(was.treeOpen ?? false);
const expanded = ref(new Set<string>(was.expanded ?? []));
const text = ref(was.text ?? '');
const sort = ref<Sort>(was.sort ?? 'author');
// The list as last drawn, where it is this one: where the workspace cites each, the workspace's, left to the look again.
const listBefore = before && before.query === queryOf(was.library, was.collection, was.text, was.sort) ? before : null;
const items = shallowRef<ReferenceListItem[]>(listBefore ? listBefore.items.map((it) => ({ ...it, cited: null })) : []);
const total = ref(listBefore?.total ?? 0);
/**
 * Where the view was, to go back to (0429): the collection, chosen again once its library is shown, and how far down
 * the list was, once enough of it is there. Null once done, or once something else is chosen.
 */
let restoring: { library: string; collection: string | null; scroll: number; count: number } | null = was.library
  ? { library: was.library, collection: was.collection ?? null, scroll: was.scroll ?? 0, count: was.count ?? 0 }
  : null;
const loading = ref(false);
const selected = ref<string | null>(null);
const cited = shallowRef<CitedEntryView[]>([]);
const updating = ref(false);

/** The collections as rows, each under its parent, the open ones' children shown. */
const tree = computed(() => {
  const children = new Map<string | null, ReferenceCollectionView[]>();
  for (const c of collections.value) children.set(c.parent, [...(children.get(c.parent) ?? []), c]);
  const rows: { c: ReferenceCollectionView; depth: number; more: boolean }[] = [];
  const walk = (parent: string | null, depth: number) => {
    for (const c of children.get(parent) ?? []) {
      const more = children.has(c.id);
      rows.push({ c, depth, more });
      if (more && expanded.value.has(c.id)) walk(c.id, depth + 1);
    }
  };
  walk(null, 0);
  return rows;
});
const collectionName = computed(() => (collection.value === ON_THEIR_OWN ? S.ownNotes : collections.value.find((c) => c.id === collection.value)?.name ?? S.allItems));

/** The sources asked for last: an answer to an earlier ask, coming after it, is left (a library switched off meanwhile). */
let sourcesAsked = 0;
async function loadSources() {
  if (!refs) return;
  const n = ++sourcesAsked;
  try {
    const r = await refs.sources();
    if (n !== sourcesAsked) return;
    sources.value = lastShown.sources = r;
    failed.value = null;
  } catch (e) {
    if (n === sourcesAsked) failed.value = e instanceof Error ? e.message : String(e);
  }
}

let poll: ReturnType<typeof setTimeout> | null = null;
async function loadLibrary() {
  if (poll) clearTimeout(poll);
  poll = null;
  const l = shown.value;
  if (!refs || !l) return;
  try {
    const r = await refs.collections(l.source.id, l.library.id);
    if (shown.value !== l) return;
    collections.value = r.collections;
    copy.value = { updated: r.updated, size: r.size, problem: r.problem };
    Object.assign(lastShown, { library: l.value, collections: r.collections, copy: copy.value });
    if (collection.value && collection.value !== ON_THEIR_OWN && !r.collections.some((c) => c.id === collection.value)) collection.value = null;
    void loadOwnNotes();
    // A copy being made the first time: looked at again until it is.
    if (!r.updated && !r.problem) poll = setTimeout(() => void loadLibrary().then(() => loadItems()), 2000);
  } catch (e) {
    failed.value = e instanceof Error ? e.message : String(e);
  }
}

// The next page of items asked for as the list's end comes within reach of its bottom: watched anew after each page,
// so a short list that still shows its end goes on to the next.
const list = useTemplateRef<HTMLElement>('list');
const end = useTemplateRef<HTMLElement>('end');
let endSeen: IntersectionObserver | null = null;
watch([end, items], () => {
  endSeen?.disconnect();
  endSeen = null;
  if (!end.value || typeof IntersectionObserver === 'undefined') return;
  endSeen = new IntersectionObserver((seen) => {
    if (seen.some((e) => e.isIntersecting) && !loading.value && items.value.length < total.value) void loadItems(true);
  }, { root: list.value, rootMargin: '0px 0px 400px 0px' });
  endSeen.observe(end.value);
}, { flush: 'post' });
onBeforeUnmount(() => endSeen?.disconnect());

let asked = 0;
async function loadItems(more = false) {
  const l = shown.value;
  if (!refs || !l) return;
  if (collection.value === ON_THEIR_OWN) {
    // Notes on their own have no list of items to go back down (0429): nothing left to restore.
    if (restoring?.collection === ON_THEIR_OWN) restoring = null;
    return;
  }
  const n = ++asked;
  loading.value = true;
  // Going back to where the list was (0429): as many items as it showed then, at once.
  const back = !more && restoring?.library === l.value && restoring.collection === collection.value ? restoring : null;
  try {
    const r = await refs.items(l.source.id, l.library.id, { collection: collection.value, text: text.value, sort: sort.value, start: more ? items.value.length : 0, limit: back ? Math.max(PAGE, back.count) : PAGE });
    if (n !== asked) return;
    items.value = more ? [...items.value, ...r.items] : r.items;
    total.value = r.total;
    failed.value = null;
    Object.assign(lastShown, { library: l.value, query: queryOf(l.value, collection.value, text.value, sort.value), items: items.value, total: r.total });
    if (back && restoring === back) {
      restoring = null;
      await nextTick();
      if (list.value) list.value.scrollTop = back.scroll;
    }
  } catch (e) {
    if (n === asked) failed.value = e instanceof Error ? e.message : String(e);
  } finally {
    if (n === asked) loading.value = false;
  }
}

async function loadCited() {
  if (!refs) return;
  try {
    cited.value = await refs.cited();
  } catch {
    cited.value = [];
  }
}
const changed = computed(() => cited.value.filter((c) => c.changed));

/** An item shown whole, in the main area (0179: the Library's page `item`), its title the tab's (0178); ⌘ a tab, ⌥ beside (0192). */
function choose(id: string, title?: string | null, e?: MouseEvent) {
  if (props.ctx.window.showPage('item', title ? { id, title } : { id }, { in: e ? openIn(e) : 'here' })) selected.value = id;
}

/** The item whose page is shown, marked in the list; the Markdown document open, kept as the last one (0179). */
const follow = () => {
  const opened = props.nav.selected();
  if (opened && /\.(md|markdown)$/i.test(opened)) lastDocument.value = opened;
  const page = props.ctx.window.shownPage();
  selected.value = page?.page === 'item' ? String((page.arg as { id?: string } | null)?.id ?? '') || null : null;
};
follow();
const offSelected = props.nav.onChange(follow);
onBeforeUnmount(offSelected);

async function update(entries?: { file: string; key: string }[]) {
  if (!refs) return;
  updating.value = true;
  try {
    const n = await refs.updateCited(entries);
    props.ctx.notify(S.updated(n), 'info');
    await loadCited();
  } catch (e) {
    props.ctx.notify(e instanceof Error ? e.message : String(e), 'warn');
  } finally {
    updating.value = false;
  }
}

/**
 * An item dragged out: its address for an editor that cites (cited where it lands), and, for anywhere else, its
 * citation where the workspace has one, else how it reads.
 */
function drag(e: DragEvent, it: ReferenceListItem) {
  if (!e.dataTransfer) return;
  e.dataTransfer.effectAllowed = 'copy';
  e.dataTransfer.setData(REFERENCE_DRAG_TYPE, it.id);
  e.dataTransfer.setData('text/plain', it.cited ? `[@${it.cited}]` : [who(it.authors), it.year && `(${it.year})`, it.title].filter(Boolean).join(' '));
}

function toggle(id: string) {
  const next = new Set(expanded.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  expanded.value = next;
}

let typing: ReturnType<typeof setTimeout> | null = null;
watch(text, () => {
  restoring = null;
  keep({ text: text.value, scroll: 0 });
  if (typing) clearTimeout(typing);
  typing = setTimeout(() => void loadItems(), 150);
});
watch([collection, sort], () => {
  if (restoring && restoring.collection !== collection.value) restoring = null;
  keep({ sort: sort.value, collection: collection.value });
  void loadItems();
});
watch(treeOpen, (open) => keep({ treeOpen: open }));
watch(expanded, (open) => keep({ expanded: [...open] }));
watch(() => shown.value?.value, (v) => {
  if (v) keep({ library: v });
  // The collection chosen there before, going back to it (0429); another library, its whole.
  if (restoring && restoring.library !== v) restoring = null;
  collection.value = restoring ? restoring.collection : null;
  selected.value = null;
  void loadLibrary();
  void loadItems();
});

// How far down the list is, kept as it scrolls and as the view is taken down (0429), unless it has not got back yet.
let scrolled: ReturnType<typeof setTimeout> | null = null;
function keepScroll() {
  if (restoring || !list.value) return;
  keep({ scroll: list.value.scrollTop, count: items.value.length });
}
function onScroll() {
  if (scrolled) clearTimeout(scrolled);
  scrolled = setTimeout(keepScroll, 200);
}

// What the workspace cites changes as people cite (here, or by typing @): looked at again with the files.
let filesTimer: ReturnType<typeof setTimeout> | null = null;
const offFiles = props.nav.onChange(() => {
  if (filesTimer) clearTimeout(filesTimer);
  filesTimer = setTimeout(() => {
    void loadCited();
    void loadItems();
    void loadLinks();
  }, 500);
});
const offRefs = refs?.onChange(() => void loadSources()) ?? (() => undefined);
onMounted(() => {
  void loadSources();
  void loadCited();
  void loadLinks();
  // Drawn as it was (0429): its library is shown already, so looked at again here, not on its being chosen.
  if (before && shown.value) {
    void loadLibrary();
    void loadItems();
    if (listBefore && restoring) {
      const back = restoring;
      void nextTick(() => {
        if (list.value && restoring === back && items.value.length >= back.count) list.value.scrollTop = back.scroll;
      });
    }
  }
});

// ── Documents linked to notes (step 3): kept in step both ways by the host

const links = shallowRef<ReferenceLinkView[]>([]);

async function loadLinks() {
  if (!refs) return;
  try {
    links.value = await refs.links();
  } catch { /* shown as not linked */ }
}

// ── Notes on their own (a library's, not an item's): shown in the items' place, chosen in the collections' tree

/** The library's notes on their own. */
const ownNotes = shallowRef<ReferenceNoteView[]>(before?.ownNotes ?? []);
async function loadOwnNotes() {
  const l = shown.value;
  if (!refs || !l) return;
  try {
    const r = await refs.libraryNotes(l.source.id, l.library.id);
    if (shown.value === l) ownNotes.value = lastShown.ownNotes = r;
  } catch {
    ownNotes.value = [];
  }
}
onBeforeUnmount(() => {
  keepScroll();
  offFiles();
  offRefs();
  for (const t of [poll, typing, filesTimer, scrolled]) if (t) clearTimeout(t);
});

// ── How an item is shown

function who(names: string[]): string {
  return names.length > 2 ? `${names[0]} et al.` : names.join(' & ');
}
</script>

<template>
  <div class="library-view" data-testid="library-view">
    <p v-if="!refs" class="library-note">{{ S.noSource }}</p>
    <template v-else-if="sources">
      <p v-if="!sources.length" class="library-note" data-testid="library-empty">{{ S.noSource }}</p>
      <!-- Where the key is added, or the libraries switched on: a link to there (0183), at the source's own settings where there is one. -->
      <SettingsNote v-else-if="!sources.some((s) => s.account)" :ctx="ctx" :text="S.noKey(sources.map((s) => s.label).join(' or '))" />
      <SettingsNote v-else-if="!libraries.length" :ctx="ctx" :text="S.allOff" />
      <template v-else-if="shown">
        <div class="library-head">
          <select v-if="libraries.length > 1" v-model="chosen" class="library-choose" :aria-label="S.library" data-testid="library-choose">
            <option v-for="l in libraries" :key="l.value" :value="l.value">{{ l.library.name }}</option>
          </select>
          <input v-model="text" type="search" class="library-search" :placeholder="S.search" :aria-label="S.search" spellcheck="false" data-testid="library-search">
        </div>

        <!-- Its collections, a tree: the whole library, or one collection. -->
        <div class="library-collections">
          <button type="button" class="library-tree-toggle" :aria-expanded="treeOpen" data-testid="library-collections-toggle" @click="treeOpen = !treeOpen">
            <span class="library-caret" :class="{ 'library-caret-open': treeOpen }" aria-hidden="true">›</span>{{ collectionName }}
          </button>
          <ul v-if="treeOpen" class="library-tree" role="tree">
            <li role="treeitem" :aria-selected="collection === null">
              <button type="button" class="library-tree-row" :class="{ 'library-tree-row-active': collection === null }" data-testid="library-all" @click="collection = null">{{ S.allItems }}</button>
            </li>
            <li v-if="ownNotes.length" role="treeitem" :aria-selected="collection === ON_THEIR_OWN">
              <button type="button" class="library-tree-row" :class="{ 'library-tree-row-active': collection === ON_THEIR_OWN }" data-testid="library-own-notes" @click="collection = ON_THEIR_OWN">
                <span class="library-tree-name">{{ S.ownNotes }}</span><span class="library-count">{{ ownNotes.length }}</span>
              </button>
            </li>
            <li v-for="r in tree" :key="r.c.id" role="treeitem" :aria-selected="collection === r.c.id" :aria-expanded="r.more ? expanded.has(r.c.id) : undefined">
              <div class="library-tree-line" :style="{ paddingLeft: `${r.depth * 12}px` }">
                <button v-if="r.more" type="button" class="library-tree-caret" :aria-label="r.c.name" @click="toggle(r.c.id)">
                  <span class="library-caret" :class="{ 'library-caret-open': expanded.has(r.c.id) }" aria-hidden="true">›</span>
                </button>
                <span v-else class="library-tree-caret" />
                <button type="button" class="library-tree-row" :class="{ 'library-tree-row-active': collection === r.c.id }" :data-testid="`library-collection:${r.c.id}`" @click="collection = r.c.id">
                  <span class="library-tree-name">{{ r.c.name }}</span><span class="library-count">{{ r.c.size }}</span>
                </button>
              </div>
            </li>
          </ul>
        </div>

        <div class="library-bar">
          <span data-testid="library-total">{{ copy && !copy.updated && !copy.problem ? S.copying : collection === ON_THEIR_OWN ? S.notes(ownNotes.length) : S.items(total) }}</span>
          <label v-if="collection !== ON_THEIR_OWN" class="library-sort">{{ S.sort }}
            <select v-model="sort" data-testid="library-sort">
              <option v-for="(label, k) in S.sorts" :key="k" :value="k">{{ label }}</option>
            </select>
          </label>
        </div>
        <p v-if="copy?.problem" class="library-note warn" role="alert">{{ copy.problem }}</p>
        <p v-if="failed" class="library-note warn" role="alert">{{ failed }}</p>

        <!-- Notes on their own, in the items' place: as an item's are. -->
        <div v-if="collection === ON_THEIR_OWN" class="library-items">
          <NoteList v-if="refs" :ctx="ctx" :nav="nav" :refs="refs" :notes="ownNotes" :links="links" @links="(l) => (links = l)" />
        </div>
        <ol v-else ref="list" class="library-items" data-testid="library-items" @scroll.passive="onScroll">
          <li v-for="it in items" :key="it.id" class="library-item" :class="{ 'library-item-open': selected === it.id }" :data-testid="`library-item:${it.id}`">
            <button type="button" class="library-row" :aria-current="selected === it.id ? 'page' : undefined" draggable="true" :title="S.dragTitle" @click="choose(it.id, it.title, $event)" @dragstart="drag($event, it)">
              <span class="library-who">{{ who(it.authors) || S.untitled }}<template v-if="it.year"> ({{ it.year }})</template></span>
              <span class="library-title">{{ it.title || S.untitled }}</span>
              <span v-if="it.cited" class="library-cited" :title="S.cited(it.cited, nav.workspaceName())" data-testid="library-cited">@{{ it.cited }}</span>
            </button>
          </li>
          <li v-if="!items.length && !loading && copy?.updated" class="library-note">{{ text || collection ? S.nothingFound : S.nothing }}</li>
          <!-- The next page asked for as this comes into view (and More, where that does not come about). -->
          <li v-if="items.length < total" ref="end" data-testid="library-end">
            <button type="button" class="library-more" :disabled="loading" data-testid="library-more" @click="loadItems(true)">{{ loading ? S.loading : S.more }}</button>
          </li>
        </ol>

        <!-- Cited entries that differ from the library now: updated only when asked. -->
        <div v-if="changed.length" class="library-foot" data-testid="library-changed">
          <span>{{ S.changed(changed.length, shown.source.label) }}</span>
          <button type="button" :disabled="updating" data-testid="library-update" @click="update()">{{ updating ? S.updating : S.update }}</button>
        </div>
      </template>
    </template>
    <p v-else-if="failed" class="library-note warn" role="alert">{{ failed }}</p>
    <p v-else class="library-note">{{ S.loading }}</p>
  </div>
</template>

