<script setup lang="ts">
// Bookmarks in the inspector (0210): a document's (its header's `bookmarks`) or
// the workspace's (`.kuraa-bookmarks.yml`), each a document (its title as it is
// now, looked up by its id, 0182) or a web page, opened by a click (⌘: in a tab
// of its own; ⌥: beside); × takes one away. A bookmark is added by a document's
// title (the list as `[[` shows it) or a web address, typed in the field.
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue';
import { openIn, type NavigationFile, type PageContext } from '@kuraa-writer/feature-kit/client';
import type { InspectorHere } from '@kuraa-writer/inspector/contract';
import { documentHref } from '@kuraa-writer/feature-kit/workspace';
import { BOOKMARKS_FIELD, bookmarkKind, readBookmarks, typedBookmark } from './bookmarks.js';
import { matching, titleOf } from './picker.js';
import { S } from './strings.js';
import { BOOKMARKS, SET_BOOKMARKS } from './routes.js';

/** A bookmark as it is shown: what it says, and where it goes (a document's path, or a web address); missing where not found. */
export interface ShownBookmark {
  text: string;
  path: string | null;
  href: string | null;
  missing: boolean;
}

const props = defineProps<{
  ctx: PageContext;
  /** Where it is, for a document's bookmarks; null for the workspace's. */
  here: InspectorHere | null;
  resolve: (b: string) => ShownBookmark;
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
const add = (b: string) => (list.value.includes(b) ? undefined : void save([...list.value, b]));
const remove = (b: string) => void save(list.value.filter((x) => x !== b));

const shown = computed(() => {
  void drawn.value;
  return list.value.map((b) => ({ b, ...props.resolve(b) }));
});
function open(s: ShownBookmark, e: MouseEvent) {
  if (s.href) window.open(s.href, '_blank', 'noopener');
  else if (s.path) ctx.files.open(s.path, undefined, { in: openIn(e) });
  else ctx.notify(S.bookmarkMissing, 'warn');
}

// Adding: a document by its title, or a web address.
const typed = ref('');
const files = shallowRef<NavigationFile[]>([]);
const choice = ref(0);
const options = computed(() => (typed.value.trim() && !typedBookmark(typed.value) ? matching(files.value, typed.value, path ?? '').slice(0, 8) : []));
function focusField() {
  files.value = ctx.files.list();
  choice.value = 0;
}
async function choose(f: NavigationFile) {
  typed.value = '';
  const id = await props.idOf(f);
  add(id ? documentHref(id) : f.path);
}
function enter() {
  const web = typedBookmark(typed.value);
  if (web) {
    typed.value = '';
    add(web);
  } else if (options.value[choice.value]) void choose(options.value[choice.value]!);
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
  <div class="bookmarks" :data-testid="here ? 'bookmarks' : 'project-bookmarks'">
    <ul v-if="shown.length" class="bookmarks-list">
      <li v-for="s in shown" :key="s.b" :class="{ missing: s.missing }" data-testid="bookmark">
        <span :class="['bookmarks-kind', kindOf(s.b) === 'web' ? 'web' : 'doc']" aria-hidden="true" />
        <button type="button" class="bookmarks-open" :title="s.href ?? s.path ?? s.b" @click="open(s, $event)">{{ s.text }}</button>
        <button type="button" class="bookmarks-remove" :aria-label="S.removeBookmark(s.text)" :title="S.removeBookmark(s.text)" @click="remove(s.b)">×</button>
      </li>
    </ul>
    <p v-else class="inspector-quiet">{{ here ? S.noBookmarks : S.noProjectBookmarks }}</p>
    <div class="bookmarks-add">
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
      <ul v-if="options.length" class="bookmarks-options" role="listbox">
        <li v-for="(f, i) in options" :key="f.path" role="option" :aria-selected="i === choice" :class="{ active: i === choice }" :data-testid="`bookmarks-option:${f.path}`" @mousedown.prevent="choose(f)">
          <span>{{ titleOf(f) }}</span><span class="bookmarks-option-path">{{ f.path }}</span>
        </li>
      </ul>
    </div>
  </div>
</template>

<style>
.bookmarks { display: grid; gap: var(--sp-6); }
.bookmarks-list { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--sp-1); }
.bookmarks-list li { display: flex; align-items: center; gap: var(--sp-6); border-radius: var(--r-5); padding: var(--sp-1) var(--sp-2) var(--sp-1) var(--sp-4); }
.bookmarks-list li:hover { background: var(--selected); }
.bookmarks-list li.missing .bookmarks-open { color: var(--muted); text-decoration: line-through; }
.bookmarks-kind { width: 6px; height: 6px; border-radius: 50%; flex: none; background: var(--accent); }
.bookmarks-kind.web { background: none; border: 1px solid var(--muted); }
.bookmarks-open { flex: 1; min-width: 0; border: 0; background: none; padding: var(--sp-2) 0; font: inherit; text-align: left; color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; cursor: pointer; }
.bookmarks-remove { flex: none; border: 0; background: none; color: var(--muted); padding: 0 var(--sp-4); visibility: hidden; }
.bookmarks-list li:hover .bookmarks-remove, .bookmarks-remove:focus-visible { visibility: visible; }
/* A touch screen points at nothing (0345): always there. */
@media (hover: none) { .bookmarks-remove { visibility: visible; } }
.bookmarks-add { position: relative; }
.bookmarks-add input { width: 100%; box-sizing: border-box; font: inherit; }
.bookmarks-options {
  position: absolute; z-index: 20; left: 0; right: 0; top: calc(100% + 2px); margin: 0; padding: var(--sp-3); list-style: none;
  background: var(--surface); border: 1px solid var(--border); border-radius: var(--r-6); box-shadow: 0 4px 14px rgb(0 0 0 / 0.12);
}
.bookmarks-options li { display: grid; padding: var(--sp-3) var(--sp-6); border-radius: var(--r-4); cursor: pointer; }
.bookmarks-options li.active { background: var(--selected); }
.bookmarks-option-path { color: var(--muted); font-size: var(--fs-11); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
