<script setup lang="ts">
// A folder's Scrivenings (0148): its documents, all through it, one after
// another as one text, each written in where it stands. Each is the core's own
// editor for that document (`mountEditor`), made once it comes near the screen
// (a book of a hundred documents opens a hundred rooms only as it is read
// through); the arrow keys go on from one into the next: ↓ at the end of one to
// the next one's title, ↑ from a title to the end of the one before.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import type { EmbeddedEditor, FolderViewContext, NavigationFile } from '@kuraa/feature-kit/client';
import { nextDocument, sections, type Section } from './sections.js';
import { S } from './strings.js';

const props = defineProps<{ ctx: FolderViewContext }>();
const ctx = props.ctx;
const folder = ctx.folder();
const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);

// What navigation says (the files, the folders' orders), asked again when it says they changed.
const files = shallowRef<NavigationFile[]>(ctx.files());
const changes = ref(0);
const stopChange = ctx.onChange(() => {
  files.value = ctx.files();
  changes.value++;
});

/** A document to write in: of a type with words (0123). */
const isDocument = (p: string) => !!ctx.typeOf(p)?.prose;
const list = computed<Section[]>(() => {
  void changes.value;
  return sections(files.value, folder, (f) => ctx.order(f), (f, names) => ctx.folderText?.(f, names) ?? null, isDocument);
});
const documents = computed(() => list.value.filter((s) => s.kind === 'document').length);
const title = computed(() => (folder ? nameOf(folder) : ctx.workspaceName() || S.top));
/** The folders above it, from the workspace down, each to show here instead. */
const above = computed(() => {
  const parts = folder ? folder.split('/') : [];
  return parts.length ? [{ path: '', name: ctx.workspaceName() || S.top }, ...parts.slice(0, -1).map((name, i) => ({ path: parts.slice(0, i + 1).join('/'), name }))] : [];
});
const views = computed(() => ctx.folderViews());

// The editors: each document's, made as it comes near the screen, kept until it goes from the folder or this view closes.
const root = ref<HTMLElement | null>(null);
const editors = new Map<string, EmbeddedEditor>();
const targets = new Map<string, HTMLElement>();
const made = ref(new Set<string>());
const cannot = !ctx.mountEditor;

