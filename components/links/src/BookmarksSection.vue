<script setup lang="ts">
// Bookmarks in the inspector (0210): a document's (its header's `bookmarks`) or
// the workspace's (`.kuraa-bookmarks.yml`), each a document (its title as it is
// now, looked up by its id, 0182) or a web page, opened by a click (⌘: in a tab
// of its own; ⌥: beside); × takes one away. A bookmark is added by a document's
// title (the list as `[[` shows it, a heading in it after a `#`: 1118) or a web address, typed in the field; or by a
// document dragged onto them (or several at once, 1118), from the file tree or a set's rows.
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { openIn, type Dragged, type NavigationFile, type PageContext } from '@kuraa-writer/page-kit';
import type { InspectorHere } from '@kuraa-writer/inspector/contract';
import { documentHref } from '@kuraa-writer/feature-kit/workspace';
import { BOOKMARKS_FIELD, bookmarkKind, readBookmarks, typedBookmark } from './bookmarks.js';
import { optionsFor, titleOf, type Option } from './picker.js';
import { S } from './strings.js';
import { BOOKMARKS, SET_BOOKMARKS } from './routes.js';

/** A bookmark as it is shown: what it says, and where it goes (a document's path, or a web address); missing where not found. */
export interface ShownBookmark {
  text: string;
  path: string | null;
  href: string | null;
  missing: boolean;
  /** The heading it goes to in the document (1118), where it goes to one and it is found. */
  heading?: { text: string; line: number };
}

const props = defineProps<{
  ctx: PageContext;
  /** Where it is, for a document's bookmarks; null for the workspace's. */
  here: InspectorHere | null;
  resolve: (b: string) => ShownBookmark;
  /** A document's headings as it is now, to bookmark one. */
  headings: (path: string) => Promise<{ anchor: string; text: string; level: number }[]>;
  onRedraw: (fn: () => void) => () => void;
  /** The id to bookmark a document by (given it now, where it has none); null: by its path. */
  idOf: (file: NavigationFile) => Promise<string | null>;
}>();
const ctx = props.ctx;
const here = props.here;
const path = here?.path() ?? null;

/** The bookmarks as last read: the header's, or the workspace's from its host half. */
const list = ref<string[]>([]);
const drawn = ref(0);
function read() {
  if (!here) return;
  if (here.path() !== path) return;
  const header = here.header();
  if (!header) return;
  const now = readBookmarks(header.get(BOOKMARKS_FIELD));
  if (JSON.stringify(now) !== JSON.stringify(list.value)) list.value = now;
}
async function load() {
  try {
    list.value = (await ctx.route(BOOKMARKS)).bookmarks;
  } catch {
    // Said nothing: what was shown stays.
  }
}
const stops = [props.onRedraw(() => drawn.value++)];
if (here) {
  stops.push(here.onDocument(read));
  const first = setTimeout(read, 50);
  stops.push(() => clearTimeout(first));
  read();
} else {
  void load();
  stops.push(ctx.onMessage((m) => {
    if (m && typeof m === 'object' && !Array.isArray(m) && 'bookmarks' in m) void load();
  }));
}
onBeforeUnmount(() => stops.forEach((s) => s()));

async function save(next: string[]) {
  if (here) {
    const header = here.path() === path ? here.header() : null;
    if (!header) return;
    header.set({ [BOOKMARKS_FIELD]: next.length ? next : null });
    read();
    return;
  }
  const was = list.value;
  list.value = next;
  try {
    list.value = (await ctx.route(SET_BOOKMARKS, { body: { bookmarks: next } })).bookmarks;
  } catch (e) {
    list.value = was;
    ctx.notify(ctx.explain(e).text, 'warn');
  }
}
function add(...found: string[]) {
  const more = found.filter((b) => !list.value.includes(b));
  if (more.length) void save([...list.value, ...more]);
}
const remove = (b: string) => void save(list.value.filter((x) => x !== b));

const shown = computed(() => {
  void drawn.value;
  return list.value.map((b) => ({ b, ...props.resolve(b) }));
});
function open(s: ShownBookmark, e: MouseEvent) {
  if (s.href) window.open(s.href, '_blank', 'noopener');
  else if (s.path) {
    const where = openIn(e);
    if (!s.heading || where !== 'here') ctx.files.open(s.path, undefined, { in: where });
    // To the heading, as a link to one goes (followed in client.ts).
    if (s.heading) ctx.files.openMatch(s.path, { line: s.heading.line, at: 0, query: s.heading.text, caseSensitive: true });
  }
  else ctx.notify(S.bookmarkMissing, 'warn');
}

