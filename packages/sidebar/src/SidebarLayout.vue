<script setup lang="ts">
// The sidebar (0087): a layout, down the left of the window. Its header (0156):
// the connection light, the workspace's name as a heading (the core's menu of
// workspaces), and at the row's end ＋, a new document, with ▾ for the core's
// menu (new files and folders, what the views add, Settings); below, the
// workspace's search field, the header's width. Before the row's buttons, one
// that puts the sidebar away (0168), seen when the sidebar is pointed at. Below, the navigation views that
// are on: with more than one, a row of their names chooses one, remembered for
// you in this browser, by workspace. While something is typed in the search
// field, what the search finds is there instead. A file dragged onto the header
// goes to the top level.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { dropTargetForElements } from '@atlaskit/pragmatic-drag-and-drop/adapter/element-adapter';
import type { LayoutContext, SearchField } from '@kuraa/feature-kit/client';
import { S } from './strings.js';
import ConnectionLight from './ConnectionLight.vue';
import FileIcon from '@kuraa/feature-ui/FileIcon.vue';
import ViewMount from './ViewMount.vue';

const props = defineProps<{ ctx: LayoutContext }>();
const ctx = props.ctx;

// What the core says, kept here to draw from, and asked again when it says it changed.
const workspace = shallowRef(ctx.workspace());
const connection = shallowRef(ctx.connection());
const buttons = shallowRef(ctx.panelButtons());
const views = shallowRef(ctx.views());
const newOpen = ref(ctx.newMenuOpen());
const search = shallowRef(ctx.search());
const stop = ctx.onChange(() => {
  workspace.value = ctx.workspace();
  connection.value = ctx.connection();
  buttons.value = ctx.panelButtons();
  search.value = ctx.search();
  const next = ctx.views();
  if (next.map((v) => v.key).join('|') !== views.value.map((v) => v.key).join('|')) views.value = next;
  newOpen.value = ctx.newMenuOpen();
});
onBeforeUnmount(stop);

// The view shown: the one chosen for this workspace, else the first.
const VIEW_KEY = 'kuraa:sidebar-view';
const storageKey = () => `${VIEW_KEY}:${workspace.value.name}`;
const chosen = ref<string | null>(null);
const readChosen = () => {
  try { chosen.value = localStorage.getItem(storageKey()); } catch { chosen.value = null; }
};
readChosen();
watch(() => workspace.value.name, readChosen);
const shown = computed(() => views.value.find((v) => v.key === chosen.value) ?? views.value[0] ?? null);
function choose(key: string) {
  chosen.value = key;
  try { localStorage.setItem(storageKey(), key); } catch { /* storage unavailable: for this page only */ }
}

// The search field (0156): what is typed is the search's query; while there is any, what it finds is shown in the
// files' place (the files kept as they were beneath, for when it is cleared).
const query = ref('');
const input = useTemplateRef<HTMLInputElement>('input');
const queryListeners = new Set<() => void>();
const downListeners = new Set<() => void>();
const tell = (set: Set<() => void>) => {
  for (const fn of [...set]) {
    try {
      fn();
    } catch (e) {
      console.error('[kuraa] the search failed on its field changing', e);
    }
  }
};
watch(query, () => tell(queryListeners));
const field: SearchField = {
  query: () => query.value,
  onQuery: (fn) => {
    queryListeners.add(fn);
    return () => queryListeners.delete(fn);
  },
  focus: () => input.value?.focus(),
  onDown: (fn) => {
    downListeners.add(fn);
    return () => downListeners.delete(fn);
  },
};
const searching = computed(() => !!search.value && workspace.value.open && query.value.trim() !== '');
const mountResults = (el: HTMLElement) => ctx.mountSearch(el, field);
// Its keys (⇧⌘F): the cursor in the field, what is there chosen.
// After the page is drawn again: the sidebar, put away (0168), is shown again for it first.
const stopAsked = ctx.onSearchAsked(() => {
  void nextTick(() => {
    input.value?.focus();
    input.value?.select();
  });
});
onBeforeUnmount(stopAsked);
/** Escape: what is typed cleared, the files again; with nothing typed, out of the field. */
function escape() {
  if (query.value) query.value = '';
  else input.value?.blur();
}
/** ↓ in the field: the first result. */
function down(e: KeyboardEvent) {
  if (!searching.value) return;
  e.preventDefault();
  tell(downListeners);
}
function clear() {
  query.value = '';
  input.value?.focus();
}