function make(path: string): EmbeddedEditor | null {
  const have = editors.get(path);
  if (have) return have;
  const el = targets.get(path);
  if (!el || !ctx.mountEditor) return null;
  try {
    const e = ctx.mountEditor(el, path, { onGone: () => changes.value++ });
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
  const holder = (e.target as HTMLElement).closest<HTMLElement>('[data-scriv]');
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
  const inTitle = !!(e.target as HTMLElement).closest('.doc-title');
  const top = !inTitle && view.hasFocus() && !view.dom.querySelector('.doc-title') && view.state.selection.empty && view.endOfTextblock('up') && view.state.selection.$head.before(1) <= (view.state.doc.firstChild?.type.name === 'front_matter' ? view.state.doc.firstChild.nodeSize : 0);
  const before = inTitle || top ? nextDocument(list.value, path, -1) : null;
  if (!before) return;
  e.preventDefault();
  void goTo(before, 'end');
}
</script>

<template>
  <div ref="root" class="scriv" data-testid="scrivenings" @keydown.capture="onKey">
    <header class="scriv-head">
      <nav class="scriv-crumbs" :aria-label="S.crumbs">
        <template v-for="c in above" :key="c.path">
          <button type="button" class="scriv-crumb" :data-testid="`scriv-crumb:${c.path}`" @click="ctx.showFolder(c.path, ctx.viewKey())">{{ c.name }}</button>
          <span class="scriv-crumb-sep" aria-hidden="true">›</span>
        </template>
        <h2 data-testid="scriv-title">{{ title }}</h2>
      </nav>
      <span class="scriv-summary" data-testid="scriv-summary">{{ S.summary(documents) }}</span>
      <span class="scriv-views">
        <button
          v-for="v in views"
          :key="v.key"
          type="button"
          :aria-pressed="v.key === ctx.viewKey()"
          :data-testid="`scriv-view:${v.key}`"
          @click="ctx.showFolder(folder, v.key)"
        >{{ v.label }}</button>
      </span>
    </header>
    <p v-if="cannot" class="scriv-empty">{{ S.cannot }}</p>
    <p v-else-if="!documents" class="scriv-empty" data-testid="scriv-empty">{{ S.empty }}</p>
    <ol v-else class="scriv-list">
      <li v-for="s in list" :key="`${s.kind}:${s.path}`" :class="['scriv-section', `scriv-${s.kind}`]" :data-testid="`scrivening:${s.path}`">
        <h3 v-if="s.kind === 'folder'" class="scriv-folder" :style="{ '--depth': s.depth }">{{ s.name }}</h3>
        <template v-else>
          <button type="button" class="scriv-open" :title="S.open(s.title)" :aria-label="S.open(s.title)" :data-testid="`scriv-open:${s.path}`" @click="ctx.open(s.path)">↗</button>
          <!-- Until its editor is made: its title, holding its place. The editor is drawn into the element below, which this view leaves alone. -->
          <div v-if="!made.has(s.path)" class="scriv-waiting" aria-hidden="true"><span class="scriv-waiting-title">{{ s.title }}</span><span class="scriv-waiting-note">{{ S.opening }}</span></div>
          <div :ref="(el) => target(s.path, el as Element | null)" class="scriv-mount" data-scriv :data-path="s.path" />
        </template>
      </li>
    </ol>
  </div>
</template>

<style>
.scriv { padding: 14px 0 30vh; }
.scriv-head { display: flex; align-items: baseline; gap: 12px; flex-wrap: wrap; margin: 0 20px 18px; }
.scriv-head h2 { margin: 0; font-size: 18px; }
.scriv-crumbs { display: flex; align-items: baseline; gap: 6px; flex-wrap: wrap; min-width: 0; }
.scriv-crumb { border: 0; background: none; padding: 0; color: var(--muted); cursor: pointer; font: inherit; }
.scriv-crumb:hover { color: var(--text); text-decoration: underline; }
.scriv-crumb-sep { color: var(--muted); }
.scriv-summary { color: var(--muted); font-size: 12px; }
.scriv-views { margin-left: auto; display: inline-flex; gap: 0; }
.scriv-views button { border-radius: 0; font-size: 12px; padding: 3px 10px; }
.scriv-views button:first-child { border-radius: 6px 0 0 6px; }
.scriv-views button:last-child { border-radius: 0 6px 6px 0; }
.scriv-views button[aria-pressed='true'] { background: var(--selected); font-weight: 600; }
.scriv-empty { color: var(--muted); margin: 0 20px; }
.scriv-list { list-style: none; margin: 0; padding: 0; }
.scriv-section { position: relative; }
/* Between one document and the next: a quiet rule, the width of the page. */
.scriv-document + .scriv-document { margin-top: 18px; padding-top: 22px; }
.scriv-document + .scriv-document::before { content: ''; position: absolute; top: 0; left: 50%; transform: translateX(-50%); width: min(44rem, calc(100% - 64px)); border-top: 1px dashed var(--border); }
.scriv-folder { box-sizing: content-box; max-width: 46rem; margin: 28px auto 6px; padding: 0 32px; font-size: 12px; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--muted); }
.scriv-open { position: absolute; right: max(8px, calc((100% - 46rem) / 2 - 28px)); top: 6px; z-index: 2; border: 0; background: none; color: var(--muted); cursor: pointer; font-size: 13px; padding: 2px 6px; border-radius: 4px; opacity: 0; }
.scriv-section:hover .scriv-open, .scriv-open:focus-visible { opacity: 1; }
.scriv-open:hover { background: var(--accent-soft); color: var(--text); }
.scriv-waiting { box-sizing: content-box; max-width: 46rem; margin: 0 auto; padding: 0 32px; min-height: 9rem; display: flex; flex-direction: column; gap: 6px; }
.scriv-waiting-title { font-size: 2em; font-weight: 700; }
.scriv-waiting-note { color: var(--muted); font-size: 13px; }
</style>
