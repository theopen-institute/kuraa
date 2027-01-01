<script setup lang="ts">
// The Library (0177, step 2), a navigation view: your reference libraries
// browsed. One library at a time (chosen at the top where more than one is
// switched on), searched as you type, its collections as a tree to narrow it to
// one, its items in pages in the order chosen, each marked where the workspace
// cites it. An item chosen opens below itself: its details, Cite (in the
// document last written in, at its cursor, as typing @ does) and Open in Zotero;
// its PDF is opened from its row too (1131).
// Cited entries that differ from the library now are counted at the foot, with
// Update: never on their own, as a changed entry changes the rendered documents.
// The person's (0429): what was chosen in it (the library, the collection, what is
// typed, the order, the tree, how far down) is kept for them in this browser,
// whichever workspace is open, and the view drawn again on a switch starts as it
// was (store.ts: lastShown) while it looks again.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue';
import { browserStorage, openIn } from '@kuraa-writer/page-kit';
import { useForHost, useForHostPages } from '@kuraa-writer/feature-ui';
import type { PageContext, ViewNavigation } from '@kuraa-writer/page-kit';
import { REFERENCE_DRAG_TYPE } from './contract.js';
import NoteList from './NoteList.vue';
import SettingsNote from './SettingsNote.vue';
import { fileShown } from './files.js';
import { lastDocument, lastShown } from './store.js';
import { S } from './strings.js';
import type { CitedEntryView, ReferenceCollectionView, ReferenceLinkView, ReferenceListItem, ReferenceNoteView, ReferenceService } from './contract.js';
import { REFERENCE_SERVICE } from './contract.js';

// Its feature's context, and what navigation gives a view.
const props = defineProps<{ ctx: PageContext; nav: ViewNavigation }>();
const PAGE = 50;
const KEPT = 'kuraa:library';
/** The collections tree's entry for notes on their own (a library's, not an item's). */
const ON_THEIR_OWN = '\u0000notes';

/** The core's reference libraries; absent in a core from before them. */
const refs: ReferenceService | undefined = props.ctx.service(REFERENCE_SERVICE) ?? undefined;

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

// What it reads of the host, through the page's cache of answers (feature-ui's useForHost, 0524): each kept under the
// host the page shows and what it is of (an answer to a library no longer shown never lands on the one that is), asked
// once at a time, those wanted meanwhile one more after; what was shown before kept while the next is asked.

/** The person's reference libraries; asked again as References says they changed. */
const sourcesAsked = useForHost(['library', 'sources'], () => refs!.sources(), { enabled: !!refs, keep: true, placeholder: () => before?.sources ?? undefined });
const sources = computed(() => sourcesAsked.value.value ?? null);
watch(sourcesAsked.answeredAt, () => {
  if (sourcesAsked.value.value && !sourcesAsked.placeholder.value) lastShown.sources = sourcesAsked.value.value;
});
/** The library shown, as `source library`. */
const chosen = ref<string>(was.library ?? '');
const libraries = computed(() => (sources.value ?? []).flatMap((s) => s.libraries.map((l) => ({ value: `${s.id} ${l.id}`, source: s, library: l }))));
const shown = computed(() => libraries.value.find((l) => l.value === chosen.value) ?? libraries.value[0] ?? null);

