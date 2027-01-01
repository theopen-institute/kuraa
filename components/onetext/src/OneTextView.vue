<script setup lang="ts">
// A folder as one text (0148): its documents, all through it, one after
// another as one text, each written in where it stands. Each is the editor's,
// embedded for that document (`editor.embed`), made once it comes near the screen
// (a book of a hundred documents opens a hundred rooms only as it is read
// through); the arrow keys go on from one into the next: ↓ at the end of one to
// the next one's title, ↑ from a title to the end of the one before. Or the
// files and folders chosen together in the file tree (0150), in its order. At the
// seam between one document and the next, what components offer to do there
// (`onetext.seams`, 0192: Join), shown as it is pointed at. Each editor is given the documents shown (`together`, 1115),
// so that find finds in them all, its bar at the top of the view, by its keys wherever the focus is (1116). The formatting
// bar is over them all too, the one's worked in (1156); and an editor only read is taken down again once it is far from
// the screen, its height kept. With the page
// alone (composition mode, 1131), its head is seen only as it is pointed at.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue';
import { openIn, type FolderTabFrame, type NavigationFile, type PageContext } from '@kuraa-writer/page-kit';
import { EDITOR_EMBED, type DocumentsTogether, type EmbeddedEditor } from '@kuraa-writer/editor/contract';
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

// What navigation says (the files, the folders' orders), asked again when it says they changed; one file edited alone
// (0834: its title typed), that one taken as told.
const files = shallowRef<NavigationFile[]>(nav.files());
const changes = ref(0);
const stopChange = nav.onChange((file) => {
  if (file) {
    files.value = files.value.map((f) => (f.path === file.path ? file : f));
    return;
  }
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

// The editors: each document's, made as it comes near the screen, and let go of far from it (below), or as it goes from
// the folder or this view closes.
const root = ref<HTMLElement | null>(null);
const editors = new Map<string, EmbeddedEditor>();
const targets = new Map<string, HTMLElement>();
const made = ref(new Set<string>());
/** Those made but not open yet, their places held (1115): empty, they let the documents after them come near, and all were made at once. */
const opening = ref(new Set<string>());
// The editor inside the view (`editor.embed`, 0417 §3; the text editor's, 0423 step 4): asked for as the components in
// use change, as this view, yours, may be drawn before the host has said that the workspace's text editor is on (1097).
// Until it is, the documents' titles alone.
const embed = computed(() => ctx.service(EDITOR_EMBED));
/** Where the formatting bar of the one worked in goes (1156). */
const bar = ref<HTMLElement | null>(null);
/** The height of each one let go of, kept until it is open again, so that nothing moves. */
const heights = ref(new Map<string, number>());
/** Those the cursor has been in: never let go of, as what was done in them could no longer be undone. */
const workedIn = new Set<string>();
/** What goes over an editor's top right (find's bar), for all of them: at the top of what the view shows. */
const over = ref<HTMLElement | null>(null);
/** The documents shown, as each one's editor is given them (1115). */
const together: DocumentsTogether = {
  paths: () => list.value.flatMap((s) => (s.kind === 'document' ? [s.path] : [])),
  open: async (path) => (await make(path)?.opened) ?? false,
  over: () => over.value,
};

function make(path: string): EmbeddedEditor | null {
  const have = editors.get(path);
  if (have) return have;
  const el = targets.get(path);
  if (!el || !embed.value) return null;
  try {
    const e = embed.value.document(el, path, { onGone: () => changes.value++, together });
    editors.set(path, e);
    made.value = new Set([...made.value, path]);
    opening.value = new Set([...opening.value, path]);
    void e.opened.then(() => {
      opening.value = without(opening.value, path);
      heights.value.delete(path);
    });
    // Until one is worked in, the first made has the bar: it is there from the start, as a document's own is.
    if (!last && editors.size === 1) e.bar?.(bar.value);
    return e;
  } catch (e) {
    ctx.notify(ctx.explain(e).text, 'warn');
    return null;
  }
}

const without = (paths: ReadonlySet<string>, path: string) => new Set([...paths].filter((p) => p !== path));
/** An editor taken down; whether its document is still shown, its place is left. */
function unmake(path: string) {
  editors.get(path)?.destroy();
  editors.delete(path);
  made.value = without(made.value, path);
}
/** Far from the screen (1156): one only read, open, and not being found in (find's bar is over them all), let go of. */
function letGo(path: string) {
  const e = editors.get(path);
  const el = targets.get(path);
  if (!e?.view() || !el || workedIn.has(path) || editors.size === 1 || over.value?.firstElementChild) return;
  heights.value.set(path, el.offsetHeight);
  unmake(path);
}

let observer: IntersectionObserver | null = null;
/** Tells of those come far from the screen: several screens of it, so that reading back and forth makes none again. */
let far: IntersectionObserver | null = null;
/** What scrolls the view: its nearest ancestor that scrolls (found by its look, not by the core's class names). */
function scrollerOf(el: HTMLElement | null): HTMLElement | null {
  for (let at = el?.parentElement ?? null; at; at = at.parentElement) {
    const { overflowY } = getComputedStyle(at);
    if (overflowY === 'auto' || overflowY === 'scroll') return at;
  }
  return null;
}
function target(path: string, el: Element | null) {
  const was = targets.get(path);
  if (el === was) return;
  if (was) {
    observer?.unobserve(was);
    far?.unobserve(was);
  }
  if (el) {
    targets.set(path, el as HTMLElement);
    observer?.observe(el);
    far?.observe(el);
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
  }, { root: scrollerOf(root.value), rootMargin: '800px 0px' });
  far = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const path = (e.target as HTMLElement).dataset.path;
      if (path && !e.isIntersecting) letGo(path);
    }
  }, { root: scrollerOf(root.value), rootMargin: '5000px 0px' });
  for (const el of targets.values()) {
    observer.observe(el);
    far.observe(el);
  }
});
// The editor come: those near the screen are said again, and made.
watch(embed, (now) => {
  if (!now || !observer) return;
  for (const [path, el] of targets) {
    if (editors.has(path)) continue;
    observer.unobserve(el);
    observer.observe(el);
  }
});

