<script setup lang="ts">
// The sidebar (0087): a layout, down the left of the window. Its header (0156),
// the sidebar's width: the connection light, the workspace's name as a heading
// (the core's menu of workspaces), and at the row's end ＋, a new document, with
// ▾ for the core's menu (new files and folders, what the views add).
// Below it, down the far left, a strip of icons (0176):
// the navigation views that are on, and Search, one shown at a time beside it,
// and at its foot ⚙, Settings (0186),
// the choice remembered for you in this browser, by workspace. Search's view is
// its field, and what the search finds for what is typed there. A file dragged
// onto the header goes to the top level. Put away (0168), the sidebar is drawn
// narrow (0180): the strip alone, faint until pointed at, the workspace's tile
// above it (0187), its initial, ＋ when pointed at, a new document when clicked;
// an icon clicked shows the sidebar again, at its view.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { dropTargetForElements } from '@atlaskit/pragmatic-drag-and-drop/adapter/element-adapter';
import { browserStorage, type LayoutContext, type SearchField } from '@kuraa/feature-kit/client';
import { S } from './strings.js';
import ConnectionLight from './ConnectionLight.vue';
import FileIcon from '@kuraa/feature-ui/FileIcon.vue';
import type { FileIcon as FileIconType } from '@kuraa/kernel';
import ViewMount from './ViewMount.vue';
import { workspaceInitial } from './initial.js';

const props = defineProps<{ ctx: LayoutContext }>();
const ctx = props.ctx;

// What the core says, kept here to draw from, and asked again when it says it changed.
const workspace = shallowRef(ctx.workspace());
const connection = shallowRef(ctx.connection());
const buttons = shallowRef(ctx.panelButtons());
const views = shallowRef(ctx.views());
const newOpen = ref(ctx.newMenuOpen());
const search = shallowRef(ctx.search());
/** Put away (0168): drawn narrow (0180), the strip and the workspace's tile (0187) alone. */
const away = ref(ctx.navigationHidden());
const stop = ctx.onChange(() => {
  away.value = ctx.navigationHidden();
  workspace.value = ctx.workspace();
  connection.value = ctx.connection();
  buttons.value = ctx.panelButtons();
  search.value = ctx.search();
  const next = ctx.views();
  const sig = (list: typeof next) => list.map((v) => `${v.key} ${v.keys ?? ''}`).join('|');
  if (sig(next) !== sig(views.value)) views.value = next;
  newOpen.value = ctx.newMenuOpen();
});
onBeforeUnmount(stop);

/** The workspace's tile, the sidebar put away (0187): its initial. */
const initial = computed(() => workspaceInitial(workspace.value.name));