// A file or folder dragged onto the header: to the top level. A drag of the file tree's (0161: Pragmatic drag and
// drop's) carries `{ kind: 'kuraa-path', path }`, kept in this page: a drag from another window of the app, whose path
// would name a file of the workspace it came from (0136), is not one, and is not taken.
const DRAGGED = 'kuraa-path';
const header = useTemplateRef<HTMLElement>('header');
const over = ref(false);
const draggedPath = (data: Record<string | symbol, unknown>) => (data.kind === DRAGGED && typeof data.path === 'string' ? data.path : null);
let stopDrop = () => {};
onMounted(() => {
  stopDrop = dropTargetForElements({
    element: header.value!,
    canDrop: ({ source }) => draggedPath(source.data) !== null,
    onDragEnter: () => (over.value = true),
    onDragLeave: () => (over.value = false),
    onDrop: ({ source }) => {
      over.value = false;
      const path = draggedPath(source.data);
      if (path) ctx.move(path, '');
    },
  });
});
onBeforeUnmount(() => stopDrop());
</script>

<template>
  <nav class="pane pane-left" :aria-label="workspace.open ? S.label : S.workspaces">
    <div ref="header" :class="['pane-header', 'sidebar-header', { 'drop-target': over }]">
      <!-- The workspace's name, the sidebar's heading (0156): the connection's light before it, ＋ at the end of its row. -->
      <div class="sidebar-title">
        <ConnectionLight v-if="workspace.open" :info="connection" />
        <button v-if="workspace.menu" type="button" class="workspace-switcher" :title="workspace.name" aria-haspopup="menu" data-testid="workspace-switcher" @click="ctx.workspaceMenu($event.currentTarget as HTMLElement)">
          <span class="workspace-name" data-testid="workspace-name">{{ workspace.name }}</span><span class="caret" aria-hidden="true">▾</span>
        </button>
        <span v-else class="workspace-name" :title="workspace.name" data-testid="workspace-name">{{ workspace.name }}</span>
        <!-- The sidebar put away (0168): quiet, seen when the sidebar is pointed at; the core shows it again. -->
        <button
          type="button"
          class="sidebar-icon-button sidebar-hide"
          :title="`${S.hide} (${ctx.keyLabel(ctx.navigationKeys())})`"
          :aria-label="S.hide"
          :aria-keyshortcuts="ctx.keyLabel(ctx.navigationKeys())"
          data-testid="hide-navigation"
          @click="ctx.hideNavigation()"
        ><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><rect x="1.75" y="2.75" width="12.5" height="10.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.3" /><path d="M6 3v10" stroke="currentColor" stroke-width="1.3" /></svg></button>
        <template v-if="workspace.open">
          <!-- The workspace's panels that have an icon, as buttons. -->
          <button
            v-for="b in buttons"
            :key="`${b.feature}:${b.id}`"
            type="button"
            class="sidebar-icon-button"
            :title="b.keys ? `${b.label} (${ctx.keyLabel(b.keys)})` : b.label"
            :aria-label="b.label"
            :data-testid="`${b.id}-button`"
            @click="ctx.askPanel(b.feature, b.id)"
          ><FileIcon :icon="b.icon" /></button>
          <!-- ＋, a new document at once (0097), solid; ▾ beside it (and ＋ right-clicked) its menu: a file of another kind, a folder, what the views add, Settings (0156). -->
          <span class="new-split">
            <button
              type="button"
              class="new-main"
              :title="`${S.newDocument} (${ctx.keyLabel(ctx.newDocumentKeys())})`"
              :aria-label="S.newDocument"
              data-testid="new-menu"
              @click="ctx.newDocument()"
              @contextmenu.prevent="ctx.newMenu($event.currentTarget as HTMLElement)"
            ><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M8 3v10M3 8h10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg></button>
            <button
              type="button"
              class="new-more"
              :title="S.newMore"
              :aria-label="S.newMore"
              aria-haspopup="menu"
              :aria-expanded="newOpen"
              data-testid="new-menu-more"
              @click="ctx.newMenu($event.currentTarget as HTMLElement)"
            ><svg viewBox="0 0 10 10" width="9" height="9" aria-hidden="true"><path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" /></svg></button>
          </span>
        </template>
      </div>
      <!-- The workspace's search (0156): what it finds is shown below, where the files are. -->
      <label v-if="workspace.open && search" class="sidebar-search" :title="search.hint">
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M11.5 7a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0zM10.5 10.5 14 14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" /></svg>
        <input
          ref="input"
          v-model="query"
          type="search"
          :placeholder="search.placeholder"
          :aria-label="search.placeholder"
          :aria-keyshortcuts="search.keys ? ctx.keyLabel(search.keys) : undefined"
          spellcheck="false"
          autocomplete="off"
          data-testid="search-input"
          @keydown.esc.prevent="escape"
          @keydown.down="down"
        >
        <kbd v-if="search.keys && !query" aria-hidden="true">{{ ctx.keyLabel(search.keys) }}</kbd>
        <button v-if="query" type="button" class="sidebar-search-clear" :title="S.clearSearch" :aria-label="S.clearSearch" data-testid="search-clear" @click="clear">
          <svg viewBox="0 0 10 10" width="9" height="9" aria-hidden="true"><path d="M2 2l6 6M8 2 2 8" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" /></svg>
        </button>
      </label>
    </div>
    <ViewMount v-if="searching" class="sidebar-view sidebar-results" :mount="mountResults" />
    <div v-show="!searching" class="sidebar-files">
      <div v-if="views.length > 1" class="sidebar-views" role="tablist" :aria-label="S.views">
        <button
          v-for="v in views"
          :key="v.key"
          type="button"
          role="tab"
          :aria-selected="v.key === shown?.key"
          :class="{ active: v.key === shown?.key }"
          :data-testid="`sidebar-view:${v.key}`"
          @click="choose(v.key)"
        >{{ v.label }}</button>
      </div>
      <ViewMount v-if="shown" :key="shown.key" class="sidebar-view" :mount="shown.mount" />
      <div v-else class="sidebar-view" />
    </div>
  </nav>