// Adding: a document by its title, or a web address.
const typed = ref('');
const files = shallowRef<NavigationFile[]>([]);
const choice = ref(0);
const options = shallowRef<Option[]>([]);
watch([typed, files], () => {
  const text = typed.value;
  const found = text.trim() && !typedBookmark(text) ? optionsFor(files.value, text, path ?? '', props) : [];
  if (Array.isArray(found)) options.value = found;
  // A document's headings, a moment later: shown unless more has been typed since.
  else void found.then((o) => text === typed.value && (options.value = o));
});
function focusField() {
  files.value = ctx.files.list();
  choice.value = 0;
}
async function choose(f: NavigationFile, anchor = '') {
  typed.value = '';
  await chooseAll([f], anchor);
}
async function chooseAll(chosen: readonly NavigationFile[], anchor = '') {
  const found: string[] = [];
  for (const f of chosen) {
    const id = await props.idOf(f);
    found.push(id ? documentHref(id) + (anchor && `#${anchor}`) : f.path);
  }
  add(...found);
}
// A document dragged onto them, or several (1118: folders among them passed over): bookmarked as one chosen is.
const root = useTemplateRef<HTMLElement>('root');
const over = ref(false);
const dragged = (d: Dragged) => (d.together ?? [d.file]).flatMap((file) => (file && file !== path ? ctx.files.list().find((f) => f.path === file && !!f.type) ?? [] : []));
onMounted(() => stops.push(ctx.drag.target(root.value!, {
  accepts: (d) => dragged(d).length > 0,
  over: (where) => (over.value = !!where),
  drop: (d) => {
    over.value = false;
    void chooseAll(dragged(d));
  },
})));
const chooseOption = (o: Option) => void choose(o.file, o.heading?.anchor);
function enter() {
  const web = typedBookmark(typed.value);
  if (web) {
    typed.value = '';
    add(web);
  } else if (options.value[choice.value]) chooseOption(options.value[choice.value]!);
}
function key(e: KeyboardEvent) {
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    choice.value = Math.min(choice.value + 1, options.value.length - 1);
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    choice.value = Math.max(choice.value - 1, 0);
  } else if (e.key === 'Escape') typed.value = '';
}
const kindOf = (b: string) => bookmarkKind(b);
</script>

<template>
  <div ref="root" :class="['links-bookmarks', { 'links-bookmarks-over': over }]" :data-testid="here ? 'bookmarks' : 'project-bookmarks'">
    <ul v-if="shown.length" class="links-bookmarks-list">
      <li v-for="s in shown" :key="s.b" :class="{ 'links-bookmarks-missing': s.missing }" data-testid="bookmark">
        <span :class="['links-bookmarks-kind', kindOf(s.b) === 'web' ? 'links-bookmarks-web' : 'links-bookmarks-doc']" aria-hidden="true" />
        <button type="button" class="links-bookmarks-open" :title="s.href ?? s.path ?? s.b" @click="open(s, $event)">{{ s.text }}</button>
        <button type="button" class="links-bookmarks-remove" :aria-label="S.removeBookmark(s.text)" :title="S.removeBookmark(s.text)" @click="remove(s.b)">×</button>
      </li>
    </ul>
    <p v-else class="links-quiet">{{ here ? S.noBookmarks : S.noProjectBookmarks }}</p>
    <div class="links-bookmarks-add">
      <input
        v-model="typed"
        type="text"
        :placeholder="S.addBookmark"
        :aria-label="S.addBookmark"
        :data-testid="here ? 'bookmarks-add' : 'project-bookmarks-add'"
        @focus="focusField"
        @input="choice = 0"
        @keydown.enter.prevent="enter"
        @keydown="key"
      />
      <ul v-if="options.length" class="links-bookmarks-options" role="listbox">
        <li v-for="(o, i) in options" :key="o.file.path + (o.heading?.anchor ?? '')" role="option" :aria-selected="i === choice" :class="{ 'links-bookmarks-option-active': i === choice }" :data-testid="`bookmarks-option:${o.file.path}${o.heading ? `#${o.heading.anchor}` : ''}`" @mousedown.prevent="chooseOption(o)">
          <span>{{ o.heading ? o.heading.text : titleOf(o.file) }}</span><span class="links-bookmarks-option-path">{{ o.heading ? titleOf(o.file) : o.file.path }}</span>
        </li>
      </ul>
    </div>
  </div>
</template>