/** The library shown's collections and its copy here; looked at again every 2 s while its copy is being made the first time. */
const libraryAsked = useForHost<Awaited<ReturnType<ReferenceService['collections']>>>(
  () => ['library', 'collections', shown.value?.value ?? null],
  () => refs!.collections(shown.value!.source.id, shown.value!.library.id),
  {
    enabled: () => !!refs && !!shown.value,
    pollMs: (r) => (r && !r.updated && !r.problem ? 2000 : false),
    keep: true,
    placeholder: () => (before?.copy && before.library === shown.value?.value ? { collections: before.collections, ...before.copy } : undefined),
  },
);
const collections = computed<ReferenceCollectionView[]>(() => libraryAsked.value.value?.collections ?? []);
const copy = computed(() => {
  const r = libraryAsked.value.value;
  return r ? { updated: r.updated, size: r.size, problem: r.problem } : null;
});
const collection = ref<string | null>(before ? was.collection ?? null : null);
const treeOpen = ref(was.treeOpen ?? false);
const expanded = ref(new Set<string>(was.expanded ?? []));
const text = ref(was.text ?? '');
/** What is typed, as asked for: a moment after typing stops. */
const typed = ref(text.value);
const sort = ref<Sort>(was.sort ?? 'author');
// The list as last drawn, where it is this one: where the workspace cites each, the workspace's, left to the look again.
const listBefore = before && before.query === queryOf(was.library, was.collection, was.text, was.sort) ? before : null;
/**
 * Where the view was, to go back to (0429): the collection, chosen again once its library is shown, and how far down
 * the list was, once enough of it is there. Null once done, or once something else is chosen.
 */
let restoring: { library: string; collection: string | null; scroll: number; count: number } | null = was.library
  ? { library: was.library, collection: was.collection ?? null, scroll: was.scroll ?? 0, count: was.count ?? 0 }
  : null;
/** Going back to where the list was, while this is its list. */
const back = () => (restoring && restoring.library === shown.value?.value && restoring.collection === collection.value ? restoring : null);
const selected = ref<string | null>(null);

/** Which list the items shown are. */
const itemsKey = computed(() => queryOf(shown.value?.value, collection.value, typed.value, sort.value));
/**
 * How many items each list's first page asks for: a page's, or, going back to where the list was (0429), as many as it
 * showed then, at once; the same when it is asked again, so the list does not shrink under the person.
 */
const firstCounts = new Map<string, number>();
type ItemsPage = Awaited<ReturnType<ReferenceService['items']>>;
/** The items of the library (or collection) shown, in pages, the next asked for as the list's end comes near. */
const itemsAsked = useForHostPages<ItemsPage, number>(
  () => ['library', 'items', itemsKey.value],
  (start) => {
    const l = shown.value!;
    const key = itemsKey.value;
    const first = firstCounts.get(key) ?? Math.max(PAGE, back()?.count ?? 0);
    firstCounts.set(key, first);
    return refs!.items(l.source.id, l.library.id, { collection: collection.value, text: typed.value, sort: sort.value, start, limit: start ? PAGE : first });
  },
  {
    first: 0,
    next: (last, all) => {
      const had = all.reduce((n, p) => n + p.items.length, 0);
      return last.items.length && had < last.total ? had : undefined;
    },
    enabled: () => !!refs && !!shown.value && collection.value !== ON_THEIR_OWN,
    keep: true,
    placeholder: () => (listBefore && listBefore.query === itemsKey.value ? { items: listBefore.items.map((it) => ({ ...it, cited: null })), total: listBefore.total } : undefined),
  },
);
const items = computed<ReferenceListItem[]>(() => itemsAsked.pages.value?.flatMap((p) => p.items) ?? []);
const total = computed(() => itemsAsked.pages.value?.at(-1)?.total ?? 0);
const loading = itemsAsked.asking;
const more = () => void itemsAsked.more();

/** The library's notes on their own (a library's, not an item's): shown in the items' place, chosen in the collections' tree. */
const ownNotesAsked = useForHost<ReferenceNoteView[]>(
  () => ['library', 'own-notes', shown.value?.value ?? null],
  () => refs!.libraryNotes(shown.value!.source.id, shown.value!.library.id),
  { enabled: () => !!refs && !!shown.value, keep: true, placeholder: () => (before && before.library === shown.value?.value ? before.ownNotes : undefined) },
);
const ownNotes = computed(() => (ownNotesAsked.error.value ? [] : ownNotesAsked.value.value ?? []));
watch(ownNotesAsked.answeredAt, () => {
  if (ownNotesAsked.value.value && !ownNotesAsked.placeholder.value) lastShown.ownNotes = ownNotesAsked.value.value;
});

