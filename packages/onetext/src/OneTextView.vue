<script setup lang="ts">
// A folder as one text (0148): its documents, all through it, one after
// another as one text, each written in where it stands. Each is the core's own
// editor for that document (`mountEditor`), made once it comes near the screen
// (a book of a hundred documents opens a hundred rooms only as it is read
// through); the arrow keys go on from one into the next: ↓ at the end of one to
// the next one's title, ↑ from a title to the end of the one before. Or the
// files and folders chosen together in the file tree (0150), in its order. At the
// seam between one document and the next, what components offer to do there
// (`onetext.seams`, 0192: Join), shown as it is pointed at.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { openIn, type FolderTabFrame, type NavigationFile, type PageContext } from '@kuraa-writer/feature-kit/client';
import { EDITOR_EMBED, type EditorEmbed, type EmbeddedEditor } from '@kuraa-writer/editor/contract';
import { SEAMS, type SeamAction } from './contract.js';
import { chosenSections, nextDocument, sections, type Section } from './sections.js';
import { S } from './strings.js';

// Its feature's context, and the folder's tab (what it shows, navigation's own).
const props = defineProps<{ ctx: PageContext; tab: FolderTabFrame }>();
const { ctx, tab } = props;
const nav = tab.navigation;
const folder = tab.folder();
/** The files and folders chosen together in the file tree, where it shows those (0150); null for a folder. */
const chosen = tab.selection();
const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);

// What navigation says (the files, the folders' orders), asked again when it says they changed.
const files = shallowRef<NavigationFile[]>(nav.files());
const changes = ref(0);
const stopChange = nav.onChange(() => {
  files.value = nav.files();
  changes.value++;
});

/** A document to write in: of a type with words (0123). */
const isDocument = (p: string) => !!ctx.files.typeOf(p)?.prose;
const list = computed<Section[]>(() => {
  void changes.value;
  const orders = (f: string) => nav.order(f);
  const texts = (f: string, names: readonly string[]) => ctx.files.folderText(f, names);
  return chosen ? chosenSections(files.value, chosen, orders, texts, isDocument) : sections(files.value, folder, orders, texts, isDocument);
});
const documents = computed(() => list.value.filter((s) => s.kind === 'document').length);
/** What may be done at the seam above a document, where a document is right before it (0192). */
function seamActions(i: number): SeamAction[] {
  const s = list.value[i];
  const before = list.value[i - 1];
  if (s?.kind !== 'document' || before?.kind !== 'document') return [];
  return ctx.contributions(SEAMS).flatMap((c) => {
    try {
      return c.value.actions(before.path, s.path);
    } catch {
      return [];
    }
  });
}
const title = computed(() => (chosen ? S.chosen(chosen.length) : folder ? nameOf(folder) : nav.workspaceName() || S.top));
/** The folders above it, from the workspace down, each to show here instead. */
const above = computed(() => {
  const parts = folder && !chosen ? folder.split('/') : [];
  return parts.length ? [{ path: '', name: nav.workspaceName() || S.top }, ...parts.slice(0, -1).map((name, i) => ({ path: parts.slice(0, i + 1).join('/'), name }))] : [];
});
const views = computed(() => tab.folderViews());

// The editors: each document's, made as it comes near the screen, kept until it goes from the folder or this view closes.
const root = ref<HTMLElement | null>(null);
const editors = new Map<string, EmbeddedEditor>();
const targets = new Map<string, HTMLElement>();
const made = ref(new Set<string>());
// The core's editor inside the view (`editor.embed`, 0417 §3).
const embed = ctx.service<EditorEmbed>(EDITOR_EMBED);
const cannot = !embed;

function make(path: string): EmbeddedEditor | null {
  const have = editors.get(path);
  if (have) return have;
  const el = targets.get(path);
  if (!el || !embed) return null;
  try {
    const e = embed.document(el, path, { onGone: () => changes.value++ });
    editors.set(path, e);
    made.value = new Set([...made.value, path]);
    return e;
  } catch (e) {
    ctx.notify(ctx.explain(e).text, 'warn');
    return null;
  }
}

let observer: IntersectionObserver | null = null;
function target(path: string, el: Element | null) {
  const was = targets.get(path);
  if (el === was) return;
  if (was) observer?.unobserve(was);
  if (el) {
    targets.set(path, el as HTMLElement);
    observer?.observe(el);
  } else targets.delete(path);
}
onMounted(() => {
  // Near the screen: within a screen or so of what the view shows.
  observer = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const path = (e.target as HTMLElement).dataset.path;
      if (path) make(path);
    }
  }, { root: root.value?.closest('.folder-view') ?? null, rootMargin: '800px 0px' });
  for (const el of targets.values()) observer.observe(el);
});