// The strip (0176): the views, and Search second (after the first view, the file tree), as a code editor has them.
// Views are keyed `feature:view`; Search's key has no colon, so it is never a view's.
const SEARCH = 'search';
type Item = { key: string; label: string; icon?: FileIconType; keys?: string; search?: true };
const items = computed<Item[]>(() => {
  if (!workspace.value.open) return [];
  const list: Item[] = views.value.map((v) => ({ key: v.key, label: v.label, icon: v.icon, keys: v.keys }));
  if (search.value) list.splice(Math.min(1, list.length), 0, { key: SEARCH, label: search.value.placeholder, keys: search.value.keys, search: true });
  return list;
});
/** Settings' icon at the strip's foot (0186): a gear (Lucide's, ISC, drawn on the 16 units icons have here). */
const SETTINGS_ICON: FileIconType = {
  paths: [
    'M8.147 1.333h-0.293a1.333 1.333 0 0 0 -1.333 1.333v0.12a1.333 1.333 0 0 1 -0.667 1.153l-0.287 0.167a1.333 1.333 0 0 1 -1.333 0l-0.1 -0.053a1.333 1.333 0 0 0 -1.82 0.487l-0.147 0.253a1.333 1.333 0 0 0 0.487 1.82l0.1 0.067a1.333 1.333 0 0 1 0.667 1.147v0.34a1.333 1.333 0 0 1 -0.667 1.16l-0.1 0.06a1.333 1.333 0 0 0 -0.487 1.82l0.147 0.253a1.333 1.333 0 0 0 1.82 0.487l0.1 -0.053a1.333 1.333 0 0 1 1.333 0l0.287 0.167a1.333 1.333 0 0 1 0.667 1.153V13.333a1.333 1.333 0 0 0 1.333 1.333h0.293a1.333 1.333 0 0 0 1.333 -1.333v-0.12a1.333 1.333 0 0 1 0.667 -1.153l0.287 -0.167a1.333 1.333 0 0 1 1.333 0l0.1 0.053a1.333 1.333 0 0 0 1.82 -0.487l0.147 -0.26a1.333 1.333 0 0 0 -0.487 -1.82l-0.1 -0.053a1.333 1.333 0 0 1 -0.667 -1.16v-0.333a1.333 1.333 0 0 1 0.667 -1.16l0.1 -0.06a1.333 1.333 0 0 0 0.487 -1.82l-0.147 -0.253a1.333 1.333 0 0 0 -1.82 -0.487l-0.1 0.053a1.333 1.333 0 0 1 -1.333 0l-0.287 -0.167a1.333 1.333 0 0 1 -0.667 -1.153V2.667a1.333 1.333 0 0 0 -1.333 -1.333z',
    'M10 8a2 2 0 1 1-4 0 2 2 0 0 1 4 0z',
  ],
};
/** Search's icon in the strip: a magnifier, as in its field. */
const SEARCH_ICON: FileIconType = { paths: ['M11.5 7a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0z', 'M10.4 10.4 13.75 13.75'] };

// The view shown: the one chosen for this workspace, else the first. Kept by the workspace's id where it has one,
// as its name settles while it opens (a choice made then, ⇧⌘F's too, would be lost re-read for the name it settles on).
const VIEW_KEY = 'kuraa:sidebar-view';
const workspaceKey = () => workspace.value.id ?? workspace.value.name;
const storageKey = () => `${VIEW_KEY}:${workspaceKey()}`;
const chosen = ref<string | null>(null);
const readChosen = () => {
  chosen.value = browserStorage().local.get(storageKey());
};
readChosen();
watch(workspaceKey, readChosen);
const current = computed(() => items.value.find((i) => i.key === chosen.value) ?? items.value[0] ?? null);
const searchShown = computed(() => current.value?.key === SEARCH);
/** The view drawn: the one chosen, else the first; with Search chosen, kept as it was beneath, for coming back to. */
const shown = computed(() => views.value.find((v) => v.key === chosen.value) ?? views.value[0] ?? null);
function choose(key: string) {
  chosen.value = key;
  browserStorage().local.set(storageKey(), key);
}
// The strip's keys, as a list of tabs: ↑ and ↓ (and Home, End) go from one to the next, showing it; the strip takes
// the focus once, at the one shown.
const strip = useTemplateRef<HTMLElement>('strip');
/**
 * An icon clicked: its view shown; the one already shown, the sidebar put away (0168), as code editors do. With the
 * sidebar away (0180), any icon shows it again, at its view.
 */