// A document gone from the folder (moved, deleted): its editor taken down.
watch(list, (now) => {
  const here = new Set(now.map((s) => s.path));
  for (const path of [...editors.keys()]) {
    if (here.has(path)) continue;
    unmake(path);
    heights.value.delete(path);
    workedIn.delete(path);
    if (last !== path) continue;
    last = null;
    tab.worksIn?.(null);
  }
});
// An editor's command (find's) with the focus in none of them (1116): done in the one worked in last, else the first,
// made and opened for it where it is not yet.
let last: string | null = null;
tab.editorCommands((feature, id) => {
  const path = last && targets.has(last) ? last : list.value.find((s) => s.kind === 'document')?.path;
  const editor = path ? make(path) : null;
  if (!editor) return false;
  if (editor.view()) return editor.run(feature, id);
  void editor.opened.then((open) => open && editor.run(feature, id));
  return true;
});
function onFocus(e: FocusEvent) {
  const path = (e.target as HTMLElement).closest<HTMLElement>('[data-onetext]')?.dataset.path;
  if (!path || path === last) return;
  for (const [p, e] of editors) e.bar?.(p === path ? bar.value : null);
  last = path;
  workedIn.add(path);
  // The window's ⋯ menu, word count and panels are about the one the cursor is in (1155).
  tab.worksIn?.(editors.get(path)?.document?.() ?? null);
}

/** Whether the page is alone (0120): the text and no more. */
const alone = ref(ctx.window.pageAlone());
const stopAlone = ctx.window.onPageAlone((on) => (alone.value = on));

onBeforeUnmount(() => {
  stopChange();
  stopAlone();
  observer?.disconnect();
  far?.disconnect();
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
  <div ref="root" :class="['onetext-view', { 'onetext-alone': alone }]" data-testid="one-text" @keydown.capture="onKey" @focusin="onFocus">
    <div ref="bar" class="onetext-bar" />
    <div ref="over" class="onetext-over" />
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
    <p v-if="!documents" class="onetext-empty" data-testid="one-text-empty">{{ S.empty }}</p>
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
          <div v-if="!made.has(s.path) && !heights.has(s.path)" class="onetext-waiting" aria-hidden="true"><span class="onetext-waiting-title">{{ s.title }}</span><span v-if="embed" class="onetext-waiting-note">{{ S.opening }}</span></div>
          <div :ref="(el) => target(s.path, el as Element | null)" :class="['onetext-mount', { 'onetext-opening': opening.has(s.path) }]" data-onetext :data-path="s.path" :style="heights.has(s.path) ? { minHeight: `${heights.get(s.path)}px` } : undefined" />
        </template>
      </li>
    </ol>
  </div>
</template>