</template>

<style>
/* The sidebar's own look; what every pane shares (.pane, .pane-header, .pane-header-actions) is the client's (@kuraa/feature-ui says which). */
.dot.conn-connected { background: #30a46c; }
.dot.conn-connecting { background: #f5a524; }
.dot.conn-unauthorized, .dot.conn-disconnected { background: #e5484d; }
.dot.conn-none { background: var(--border); }
.pane-left { border-right: 1px solid var(--border); display: flex; flex-direction: column; overflow: hidden; }
/* The header (0156): the workspace's name as the sidebar's heading, the light before it and ＋ at the row's end, the one
   solid control in the sidebar, with ▾ for its menu; below, the search field, the header's width. */
.pane-left .sidebar-header { flex-direction: column; align-items: stretch; justify-content: flex-start; gap: 10px; padding: 12px 12px 10px; text-transform: none; letter-spacing: 0; font-size: 13px; color: var(--text); border-bottom: 1px solid var(--border); }
.sidebar-title { display: flex; align-items: center; gap: 6px; min-width: 0; }
.workspace-name { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
.sidebar-title > .workspace-name, .sidebar-title > .workspace-switcher { flex: 1; font-size: 17px; letter-spacing: -0.01em; line-height: 1.3; }
.connection-light { display: inline-flex; align-items: center; flex: none; cursor: default; }
.pane-header .workspace-switcher { display: flex; align-items: center; gap: 5px; min-width: 0; border: 0; background: none; padding: 2px 6px; margin-left: -6px; font: inherit; font-size: 17px; font-weight: 600; letter-spacing: -0.01em; color: inherit; border-radius: 6px; cursor: pointer; }
.pane-header .workspace-switcher:hover:not(:disabled) { background: var(--selected); }
/* The name only as wide as it is (so its menu opens under it), ＋ still at the row's end. */
.sidebar-title > .workspace-switcher { flex: 0 1 auto; margin-right: auto; }
.workspace-switcher .workspace-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.workspace-switcher .caret { color: var(--muted); font-size: 11px; }
.pane-header .sidebar-icon-button { display: grid; place-items: center; flex: none; width: 28px; height: 28px; padding: 0; border: 0; border-radius: 6px; background: none; color: var(--muted); }
.pane-header .sidebar-icon-button:hover:not(:disabled) { background: var(--selected); color: var(--text); }
.sidebar-icon-button svg { display: block; }
/* Put away (0168): unseen until the sidebar is pointed at, or the button has the focus. */
.pane-header .sidebar-hide { opacity: 0; transition: opacity 0.15s; }
.pane-left:hover .sidebar-hide, .pane-header .sidebar-hide:focus-visible { opacity: 1; }
@media (hover: none) { .pane-header .sidebar-hide { opacity: 1; } }
.new-split { display: flex; flex: none; height: 28px; border-radius: 7px; background: var(--accent); color: var(--bg); overflow: hidden; }
.pane-header .new-split button { display: grid; place-items: center; height: 100%; padding: 0; border: 0; border-radius: 0; background: none; color: inherit; }
.pane-header .new-split button:hover:not(:disabled), .pane-header .new-split button[aria-expanded="true"] { background: color-mix(in srgb, var(--text) 16%, transparent); }
.pane-header .new-split .new-main { width: 30px; }
.pane-header .new-split .new-more { width: 19px; border-left: 1px solid color-mix(in srgb, var(--bg) 35%, transparent); }
.new-split svg { display: block; }
.sidebar-search { display: flex; align-items: center; gap: 7px; height: 30px; padding: 0 6px 0 8px; border: 1px solid var(--border); border-radius: 7px; background: var(--surface); color: var(--muted); cursor: text; }
.sidebar-search:hover { border-color: color-mix(in srgb, var(--muted) 45%, var(--border)); }
.sidebar-search:focus-within { border-color: var(--accent); }
.sidebar-search svg { display: block; flex: none; }
.pane-header .sidebar-search input { flex: 1; min-width: 0; height: 100%; padding: 0; border: 0; outline: none; background: none; color: var(--text); font: inherit; font-size: 13px; -webkit-appearance: none; appearance: none; }
.sidebar-search input::-webkit-search-cancel-button { display: none; }
.sidebar-search input::placeholder { color: var(--muted); }
.sidebar-search kbd { flex: none; font: 11px var(--font); color: var(--muted); }
.pane-header .sidebar-search-clear { display: grid; place-items: center; flex: none; width: 18px; height: 18px; padding: 0; border: 0; border-radius: 50%; background: var(--selected); color: var(--muted); }
.pane-header .sidebar-search-clear:hover:not(:disabled) { background: var(--border); color: var(--text); }
.sidebar-files { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.sidebar-view { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.pane-left .pane-header.drop-target { background: color-mix(in srgb, var(--accent-soft) 45%, var(--panel)); }
.sidebar-views { display: flex; gap: 2px; padding: 4px 8px; border-bottom: 1px solid var(--border); }
.sidebar-views button { flex: 1; border: 0; background: none; padding: 3px 6px; border-radius: 5px; font-size: 12px; color: var(--muted); }
.sidebar-views button.active { background: var(--selected); color: var(--text); font-weight: 600; }
</style>