function clicked(key: string) {
  if (away.value) {
    choose(key);
    ctx.showNavigation();
  } else if (key === current.value?.key) ctx.hideNavigation();
  else choose(key);
}
/** An icon's tooltip: its name, and its keys. */
const tip = (it: Item) => (it.keys ? `${it.label} (${ctx.keyLabel(it.keys)})` : it.label);
// A view asked for by its keys (⇧⌘E, the files'): shown, with the focus in it (the tree's row that takes it, else the
// first thing that does). After the page is drawn again: the sidebar, put away, is shown again for it first.
const files = useTemplateRef<HTMLElement>('files');
const stopViewAsked = ctx.onViewAsked((key) => {
  if (!views.value.some((v) => v.key === key)) return;
  choose(key);
  void nextTick(() => {
    const el = files.value;
    const to = el?.querySelector<HTMLElement>('[tabindex="0"]') ?? el?.querySelector<HTMLElement>('button, input, [tabindex]:not([tabindex="-1"])');
    to?.focus();
  });
});
onBeforeUnmount(stopViewAsked);
function stripKey(e: KeyboardEvent) {
  const list = items.value;
  const at = list.findIndex((i) => i.key === current.value?.key);
  const to = e.key === 'ArrowDown' ? (at + 1) % list.length
    : e.key === 'ArrowUp' ? (at - 1 + list.length) % list.length
    : e.key === 'Home' ? 0
    : e.key === 'End' ? list.length - 1
    : -1;
  if (to < 0 || !list[to]) return;
  e.preventDefault();
  choose(list[to].key);
  void nextTick(() => strip.value?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus());
}

