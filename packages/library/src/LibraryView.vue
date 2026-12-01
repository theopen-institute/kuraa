<script setup lang="ts">
// The Library (0177, step 2), a navigation view: your reference libraries
// browsed. One library at a time (chosen at the top where more than one is
// switched on), searched as you type, its collections as a tree to narrow it to
// one, its items in pages in the order chosen, each marked where the workspace
// cites it. An item chosen opens below itself: its details, Cite (in the
// document last written in, at its cursor, as typing @ does) and Open in Zotero.
// Cited entries that differ from the library now are counted at the foot, with
// Update: never on their own, as a changed entry changes the rendered documents.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { browserStorage, openIn } from '@kuraa/feature-kit/client';
import type { CitedEntryView, NavigationContext, ReferenceCollectionView, ReferenceLinkView, ReferenceListItem, ReferenceNoteView, ReferenceService, ReferenceSourceView } from '@kuraa/feature-kit/client';
import { REFERENCE_DRAG_TYPE } from '@kuraa/editor-kit';
import NoteList from './NoteList.vue';
import SettingsNote from './SettingsNote.vue';
import { lastDocument } from './store.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: NavigationContext }>();
const PAGE = 50;
const KEPT = 'kuraa:library';
/** The collections tree's entry for notes on their own (a library's, not an item's). */
const ON_THEIR_OWN = '\u0000notes';

/** The core's reference libraries; absent in a core from before them. */
const refs: ReferenceService | undefined = (() => {
  try {
    return props.ctx.host.references;
  } catch {
    return undefined;
  }
})();

type Sort = 'author' | 'year' | 'title' | 'added';
/** What this browser keeps of the view for you (0173: your own storage): the library shown and the order. */
function kept(): { library?: string; sort?: Sort } {
  try {
    return JSON.parse(browserStorage().local.get(KEPT) ?? '{}') as { library?: string; sort?: Sort };
  } catch {
    return {};
  }
}
function keep(v: { library?: string; sort?: Sort }) {
  try {
    browserStorage().local.set(KEPT, JSON.stringify({ ...kept(), ...v }));
  } catch { /* not kept: no matter */ }
}

const sources = shallowRef<ReferenceSourceView[] | null>(null);
const failed = ref<string | null>(null);
/** The library shown, as `source library`. */
const chosen = ref<string>(kept().library ?? '');
const libraries = computed(() => (sources.value ?? []).flatMap((s) => s.libraries.map((l) => ({ value: `${s.id} ${l.id}`, source: s, library: l }))));
/** The sources your key is added to. */
const withKey = computed(() => (sources.value ?? []).filter((s) => s.account));
const shown = computed(() => libraries.value.find((l) => l.value === chosen.value) ?? libraries.value[0] ?? null);

const collections = shallowRef<ReferenceCollectionView[]>([]);
const copy = shallowRef<{ updated: string | null; size: number; problem: string | null } | null>(null);
const collection = ref<string | null>(null);
const treeOpen = ref(false);
const expanded = ref(new Set<string>());
const text = ref('');
const sort = ref<Sort>(kept().sort ?? 'author');
const items = shallowRef<ReferenceListItem[]>([]);
const total = ref(0);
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

async function loadSources() {
  if (!refs) return;
  try {
    sources.value = await refs.sources();
    failed.value = null;
  } catch (e) {
    failed.value = e instanceof Error ? e.message : String(e);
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
  if (!refs || !l || collection.value === ON_THEIR_OWN) return;
  const n = ++asked;
  loading.value = true;
  try {
    const r = await refs.items(l.source.id, l.library.id, { collection: collection.value, text: text.value, sort: sort.value, start: more ? items.value.length : 0, limit: PAGE });
    if (n !== asked) return;
    items.value = more ? [...items.value, ...r.items] : r.items;
    total.value = r.total;
    failed.value = null;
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
  if (props.ctx.showPage('item', title ? { id, title } : { id }, { in: e ? openIn(e) : 'here' })) selected.value = id;
}

/** The item whose page is shown, marked in the list; the Markdown document open, kept as the last one (0179). */
const opened = ref(props.ctx.selected());
const follow = () => {
  opened.value = props.ctx.selected();
  if (opened.value && /\.(md|markdown)$/i.test(opened.value)) lastDocument.value = opened.value;
  const page = props.ctx.shownPage();
  selected.value = page?.page === 'item' ? String((page.arg as { id?: string } | null)?.id ?? '') || null : null;
};
follow();
const offSelected = props.ctx.onChange(follow);
onBeforeUnmount(offSelected);
const openDocument = computed(() => (opened.value && /\.(md|markdown)$/i.test(opened.value) ? opened.value : null));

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
  if (typing) clearTimeout(typing);
  typing = setTimeout(() => void loadItems(), 150);
});
watch([collection, sort], () => {
  keep({ sort: sort.value });
  void loadItems();
});
watch(() => shown.value?.value, (v) => {
  if (v) keep({ library: v });
  collection.value = null;
  selected.value = null;
  void loadLibrary();
  void loadItems();
});