/** Where the workspace cites what, and which of those differ from the library now; none where it cannot be read. */
const citedAsked = useForHost<CitedEntryView[]>(['library', 'cited'], () => refs!.cited(), { enabled: !!refs });
const cited = computed(() => (citedAsked.error.value ? [] : citedAsked.value.value ?? []));
const changed = computed(() => cited.value.filter((c) => c.changed));

/** Documents linked to notes (step 3), kept in step both ways by the host; as they were, where they cannot be read. */
const linksAsked = useForHost<ReferenceLinkView[]>(['library', 'links'], () => refs!.links(), { enabled: !!refs });
const links = computed(() => linksAsked.value.value ?? []);

/** Why the libraries, the library shown or its list could not be read, while it could not (of what is shown now). */
const failed = computed(() => {
  const e = sourcesAsked.error.value ?? libraryAsked.error.value ?? itemsAsked.error.value;
  return e ? e.message : null;
});

/** The library shown, as it answers: kept for the view drawn again; its collection, where it has gone, no longer chosen. */
let copyingOf: string | null = null;
watch(libraryAsked.answeredAt, () => {
  const r = libraryAsked.value.value;
  const l = shown.value;
  if (!r || !l || libraryAsked.placeholder.value) return;
  Object.assign(lastShown, { library: l.value, collections: r.collections, copy: copy.value });
  if (collection.value && collection.value !== ON_THEIR_OWN && !r.collections.some((c) => c.id === collection.value)) collection.value = null;
  // Looked at again while its copy is being made: its items and notes with it, as they come.
  if (copyingOf === l.value) {
    void itemsAsked.load();
    void ownNotesAsked.load();
  }
  copyingOf = !r.updated && !r.problem ? l.value : null;
});

/** The list, as it answers: kept for the view drawn again, and, going back to where it was (0429), scrolled there. */
watch(itemsAsked.answeredAt, async () => {
  const l = shown.value;
  if (!l || !itemsAsked.pages.value || itemsAsked.placeholder.value) return;
  Object.assign(lastShown, { library: l.value, query: itemsKey.value, items: items.value, total: total.value });
  const b = back();
  if (!b) return;
  restoring = null;
  await nextTick();
  if (list.value) list.value.scrollTop = b.scroll;
});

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
    if (seen.some((e) => e.isIntersecting)) more();
  }, { root: list.value, rootMargin: '0px 0px 400px 0px' });
  endSeen.observe(end.value);
}, { flush: 'post' });
onBeforeUnmount(() => endSeen?.disconnect());

/** An item shown whole, in the main area (0179: the Library's page `item`), its title the tab's (0178); ⌘ a tab, ⌥ beside (0192). */
function choose(id: string, title?: string | null, e?: MouseEvent) {
  if (props.ctx.window.showPage('item', title ? { id, title } : { id }, { in: e ? openIn(e) : 'here' })) selected.value = id;
}

/** Its PDF, without its page first (1131): fetched there, as from its page (0185). */
function openPdf(it: ReferenceListItem, e: MouseEvent) {
  if (it.pdf) props.ctx.window.showPage('file', fileShown({ id: it.id, title: it.title || S.untitled, from: shown.value?.source.label ?? '' }, it.pdf), { in: openIn(e) });
}

/** The item whose page, or whose file, is shown, marked in the list; the Markdown document open, kept as the last one (0179). */
const follow = () => {
  const opened = props.nav.selected();
  if (opened && /\.(md|markdown|qmd)$/i.test(opened)) lastDocument.value = opened;
  const page = props.ctx.window.shownPage();
  const arg = page?.arg as { id?: string; item?: string } | null | undefined;
  selected.value = (page?.page === 'item' ? arg?.id : page?.page === 'file' ? arg?.item : null) || null;
};
follow();
const offSelected = props.nav.onChange(follow);
onBeforeUnmount(offSelected);