// The search field (0156), at the top of Search's view (0176): what is typed is the search's query; while there is
// any, what it finds is shown below it. What is typed is kept while another view is shown.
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
const searching = computed(() => searchShown.value && !!search.value && query.value.trim() !== '');
const mountResults = (el: HTMLElement) => ctx.mountSearch(el, field);
// Its keys (⇧⌘F): Search shown, the cursor in its field, what is there chosen.
// After the page is drawn again: the sidebar, put away (0168), is shown again for it first.
const stopAsked = ctx.onSearchAsked(() => {
  choose(SEARCH);
  void nextTick(() => {
    input.value?.focus();
    input.value?.select();
  });
});
onBeforeUnmount(stopAsked);
/** Escape: what is typed cleared; with nothing typed, out of the field. */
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
  <nav :class="['pane', 'pane-left', { narrow: away }]" :aria-label="workspace.open ? S.label : S.workspaces" data-testid="sidebar">
    <div ref="header" :class="['pane-header', 'sidebar-header', { 'drop-target': over }]">
      <!-- The workspace's name, the sidebar's heading (0156): the connection's light before it, ＋ at the end of its row.
           Put away (0187): the workspace's tile alone, its initial, ＋ when pointed at or in focus, a new document when
           clicked (its menu right-clicked, as ＋'s); the connection's light on its corner, seen only while not connected. -->
      <div class="sidebar-title">
        <button
          v-if="workspace.open && away"
          type="button"
          class="workspace-tile"
          :title="`${S.newDocumentIn(workspace.name)} (${ctx.keyLabel(ctx.newDocumentKeys())})`"
          :aria-label="S.newDocumentIn(workspace.name)"
          data-testid="workspace-tile"
          @click="ctx.newDocument()"
          @contextmenu.prevent="ctx.newMenu($event.currentTarget as HTMLElement)"
        >
          <span class="workspace-tile-initial" aria-hidden="true">{{ initial }}</span>
          <svg class="workspace-tile-plus" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M8 3v10M3 8h10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>
          <ConnectionLight :info="connection" />
        </button>
        <ConnectionLight v-else-if="workspace.open" :info="connection" />
        <button v-if="!away && workspace.menu" type="button" class="workspace-switcher" :title="workspace.name" aria-haspopup="menu" data-testid="workspace-switcher" @click="ctx.workspaceMenu($event.currentTarget as HTMLElement)">
          <span class="workspace-name" data-testid="workspace-name">{{ workspace.name }}</span><span class="caret" aria-hidden="true">▾</span>
        </button>
        <span v-else-if="!away" class="workspace-name" :title="workspace.name" data-testid="workspace-name">{{ workspace.name }}</span>
        <template v-if="workspace.open && !away">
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
          <!-- ＋, a new document at once (0097), solid; ▾ beside it (and ＋ right-clicked) its menu: a file of another kind, a folder, what the views add (0156). -->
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
    </div>
    <div class="sidebar-body">
      <!-- Below the header, the strip down the far left (0176): the views and Search, as icons, the one shown marked (with
           one alone, no tabs); at its foot ⚙, Settings (0186), so the strip is always there, and away (0180) the way back. -->
      <div class="sidebar-strip" data-testid="sidebar-strip">
        <div
          v-if="items.length > 1 || (away && items.length > 0)"
          ref="strip"
          class="sidebar-strip-tabs"
          role="tablist"
          aria-orientation="vertical"
          :aria-label="S.views"
          @keydown="stripKey"
        >
          <button
            v-for="it in items"
            :key="it.key"
            type="button"
            role="tab"
            :aria-selected="it.key === current?.key"
            :aria-label="it.label"
            :aria-keyshortcuts="it.keys ? ctx.keyLabel(it.keys) : undefined"
            :tabindex="it.key === current?.key ? 0 : -1"
            :title="tip(it)"
            :class="{ active: it.key === current?.key }"
            :data-testid="`sidebar-view:${it.key}`"
            @click="clicked(it.key)"
          >
            <FileIcon v-if="it.icon || it.search" :icon="it.icon ?? SEARCH_ICON" />
            <span v-else class="sidebar-strip-letter" aria-hidden="true">{{ it.label.trim().charAt(0).toUpperCase() }}</span>
          </button>
        </div>
        <button
          type="button"
          class="sidebar-strip-settings"
          :title="S.settings"
          :aria-label="S.settings"
          data-testid="sidebar-settings"
          @click="ctx.settings()"
        ><FileIcon :icon="SETTINGS_ICON" /></button>
      </div>
      <div class="sidebar-main">
        <!-- Search's view (0176): its field (0156), and below, while something is typed, what it finds. -->
        <div v-if="searchShown && search" class="sidebar-search-view" role="tabpanel" :aria-label="search.placeholder">
          <label class="sidebar-search" :title="search.hint">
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
          <ViewMount v-if="searching" class="sidebar-view sidebar-results" :mount="mountResults" />
        </div>
        <div v-show="!searchShown" ref="files" class="sidebar-files" role="tabpanel" :aria-label="shown?.label">
          <ViewMount v-if="shown" :key="shown.key" class="sidebar-view" :mount="shown.mount" />
          <div v-else class="sidebar-view" />
        </div>
      </div>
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
/* Below the header, the strip and the view shown beside it. */
.sidebar-body { flex: 1; min-height: 0; display: flex; }
.sidebar-main { flex: 1; min-width: 0; display: flex; flex-direction: column; }
/* The strip (0176): down the far left, below the header, its icons quiet, the one shown in the text's colour with the
   accent's mark at its left edge. */
.sidebar-strip { flex: none; width: 40px; display: flex; flex-direction: column; align-items: center; padding: 8px 0; border-right: 1px solid var(--border); }
.sidebar-strip-tabs { display: flex; flex-direction: column; align-items: center; gap: 2px; }
/* ⚙ at the strip's foot (0186), apart from the views. */
.sidebar-strip .sidebar-strip-settings { margin-top: auto; }
.sidebar-strip button { position: relative; display: grid; place-items: center; width: 32px; height: 32px; padding: 0; border: 0; border-radius: 6px; background: none; color: var(--muted); }
.sidebar-strip button:hover { background: var(--selected); }
.sidebar-strip button:hover, .sidebar-strip button.active { color: var(--text); }
.sidebar-strip button.active::before { content: ''; position: absolute; left: -4px; top: 6px; bottom: 6px; width: 2px; border-radius: 1px; background: var(--accent); }
.sidebar-strip .file-icon { width: 20px; height: 20px; margin: 0; color: inherit; }
.sidebar-strip-letter { font-size: 13px; font-weight: 600; line-height: 1; }
/* The header (0156): the workspace's name as the sidebar's heading, the light before it and ＋ at the row's end, the one
   solid control in the sidebar, with ▾ for its menu. */
.pane-left .sidebar-header { flex-direction: column; align-items: stretch; justify-content: flex-start; gap: 10px; padding: 12px 12px 10px; text-transform: none; letter-spacing: 0; font-size: 13px; color: var(--text); border-bottom: 1px solid var(--border); }
.sidebar-title { display: flex; align-items: center; gap: 6px; min-width: 0; min-height: 28px; }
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
.sidebar-search-view .sidebar-search input { flex: 1; min-width: 0; height: 100%; padding: 0; border: 0; outline: none; background: none; color: var(--text); font: inherit; font-size: 13px; -webkit-appearance: none; appearance: none; }
.sidebar-search input::-webkit-search-cancel-button { display: none; }
.sidebar-search input::placeholder { color: var(--muted); }
.sidebar-search kbd { flex: none; font: 11px var(--font); color: var(--muted); }
.sidebar-search-view .sidebar-search-clear { display: grid; place-items: center; flex: none; width: 18px; height: 18px; padding: 0; border: 0; border-radius: 50%; background: var(--selected); color: var(--muted); }
.sidebar-search-view .sidebar-search-clear:hover:not(:disabled) { background: var(--border); color: var(--text); }
.sidebar-files, .sidebar-search-view { flex: 1; min-height: 0; display: flex; flex-direction: column; }
.sidebar-search-view > .sidebar-search { flex: none; margin: 10px 12px 6px; }
.sidebar-view { flex: 1; min-height: 0; display: flex; flex-direction: column; }
/* Put away (0180): the strip alone, the workspace's tile (0187) centred above it, the header as tall as it was so the
   icons stay where they were; the view kept beside it, unseen, at no width. Faint, out of the way of the writing, until
   pointed at or in focus. */
.pane-left.narrow { opacity: 0.3; transition: opacity 0.2s; }
.pane-left.narrow:hover, .pane-left.narrow:focus-within { opacity: 1; }
@media (prefers-reduced-motion: reduce) { .pane-left.narrow { transition: none; } }
.pane-left.narrow .sidebar-header { padding-left: 0; padding-right: 0; }
.pane-left.narrow .sidebar-title { justify-content: center; }
.pane-left.narrow .sidebar-strip { border-right: 0; }
.pane-left.narrow .sidebar-main { visibility: hidden; }
/* The workspace's tile (0187): as wide as the strip's icons, quiet, its initial in the text's colour; pointed at or in
   focus, ＋ on the accent, as the header's ＋ is drawn. The light on its corner only while not connected. */
.pane-header .workspace-tile { position: relative; display: grid; place-items: center; width: 28px; height: 28px; padding: 0; border: 0; border-radius: 7px; background: var(--selected); color: var(--text); font: inherit; cursor: pointer; }
.workspace-tile > * { grid-area: 1 / 1; }
.workspace-tile-initial { font-size: 14px; font-weight: 600; line-height: 1; }
.workspace-tile-plus { display: block; visibility: hidden; }
.pane-header .workspace-tile:hover:not(:disabled), .pane-header .workspace-tile:focus-visible { background: var(--accent); color: var(--bg); }
.workspace-tile:hover .workspace-tile-initial, .workspace-tile:focus-visible .workspace-tile-initial { visibility: hidden; }
.workspace-tile:hover .workspace-tile-plus, .workspace-tile:focus-visible .workspace-tile-plus { visibility: visible; }
.workspace-tile .connection-light { position: absolute; top: -3px; right: -3px; }
.workspace-tile .dot { width: 8px; height: 8px; box-shadow: 0 0 0 2px var(--panel); }
.workspace-tile .dot.conn-connected { visibility: hidden; }
.pane-left .pane-header.drop-target { background: color-mix(in srgb, var(--accent-soft) 45%, var(--panel)); }
</style>