// A document gone from the folder (moved, deleted): its editor taken down.
watch(list, (now) => {
  const here = new Set(now.map((s) => s.path));
  for (const [path, e] of [...editors]) {
    if (here.has(path)) continue;
    e.destroy();
    editors.delete(path);
    made.value = new Set([...made.value].filter((p) => p !== path));
  }
});
onBeforeUnmount(() => {
  stopChange();
  observer?.disconnect();
  for (const e of editors.values()) e.destroy();
  editors.clear();
});

/** Go on into another document: made if it is not yet, the cursor at its start (its title) or its end. */
async function goTo(path: string, at: 'start' | 'end') {
  targets.get(path)?.scrollIntoView({ block: 'nearest' });
  await nextTick();
  make(path)?.focus(at);
}

// ↓ at the end of a document's text: into the next one's title. ↑ from a title (or the top of a text without one): to the end of the one before.
function onKey(e: KeyboardEvent) {
  if (e.defaultPrevented || e.altKey || e.metaKey || e.ctrlKey || e.shiftKey || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
  const holder = (e.target as HTMLElement).closest<HTMLElement>('[data-onetext]');
  const path = holder?.dataset.path;
  const editor = path ? editors.get(path) : undefined;
  const view = editor?.view();
  if (!path || !view) return;
  if (e.key === 'ArrowDown') {
    const sel = view.state.selection;
    const doc = view.state.doc;
    const last = sel.empty && view.hasFocus() && sel.$head.depth >= 1 && sel.$head.after(1) === doc.content.size && view.endOfTextblock('down');
    const next = last ? nextDocument(list.value, path, 1) : null;
    if (!next) return;
    e.preventDefault();
    void goTo(next, 'start');
    return;
  }
  const inTitle = !!(e.target as HTMLElement).closest('.editor-title');
  // Its header block (0428 §2: its type's `header.block`), before which there is nothing to go up to.
  const first = view.state.doc.firstChild;
  const headerEnd = first && ctx.files.typeOf(path)?.header?.block?.is(first) ? first.nodeSize : 0;
  const top = !inTitle && view.hasFocus() && !view.dom.querySelector('.editor-title') && view.state.selection.empty && view.endOfTextblock('up') && view.state.selection.$head.before(1) <= headerEnd;
  const before = inTitle || top ? nextDocument(list.value, path, -1) : null;
  if (!before) return;
  e.preventDefault();
  void goTo(before, 'end');
}
</script>

<template>
  <div ref="root" class="onetext" data-testid="one-text" @keydown.capture="onKey">
    <header class="onetext-head">
      <nav class="onetext-crumbs" :aria-label="S.crumbs">
        <template v-for="c in above" :key="c.path">
          <button type="button" class="onetext-crumb" :data-testid="`one-text-crumb:${c.path}`" @click="nav.showFolder(c.path, tab.viewKey())">{{ c.name }}</button>
          <span class="onetext-crumb-sep" aria-hidden="true">›</span>
        </template>
        <h2 data-testid="one-text-title">{{ title }}</h2>
      </nav>
      <span class="onetext-summary" data-testid="one-text-summary">{{ S.summary(documents) }}</span>
      <span v-if="views.length > 1" class="onetext-views">
        <button
          v-for="v in views"
          :key="v.key"
          type="button"
          :aria-pressed="v.key === tab.viewKey()"
          :data-testid="`one-text-view:${v.key}`"
          @click="chosen ? nav.showFiles(chosen, v.key) : nav.showFolder(folder, v.key)"
        >{{ v.label }}</button>
      </span>
    </header>
    <p v-if="cannot" class="onetext-empty">{{ S.cannot }}</p>
    <p v-else-if="!documents" class="onetext-empty" data-testid="one-text-empty">{{ S.empty }}</p>
    <ol v-else class="onetext-list">
      <li v-for="(s, i) in list" :key="`${s.kind}:${s.path}`" :class="['onetext-section', `onetext-${s.kind}`]" :data-testid="`one-text:${s.path}`">
        <h3 v-if="s.kind === 'folder'" class="onetext-folder" :style="{ '--depth': s.depth }">{{ s.name }}</h3>
        <template v-else>
          <!-- The seam above it, from the document before (0192): what may be done there, as it is pointed at. -->
          <div v-if="seamActions(i).length" class="onetext-seam" :data-testid="`one-text-seam:${s.path}`">
            <button v-for="a in seamActions(i)" :key="a.label" type="button" :title="a.title" :data-testid="a.testid" @click="a.run()">{{ a.label }}</button>
          </div>
          <button type="button" class="onetext-open" :title="S.open(s.title)" :aria-label="S.open(s.title)" :data-testid="`one-text-open:${s.path}`" @click="nav.open(s.path, { in: openIn($event) })">↗</button>
          <!-- Until its editor is made: its title, holding its place. The editor is drawn into the element below, which this view leaves alone. -->
          <div v-if="!made.has(s.path)" class="onetext-waiting" aria-hidden="true"><span class="onetext-waiting-title">{{ s.title }}</span><span class="onetext-waiting-note">{{ S.opening }}</span></div>
          <div :ref="(el) => target(s.path, el as Element | null)" class="onetext-mount" data-onetext :data-path="s.path" />
        </template>
      </li>
    </ol>
  </div>
</template>

<style>
.onetext { padding: var(--sp-14) 0 30vh; }
.onetext-head { display: flex; align-items: baseline; gap: var(--sp-12); flex-wrap: wrap; margin: 0 20px 18px; }
.onetext-head h2 { margin: 0; font-size: var(--fs-18); }
.onetext-crumbs { display: flex; align-items: baseline; gap: var(--sp-6); flex-wrap: wrap; min-width: 0; }
.onetext-crumb { border: 0; background: none; padding: 0; color: var(--muted); cursor: pointer; font: inherit; }
.onetext-crumb:hover { color: var(--text); text-decoration: underline; }
.onetext-crumb-sep { color: var(--muted); }
.onetext-summary { color: var(--muted); font-size: var(--fs-12); }
.onetext-views { margin-left: auto; display: inline-flex; gap: 0; }
.onetext-views button { border-radius: 0; font-size: var(--fs-12); padding: var(--sp-3) var(--sp-10); }
.onetext-views button:first-child { border-radius: var(--r-6) 0 0 var(--r-6); }
.onetext-views button:last-child { border-radius: 0 var(--r-6) var(--r-6) 0; }
.onetext-views button[aria-pressed='true'] { background: var(--selected); font-weight: 600; }
.onetext-empty { color: var(--muted); margin: 0 20px; }
.onetext-list { list-style: none; margin: 0; padding: 0; }
.onetext-section { position: relative; }
/* Between one document and the next: a quiet rule, the width of the page. */
.onetext-document + .onetext-document { margin-top: 18px; padding-top: var(--sp-22); }
.onetext-document + .onetext-document::before { content: ''; position: absolute; top: 0; left: 50%; transform: translateX(-50%); width: min(44rem, calc(100% - 64px)); border-top: 1px dashed var(--border); }
.onetext-folder { box-sizing: content-box; max-width: var(--doc-width, var(--doc-column)); margin: 28px auto 6px; padding: 0 var(--sp-32); font-size: var(--fs-12); font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--muted); }
/* The seam's actions (0192): on the rule between two documents, at its middle, as it is pointed at. */
.onetext-seam { position: absolute; top: -12px; left: 50%; transform: translateX(-50%); z-index: 2; display: flex; gap: var(--sp-4); opacity: 0; transition: opacity 0.15s; }
.onetext-section:hover > .onetext-seam, .onetext-seam:focus-within { opacity: 1; }
.onetext-seam button { padding: var(--sp-1) var(--sp-10); font-size: var(--fs-12); border-radius: var(--r-10); background: var(--surface); color: var(--muted); }
.onetext-seam button:hover, .onetext-seam button:focus-visible { color: var(--text); }
@media (prefers-reduced-motion: reduce) { .onetext-seam { transition: none; } }
.onetext-open { position: absolute; right: max(8px, calc((100% - var(--doc-width, var(--doc-column)) - 2 * var(--sp-32)) / 2 - 28px)); top: 6px; z-index: 2; border: 0; background: none; color: var(--muted); cursor: pointer; font-size: var(--fs-13); padding: var(--sp-2) var(--sp-6); border-radius: var(--r-4); opacity: 0; }
.onetext-section:hover .onetext-open, .onetext-open:focus-visible { opacity: 1; }
.onetext-open:hover { background: var(--accent-soft); color: var(--text); }
/* A touch screen points at nothing (0345): a document's ↗ always there; the seams' actions about the document being
   edited (a row of them between every two, always, would crowd the text). */
@media (hover: none) {
  .onetext-open, .onetext-section:focus-within > .onetext-seam { opacity: 1; }
}
.onetext-waiting { box-sizing: content-box; max-width: var(--doc-width, var(--doc-column)); margin: 0 auto; padding: 0 var(--sp-32); min-height: 9rem; display: flex; flex-direction: column; gap: var(--sp-6); }
.onetext-waiting-title { font-size: 2em; font-weight: 700; }
.onetext-waiting-note { color: var(--muted); font-size: var(--fs-13); }
/* A narrow pane (0343): the page's margins as a document's are there (style.css), the head's in line with them. */
@container (max-width: 480px) {
  .onetext-head, .onetext-empty { margin-left: var(--sp-18); margin-right: var(--sp-18); }
  .onetext-folder, .onetext-waiting { padding: 0 var(--sp-18); }
}
</style>