const updating = ref(false);
async function update(entries?: { file: string; key: string }[]) {
  if (!refs) return;
  updating.value = true;
  try {
    const n = await refs.updateCited(entries);
    props.ctx.notify(S.updated(n), 'info');
    await citedAsked.load();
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
  typing = setTimeout(() => (typed.value = text.value), 150);
});
watch([collection, sort], () => {
  if (restoring && restoring.collection !== collection.value) restoring = null;
  keep({ sort: sort.value, collection: collection.value });
});
watch(treeOpen, (open) => keep({ treeOpen: open }));
watch(expanded, (open) => keep({ expanded: [...open] }));
watch(() => shown.value?.value, (v) => {
  if (v) keep({ library: v });
  // The collection chosen there before, going back to it (0429); another library, its whole.
  if (restoring && restoring.library !== v) restoring = null;
  collection.value = restoring ? restoring.collection : null;
  selected.value = null;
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

// What the workspace cites changes as people cite (here, or by typing @): looked at again with the files, not for one
// edited alone (0834: a title typed, not yet the host's).
let filesTimer: ReturnType<typeof setTimeout> | null = null;
const offFiles = props.nav.onChange((file) => {
  if (file) return;
  if (filesTimer) clearTimeout(filesTimer);
  filesTimer = setTimeout(() => {
    void citedAsked.load();
    void itemsAsked.load();
    void linksAsked.load();
  }, 500);
});
const offRefs = refs?.onChange(() => void sourcesAsked.load()) ?? (() => undefined);
onMounted(() => {
  // Drawn as it was (0429): down the list where it was, once as much of it is there.
  if (before && shown.value && listBefore && restoring) {
    const b = restoring;
    void nextTick(() => {
      if (list.value && restoring === b && items.value.length >= b.count) list.value.scrollTop = b.scroll;
    });
  }
});
onBeforeUnmount(() => {
  keepScroll();
  offFiles();
  offRefs();
  for (const t of [typing, filesTimer, scrolled]) if (t) clearTimeout(t);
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
          <NoteList v-if="refs" :ctx="ctx" :nav="nav" :refs="refs" :notes="ownNotes" :links="links" own @links="(l) => linksAsked.set(l)" />
        </div>
        <ol v-else ref="list" class="library-items" data-testid="library-items" @scroll.passive="onScroll">
          <li v-for="it in items" :key="it.id" class="library-item" :class="{ 'library-item-open': selected === it.id }" :data-testid="`library-item:${it.id}`">
            <button type="button" class="library-row" :aria-current="selected === it.id ? 'page' : undefined" draggable="true" :title="S.dragTitle" @click="choose(it.id, it.title, $event)" @dragstart="drag($event, it)">
              <span class="library-who">{{ who(it.authors) || S.untitled }}<template v-if="it.year"> ({{ it.year }})</template></span>
              <span class="library-title">{{ it.title || S.untitled }}</span>
              <span v-if="it.cited" class="library-cited" :title="S.cited(it.cited, nav.workspaceName())" data-testid="library-cited">@{{ it.cited }}</span>
            </button>
            <button v-if="it.pdf" type="button" class="library-pdf" :title="S.openPdf" :aria-label="S.openPdf" data-testid="library-pdf" @click="openPdf(it, $event)">{{ S.pdf }}</button>
          </li>
          <li v-if="!items.length && !loading && copy?.updated" class="library-note">{{ text || collection ? S.nothingFound : S.nothing }}</li>
          <!-- The next page asked for as this comes into view (and More, where that does not come about). -->
          <li v-if="items.length < total" ref="end" data-testid="library-end">
            <button type="button" class="library-more" :disabled="loading" data-testid="library-more" @click="more">{{ loading ? S.loading : S.more }}</button>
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