// What the workspace cites changes as people cite (here, or by typing @): looked at again with the files.
let filesTimer: ReturnType<typeof setTimeout> | null = null;
const offFiles = props.ctx.onChange(() => {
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
const ownNotes = shallowRef<ReferenceNoteView[]>([]);
async function loadOwnNotes() {
  const l = shown.value;
  if (!refs || !l) return;
  try {
    const r = await refs.libraryNotes(l.source.id, l.library.id);
    if (shown.value === l) ownNotes.value = r;
  } catch {
    ownNotes.value = [];
  }
}
onBeforeUnmount(() => {
  offFiles();
  offRefs();
  for (const t of [poll, typing, filesTimer]) if (t) clearTimeout(t);
});

// ── How an item is shown

function who(names: string[]): string {
  return names.length > 2 ? `${names[0]} et al.` : names.join(' & ');
}
</script>

<template>
  <div class="library" data-testid="library-view">
    <p v-if="!refs" class="library-note">{{ S.noSource }}</p>
    <template v-else-if="sources">
      <p v-if="!sources.length" class="library-note" data-testid="library-empty">{{ S.noSource }}</p>
      <!-- Where the key is added, or the libraries switched on: a link to there (0183), at the source's own settings where there is one. -->
      <SettingsNote v-else-if="!sources.some((s) => s.account)" :ctx="ctx" :text="S.noKey(sources.map((s) => s.label).join(' or '))" :source="sources.length === 1 ? sources[0]!.id : null" />
      <SettingsNote v-else-if="!libraries.length" :ctx="ctx" :text="S.allOff" :source="withKey.length === 1 ? withKey[0]!.id : null" />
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
            <span class="library-caret" :class="{ open: treeOpen }" aria-hidden="true">›</span>{{ collectionName }}
          </button>
          <ul v-if="treeOpen" class="library-tree" role="tree">
            <li role="treeitem" :aria-selected="collection === null">
              <button type="button" class="library-tree-row" :class="{ active: collection === null }" data-testid="library-all" @click="collection = null">{{ S.allItems }}</button>
            </li>
            <li v-if="ownNotes.length" role="treeitem" :aria-selected="collection === ON_THEIR_OWN">
              <button type="button" class="library-tree-row" :class="{ active: collection === ON_THEIR_OWN }" data-testid="library-own-notes" @click="collection = ON_THEIR_OWN">
                <span class="library-tree-name">{{ S.ownNotes }}</span><span class="library-count">{{ ownNotes.length }}</span>
              </button>
            </li>
            <li v-for="r in tree" :key="r.c.id" role="treeitem" :aria-selected="collection === r.c.id" :aria-expanded="r.more ? expanded.has(r.c.id) : undefined">
              <div class="library-tree-line" :style="{ paddingLeft: `${r.depth * 12}px` }">
                <button v-if="r.more" type="button" class="library-tree-caret" :aria-label="r.c.name" @click="toggle(r.c.id)">
                  <span class="library-caret" :class="{ open: expanded.has(r.c.id) }" aria-hidden="true">›</span>
                </button>
                <span v-else class="library-tree-caret" />
                <button type="button" class="library-tree-row" :class="{ active: collection === r.c.id }" :data-testid="`library-collection:${r.c.id}`" @click="collection = r.c.id">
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
          <NoteList v-if="refs" :ctx="ctx" :refs="refs" :notes="ownNotes" :links="links" :open-document="openDocument" @links="(l) => (links = l)" />
        </div>
        <ol v-else ref="list" class="library-items" data-testid="library-items">
          <li v-for="it in items" :key="it.id" class="library-item" :class="{ open: selected === it.id }" :data-testid="`library-item:${it.id}`">
            <button type="button" class="library-row" :aria-current="selected === it.id ? 'page' : undefined" draggable="true" :title="S.dragTitle" @click="choose(it.id, it.title, $event)" @dragstart="drag($event, it)">
              <span class="library-who">{{ who(it.authors) || S.untitled }}<template v-if="it.year"> ({{ it.year }})</template></span>
              <span class="library-title">{{ it.title || S.untitled }}</span>
              <span v-if="it.cited" class="library-cited" :title="S.cited(it.cited)" data-testid="library-cited">@{{ it.cited }}</span>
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

<style>
.library { flex: 1; min-height: 0; display: flex; flex-direction: column; font-size: var(--fs-13); }
.library-note { margin: 0; padding: var(--sp-8) var(--sp-12); color: var(--muted); font-size: var(--fs-12); }
.library-note.warn { color: var(--warn, #b45309); }
.library-head { display: grid; gap: var(--sp-6); padding: var(--sp-8) var(--sp-10) var(--sp-4); }
.library-choose, .library-search { width: 100%; min-width: 0; font-size: var(--fs-12); }
.library-collections { padding: 0 var(--sp-6); }
.library-tree-toggle { display: flex; align-items: center; gap: var(--sp-4); width: 100%; text-align: left; border: 0; background: none; padding: var(--sp-3) var(--sp-4); border-radius: var(--r-5); font-size: var(--fs-12); font-weight: 600; }
.library-caret { display: inline-block; width: 12px; color: var(--muted); transition: transform 0.1s; }
.library-caret.open { transform: rotate(90deg); }
.library-tree { list-style: none; margin: 0 0 4px; padding: 0; max-height: 40vh; overflow: auto; }
.library-tree-line { display: flex; align-items: center; }
.library-tree-caret { flex: none; width: 16px; border: 0; background: none; padding: 0; }
.library-tree-row { flex: 1; display: flex; gap: var(--sp-6); justify-content: space-between; min-width: 0; text-align: left; border: 0; background: none; padding: var(--sp-2) var(--sp-6); border-radius: var(--r-5); font-size: var(--fs-12); }
.library-tree > li > .library-tree-row { padding-left: var(--sp-22); width: 100%; }
.library-tree-row.active { background: var(--selected); }
.library-tree-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.library-count { color: var(--muted); font-variant-numeric: tabular-nums; }
.library-bar { display: flex; align-items: baseline; justify-content: space-between; gap: var(--sp-8); padding: var(--sp-4) var(--sp-12); border-bottom: 1px solid var(--border); font-size: var(--fs-12); color: var(--muted); }
.library-sort { display: flex; align-items: baseline; gap: var(--sp-4); white-space: nowrap; }
.library-sort select { font-size: var(--fs-12); }
.library-items { list-style: none; margin: 0; padding: var(--sp-4) var(--sp-6) var(--sp-12); overflow: auto; flex: 1; }
.library-row { display: grid; grid-template-columns: 1fr auto; column-gap: var(--sp-6); width: 100%; text-align: left; border: 0; border-radius: var(--r-5); padding: var(--sp-3) var(--sp-6); background: none; }
.library-row:hover, .library-row:focus-visible, .library-item.open > .library-row { background: var(--selected); }
.library-who { font-weight: 600; font-size: var(--fs-12); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.library-title { grid-column: 1; font-size: var(--fs-12); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.library-cited { grid-column: 2; grid-row: 1 / span 2; align-self: center; font-size: var(--fs-11); color: var(--accent); }
.library-details { margin: 2px 0 6px; padding: var(--sp-6) var(--sp-8); border-left: 2px solid var(--accent-soft); font-size: var(--fs-12); }
.library-details p { margin: 0 0 4px; overflow-wrap: anywhere; }
.library-detail-title { font-weight: 600; }
.library-details .muted { color: var(--muted); }
.library-abstract { margin: 4px 0; }
.library-abstract summary { cursor: pointer; color: var(--muted); }
.library-actions { display: flex; align-items: center; gap: var(--sp-10); margin-top: 6px; }
.library-link { border: 0; background: none; padding: 0; color: var(--accent); font-size: var(--fs-12); cursor: pointer; }
.library-more { width: 100%; font-size: var(--fs-12); padding: var(--sp-4) var(--sp-6); margin-top: 4px; }
.library-notes { list-style: none; margin: 4px 0; padding: 0; }
.library-note-title { display: flex; align-items: center; gap: var(--sp-2); width: 100%; text-align: left; border: 0; background: none; padding: var(--sp-2) 0; font-size: var(--fs-12); }
.library-note-body { margin: 2px 0 6px 14px; }
.library-note-text { font-size: var(--fs-12); line-height: 1.45; max-height: 50vh; overflow: auto; }
.library-note-text :is(h1, h2, h3, h4, h5, h6) { font-size: var(--fs-13); margin: 6px 0 2px; }
.library-note-text :is(p, ul, ol, blockquote, pre, table) { margin: 0 0 6px; }
.library-note-text :is(ul, ol) { padding-left: var(--sp-18); }
.library-note-text pre { white-space: pre-wrap; }
.library-note-text .bracketed-span { background: var(--accent-soft); border-radius: var(--r-2); }
.library-link-state p { margin: 0 0 4px; }
.library-state-not-sent, .library-state-conflict, .library-state-gone, .library-state-problem { color: var(--warn, #b45309); }
.library-foot { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-8); padding: var(--sp-6) var(--sp-12); border-top: 1px solid var(--border); font-size: var(--fs-12); }
</style>
