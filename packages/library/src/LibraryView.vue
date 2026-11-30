<script setup lang="ts">
// The Library (0177, step 2), a navigation view: your reference libraries
// browsed. One library at a time (chosen at the top where more than one is
// switched on), searched as you type, its collections as a tree to narrow it to
// one, its items in pages in the order chosen, each marked where the workspace
// cites it. An item chosen opens below itself: its details, Cite (in the
// document last written in, at its cursor, as typing @ does) and Open in Zotero.
// Cited entries that differ from the library now are counted at the foot, with
// Update: never on their own, as a changed entry changes the rendered documents.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { browserStorage } from '@kuraa/feature-kit/client';
import type { CitedEntryView, NavigationContext, ReferenceCollectionView, ReferenceItemView, ReferenceLinkView, ReferenceListItem, ReferenceNoteReadView, ReferenceNoteView, ReferenceService, ReferenceSourceView } from '@kuraa/feature-kit/client';
import { REFERENCE_DRAG_TYPE } from '@kuraa/editor-kit';
import { editing } from './store.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: NavigationContext }>();
const PAGE = 50;
const KEPT = 'kuraa:library';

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
const details = shallowRef<ReferenceItemView | null>(null);
const citing = ref(false);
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
const collectionName = computed(() => collections.value.find((c) => c.id === collection.value)?.name ?? S.allItems);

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
    if (collection.value && !r.collections.some((c) => c.id === collection.value)) collection.value = null;
    // A copy being made the first time: looked at again until it is.
    if (!r.updated && !r.problem) poll = setTimeout(() => void loadLibrary().then(() => loadItems()), 2000);
  } catch (e) {
    failed.value = e instanceof Error ? e.message : String(e);
  }
}

let asked = 0;
async function loadItems(more = false) {
  const l = shown.value;
  if (!refs || !l) return;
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

async function choose(id: string) {
  notes.value = null;
  openNote.value = null;
  noteRead.value = null;
  if (selected.value === id) {
    selected.value = null;
    details.value = null;
    return;
  }
  selected.value = id;
  details.value = null;
  try {
    const d = await refs!.item(id);
    if (selected.value !== id) return;
    details.value = d;
    if (d.notes) {
      const n = await refs!.notes(id);
      if (selected.value === id) notes.value = n.notes;
    }
  } catch (e) {
    props.ctx.notify(e instanceof Error ? e.message : String(e), 'warn');
  }
}

// ── An item's notes (step 3): read below it, and copied into the workspace as a document of their own

const notes = shallowRef<ReferenceNoteView[] | null>(null);
const openNote = ref<string | null>(null);
const noteRead = shallowRef<ReferenceNoteReadView | null>(null);
const copying = ref(false);

async function readNote(id: string) {
  if (openNote.value === id) {
    openNote.value = null;
    noteRead.value = null;
    return;
  }
  openNote.value = id;
  noteRead.value = null;
  try {
    const r = await refs!.note(id);
    if (openNote.value === id) noteRead.value = r;
  } catch (e) {
    props.ctx.notify(e instanceof Error ? e.message : String(e), 'warn');
  }
}

/** The folder of the document open, where a copy goes (none: the top). */
function folderOpen(): string {
  const p = props.ctx.selected();
  return p && p.includes('/') ? p.slice(0, p.lastIndexOf('/') + 1) : '';
}

/** The Markdown document open, from which a new note can be made. */
const opened = ref(props.ctx.selected());
const offSelected = props.ctx.onChange(() => (opened.value = props.ctx.selected()));
onBeforeUnmount(offSelected);
const openDocument = computed(() => (opened.value && /\.(md|markdown)$/i.test(opened.value) ? opened.value : null));
const adding = ref(false);

async function newNote(item: string) {
  const path = openDocument.value;
  if (!path) return;
  adding.value = true;
  try {
    const r = await refs!.newNote(item, path);
    props.ctx.notify(r.linked ? S.noteAddedLinked(r.note.title || S.untitledNote, r.linked) : S.noteAdded(r.note.title || S.untitledNote), 'info');
    void loadLinks();
    if (selected.value === item) notes.value = (await refs!.notes(item)).notes;
  } catch (e) {
    props.ctx.notify(e instanceof Error ? e.message : String(e), 'warn');
  } finally {
    adding.value = false;
  }
}

async function copyNote(id: string) {
  copying.value = true;
  try {
    const r = await refs!.copyNote(id, folderOpen());
    // Just made: openFile asks the host for the files first, where the list does not have it yet.
    props.ctx.openFile(r.path);
    if (r.lost.length) props.ctx.notify(S.copiedLeaving(r.lost), 'info');
  } catch (e) {
    props.ctx.notify(e instanceof Error ? e.message : String(e), 'warn');
  } finally {
    copying.value = false;
  }
}

async function cite(id: string) {
  if (!refs) return;
  citing.value = true;
  try {
    if (!(await refs.citeInDocument(id))) props.ctx.notify(S.noDocument, 'info');
    else {
      await Promise.all([loadItems(), loadCited()]);
      if (selected.value === id) details.value = await refs.item(id);
    }
  } catch (e) {
    props.ctx.notify(e instanceof Error ? e.message : String(e), 'warn');
  } finally {
    citing.value = false;
  }
}

async function update(entries?: { file: string; key: string }[]) {
  if (!refs) return;
  updating.value = true;
  try {
    const n = await refs.updateCited(entries);
    props.ctx.notify(S.updated(n), 'info');
    await loadCited();
    if (selected.value) details.value = await refs.item(selected.value);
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
  details.value = null;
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
const linking = ref(false);
const syncing = ref(false);
const linkOf = (note: string) => links.value.find((l) => l.note === note) ?? null;

async function loadLinks(now = false) {
  if (!refs) return;
  try {
    links.value = await refs.links(now);
  } catch (e) {
    if (now) props.ctx.notify(e instanceof Error ? e.message : String(e), 'warn');
  }
}

async function linkNote(id: string) {
  linking.value = true;
  try {
    const r = await refs!.linkNote(id, folderOpen());
    await loadLinks();
    props.ctx.openFile(r.path);
  } catch (e) {
    props.ctx.notify(e instanceof Error ? e.message : String(e), 'warn');
  } finally {
    linking.value = false;
  }
}

/** The note a document of the workspace is linked to, if it is. */
const linkedDoc = (path: string) => links.value.find((l) => l.path === path) ?? null;

/** The note itself edited in place (0177, step 3), in the Library's window. */
function editInPlace(id: string) {
  editing.value = id;
  props.ctx.openPanel('note');
}

/** The document open linked to a note there is already: it takes the note's text (asked first). */
async function linkOpen(id: string, title: string) {
  const path = openDocument.value;
  if (!path || !refs) return;
  if (!(await props.ctx.ui.askConfirm(S.linkOpenAsk(path, title || S.untitledNote), S.linkOpenOk))) return;
  linking.value = true;
  try {
    await refs.linkDocument(id, path);
    await loadLinks();
  } catch (e) {
    props.ctx.notify(e instanceof Error ? e.message : String(e), 'warn');
  } finally {
    linking.value = false;
  }
}

async function syncNow() {
  syncing.value = true;
  try {
    await loadLinks(true);
  } finally {
    syncing.value = false;
  }
}

async function unlink(path: string) {
  try {
    await refs!.unlink(path);
    await loadLinks();
    props.ctx.notify(S.unlinked(path), 'info');
  } catch (e) {
    props.ctx.notify(e instanceof Error ? e.message : String(e), 'warn');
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
function people(csl: Record<string, unknown>, field: string): string {
  const list = Array.isArray(csl[field]) ? (csl[field] as Record<string, unknown>[]) : [];
  return list.map((p) => (p.literal ? String(p.literal) : [p.given, p.family].filter(Boolean).join(' '))).filter(Boolean).join(', ');
}
function where(csl: Record<string, unknown>): string {
  const s = (k: string) => (csl[k] === undefined || csl[k] === null ? '' : String(csl[k]));
  const vol = s('volume') ? `${s('volume')}${s('issue') ? `(${s('issue')})` : ''}` : '';
  return [s('container-title'), vol, s('page'), s('publisher')].filter(Boolean).join(', ');
}
function link(csl: Record<string, unknown>): { href: string; text: string } | null {
  if (typeof csl.DOI === 'string' && csl.DOI) return { href: `https://doi.org/${csl.DOI}`, text: `doi:${csl.DOI}` };
  if (typeof csl.URL === 'string' && /^https?:\/\//.test(csl.URL)) return { href: csl.URL, text: csl.URL };
  return null;
}
const day = (iso: string) => new Date(iso).toLocaleDateString();
</script>

<template>
  <div class="library" data-testid="library-view">
    <p v-if="!refs" class="library-note">{{ S.noSource }}</p>
    <template v-else-if="sources">
      <p v-if="!sources.length" class="library-note" data-testid="library-empty">{{ S.noSource }}</p>
      <p v-else-if="!sources.some((s) => s.account)" class="library-note" data-testid="library-empty">{{ S.noKey(sources.map((s) => s.label).join(' or ')) }}</p>
      <p v-else-if="!libraries.length" class="library-note" data-testid="library-empty">{{ S.allOff }}</p>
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
          <span data-testid="library-total">{{ copy && !copy.updated && !copy.problem ? S.copying : S.items(total) }}</span>
          <label class="library-sort">{{ S.sort }}
            <select v-model="sort" data-testid="library-sort">
              <option v-for="(label, k) in S.sorts" :key="k" :value="k">{{ label }}</option>
            </select>
          </label>
        </div>
        <p v-if="copy?.problem" class="library-note warn" role="alert">{{ copy.problem }}</p>
        <p v-if="failed" class="library-note warn" role="alert">{{ failed }}</p>

        <ol class="library-items" data-testid="library-items">
          <li v-for="it in items" :key="it.id" class="library-item" :class="{ open: selected === it.id }" :data-testid="`library-item:${it.id}`">
            <button type="button" class="library-row" :aria-expanded="selected === it.id" draggable="true" :title="S.dragTitle" @click="choose(it.id)" @dragstart="drag($event, it)">
              <span class="library-who">{{ who(it.authors) || S.untitled }}<template v-if="it.year"> ({{ it.year }})</template></span>
              <span class="library-title">{{ it.title || S.untitled }}</span>
              <span v-if="it.cited" class="library-cited" :title="S.cited(it.cited)" data-testid="library-cited">@{{ it.cited }}</span>
            </button>
            <!-- Chosen: its details, below it. -->
            <div v-if="selected === it.id" class="library-details" data-testid="library-details">
              <template v-if="details && details.id === it.id">
                <p class="library-detail-title">{{ details.title || S.untitled }}</p>
                <p v-if="people(details.csl, 'author')">{{ people(details.csl, 'author') }}</p>
                <p v-if="people(details.csl, 'editor')" class="muted">{{ people(details.csl, 'editor') }} (ed.)</p>
                <p v-if="where(details.csl) || details.year" class="muted">{{ [where(details.csl), details.year].filter(Boolean).join(', ') }}</p>
                <p v-if="link(details.csl)"><a :href="link(details.csl)!.href" target="_blank" rel="noopener noreferrer">{{ link(details.csl)!.text }}</a></p>
                <p v-if="details.collections.length" class="muted">{{ S.inCollections }} {{ details.collections.join(', ') }}</p>
                <p class="muted">
                  <template v-if="details.notes">{{ S.notes(details.notes) }} · </template>
                  <template v-if="details.attachments">{{ S.attachments(details.attachments) }} · </template>
                  <template v-if="details.added">{{ S.added(day(details.added)) }}</template>
                </p>
                <!-- Its notes: each read below it, and made a document of the workspace's own. -->
                <ul v-if="notes?.length" class="library-notes" data-testid="library-notes">
                  <li v-for="n in notes" :key="n.id" :data-testid="`library-note:${n.id}`">
                    <button type="button" class="library-note-title" :aria-expanded="openNote === n.id" @click="readNote(n.id)">
                      <span class="library-caret" :class="{ open: openNote === n.id }" aria-hidden="true">›</span>{{ n.title || S.untitledNote }}
                    </button>
                    <div v-if="openNote === n.id" class="library-note-body">
                      <template v-if="noteRead && noteRead.note.id === n.id">
                        <!-- Drawn by the host from the Markdown's own schema: nothing of the note's HTML. -->
                        <!-- eslint-disable-next-line vue/no-v-html -->
                        <div class="library-note-text" data-testid="library-note-text" v-html="noteRead.shown" />
                        <!-- Linked to a document of the workspace: how the two stand, and that document opened. -->
                        <div v-if="linkOf(n.id)" class="library-link-state" data-testid="library-linked">
                          <p>{{ S.linkedTo(linkOf(n.id)!.path) }} <span :class="`library-state-${linkOf(n.id)!.state}`" data-testid="library-link-state">{{ S.linkState[linkOf(n.id)!.state] }}</span></p>
                          <p v-for="w in linkOf(n.id)!.why ?? []" :key="w" class="muted">{{ w }}</p>
                          <div class="library-actions">
                            <button type="button" class="primary" data-testid="library-linked-open" @click="ctx.openFile(linkOf(n.id)!.path)">{{ S.openLinked }}</button>
                            <button type="button" :disabled="syncing" data-testid="library-sync" @click="syncNow">{{ syncing ? S.syncing : S.syncNow }}</button>
                            <button type="button" class="library-link" data-testid="library-unlink" @click="unlink(linkOf(n.id)!.path)">{{ S.unlink }}</button>
                          </div>
                        </div>
                        <template v-else>
                          <p v-if="noteRead.lost.length" class="muted">{{ S.copyLeaves(noteRead.lost) }}</p>
                          <p v-if="noteRead.why?.length" class="muted" data-testid="library-cannot-link">{{ S.cannotLink(noteRead.why) }}</p>
                          <div class="library-actions">
                            <button type="button" class="primary" :disabled="linking || !!noteRead.why?.length" :title="S.linkTitle" data-testid="library-note-link" @click="linkNote(n.id)">{{ S.linkNote }}</button>
                            <button type="button" :disabled="copying" :title="S.copyTitle" data-testid="library-note-copy" @click="copyNote(n.id)">{{ S.copyNote }}</button>
                          </div>
                          <button v-if="openDocument && !linkedDoc(openDocument) && !noteRead.why?.length" type="button" class="library-link" :disabled="linking" :title="S.linkOpenTitle" data-testid="library-link-open" @click="linkOpen(n.id, n.title)">{{ S.linkOpen }}</button>
                        </template>
                        <!-- The note itself edited, in Zotero: in a window over the page. -->
                        <button type="button" class="library-link" :title="S.editTitle" data-testid="library-note-edit" @click="editInPlace(n.id)">{{ S.editInPlace }}</button>
                      </template>
                      <p v-else class="muted">{{ S.loading }}</p>
                    </div>
                  </li>
                </ul>
                <p v-for="c in details.cited" :key="`${c.file} ${c.key}`" class="library-cited-in" data-testid="library-cited-in">
                  {{ S.citedIn(c.key, c.file) }}<template v-if="c.changed">: {{ S.differs }}
                    <button type="button" class="library-link" :disabled="updating" data-testid="library-update-one" @click="update([{ file: c.file, key: c.key }])">{{ S.update }}</button></template>
                </p>
                <details v-if="details.csl.abstract" class="library-abstract">
                  <summary>{{ S.abstract }}</summary>
                  <p>{{ details.csl.abstract }}</p>
                </details>
                <div class="library-actions">
                  <button type="button" class="primary" :disabled="citing" :title="S.citeTitle" data-testid="library-cite" @click="cite(it.id)">{{ S.cite }}</button>
                  <a v-if="details.openIn" class="library-link" :href="details.openIn" data-testid="library-open-in">{{ S.openIn(details.source.label) }}</a>
                </div>
                <!-- A new note on it, made from the document open (it only adds to Zotero). -->
                <button v-if="openDocument" type="button" class="library-link" :disabled="adding" :title="S.newNoteTitle(details.source.label)" data-testid="library-new-note" @click="newNote(it.id)">{{ adding ? S.adding : S.newNote }}</button>
              </template>
              <p v-else class="muted">{{ S.loading }}</p>
            </div>
          </li>
          <li v-if="!items.length && !loading && copy?.updated" class="library-note">{{ text || collection ? S.nothingFound : S.nothing }}</li>
          <li v-if="items.length < total">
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
.library { flex: 1; min-height: 0; display: flex; flex-direction: column; font-size: 13px; }
.library-note { margin: 0; padding: 8px 12px; color: var(--muted); font-size: 12px; }
.library-note.warn { color: var(--warn, #b45309); }
.library-head { display: grid; gap: 6px; padding: 8px 10px 4px; }
.library-choose, .library-search { width: 100%; min-width: 0; font-size: 12px; }
.library-collections { padding: 0 6px; }
.library-tree-toggle { display: flex; align-items: center; gap: 4px; width: 100%; text-align: left; border: 0; background: none; padding: 3px 4px; border-radius: 5px; font-size: 12px; font-weight: 600; }
.library-caret { display: inline-block; width: 12px; color: var(--muted); transition: transform 0.1s; }
.library-caret.open { transform: rotate(90deg); }
.library-tree { list-style: none; margin: 0 0 4px; padding: 0; max-height: 40vh; overflow: auto; }
.library-tree-line { display: flex; align-items: center; }
.library-tree-caret { flex: none; width: 16px; border: 0; background: none; padding: 0; }
.library-tree-row { flex: 1; display: flex; gap: 6px; justify-content: space-between; min-width: 0; text-align: left; border: 0; background: none; padding: 2px 6px; border-radius: 5px; font-size: 12px; }
.library-tree > li > .library-tree-row { padding-left: 22px; width: 100%; }
.library-tree-row.active { background: var(--selected); }
.library-tree-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.library-count { color: var(--muted); font-variant-numeric: tabular-nums; }
.library-bar { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; padding: 4px 12px; border-bottom: 1px solid var(--border); font-size: 12px; color: var(--muted); }
.library-sort { display: flex; align-items: baseline; gap: 4px; white-space: nowrap; }
.library-sort select { font-size: 12px; }
.library-items { list-style: none; margin: 0; padding: 4px 6px 12px; overflow: auto; flex: 1; }
.library-row { display: grid; grid-template-columns: 1fr auto; column-gap: 6px; width: 100%; text-align: left; border: 0; border-radius: 5px; padding: 3px 6px; background: none; }
.library-row:hover, .library-row:focus-visible, .library-item.open > .library-row { background: var(--selected); }
.library-who { font-weight: 600; font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.library-title { grid-column: 1; font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.library-cited { grid-column: 2; grid-row: 1 / span 2; align-self: center; font-size: 11px; color: var(--accent); }
.library-details { margin: 2px 0 6px; padding: 6px 8px; border-left: 2px solid var(--accent-soft); font-size: 12px; }
.library-details p { margin: 0 0 4px; overflow-wrap: anywhere; }
.library-detail-title { font-weight: 600; }
.library-details .muted { color: var(--muted); }
.library-abstract { margin: 4px 0; }
.library-abstract summary { cursor: pointer; color: var(--muted); }
.library-actions { display: flex; align-items: center; gap: 10px; margin-top: 6px; }
.library-link { border: 0; background: none; padding: 0; color: var(--accent); font-size: 12px; cursor: pointer; }
.library-more { width: 100%; font-size: 12px; padding: 4px 6px; margin-top: 4px; }
.library-notes { list-style: none; margin: 4px 0; padding: 0; }
.library-note-title { display: flex; align-items: center; gap: 2px; width: 100%; text-align: left; border: 0; background: none; padding: 2px 0; font-size: 12px; }
.library-note-body { margin: 2px 0 6px 14px; }
.library-note-text { font-size: 12px; line-height: 1.45; max-height: 50vh; overflow: auto; }
.library-note-text :is(h1, h2, h3, h4, h5, h6) { font-size: 13px; margin: 6px 0 2px; }
.library-note-text :is(p, ul, ol, blockquote, pre, table) { margin: 0 0 6px; }
.library-note-text :is(ul, ol) { padding-left: 18px; }
.library-note-text pre { white-space: pre-wrap; }
.library-note-text .bracketed-span { background: var(--accent-soft); border-radius: 2px; }
.library-link-state p { margin: 0 0 4px; }
.library-state-not-sent, .library-state-conflict, .library-state-gone, .library-state-problem { color: var(--warn, #b45309); }
.library-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 12px; border-top: 1px solid var(--border); font-size: 12px; }
</style>
