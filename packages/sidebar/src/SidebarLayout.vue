<script setup lang="ts">
// The sidebar (0087): a layout, down the left of the window. Its header (0156),
// the sidebar's width: the connection light, the workspace's name as a heading
// (the core's menu of workspaces), and at the row's end ＋, a new document,
// with ▾ for the core's menu (new files and folders, what the views add).
// Below it, the view shown (0190): the files, the Library, Devices or another,
// peers (0276), each with a quiet bar above it, its name and at its right a
// magnifier, Search; or Search, with ‹ in the bar back to the view it was opened
// over. The view's name in the bar is a menu of every view (0232: Files, the
// Library, Devices, what components add). The choice remembered for you in
// this browser, by workspace. Search's view is its field, and what the search
// finds for what is typed there. At its foot, the button that puts the sidebar
// away (at its left, where the core's button that brings it back is drawn) and
// ⚙, Settings (at its right). A file dragged onto the header goes to the top level. Sealed (0424): the app reached
// only through its frame (`nav`) and its context (`ctx`); its look its own (styles.css, every class it draws starting "sidebar-").
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { browserStorage, type FileIcon as FileIconType, type NavigationRegion, type PageContext, type SearchField, type WindowMenuItem } from '@kuraa-writer/feature-kit/client';
import { S } from './strings.js';
import ConnectionLight from './ConnectionLight.vue';
import FileIcon from '@kuraa-writer/feature-ui/FileIcon.vue';
import ViewMount from './ViewMount.vue';

// Its feature's context, and the core's navigation from the surface's frame (what a layout was given).
const props = defineProps<{ ctx: PageContext; nav: NavigationRegion }>();
const { ctx, nav } = props;

// What the core says, kept here to draw from, and asked again when it says it changed.
const workspace = shallowRef(nav.workspace());
const connection = shallowRef(nav.connection());
const buttons = shallowRef(nav.panelButtons());
const views = shallowRef(nav.views());
const newOpen = ref(nav.newMenuOpen());
/** Where ＋ makes a new document (0378), for its tooltip. */
const newIn = ref(nav.newDocumentIn());
const search = shallowRef(nav.search());
const stop = nav.onChange(() => {
  workspace.value = nav.workspace();
  connection.value = nav.connection();
  buttons.value = nav.panelButtons();
  search.value = nav.search();
  const next = nav.views();
  const sig = (list: typeof next) => list.map((v) => `${v.key} ${v.keys ?? ''}`).join('|');
  if (sig(next) !== sig(views.value)) views.value = next;
  newOpen.value = nav.newMenuOpen();
  newIn.value = nav.newDocumentIn();
});
onBeforeUnmount(stop);

// The views: the first (the file tree) is the sidebar's own; all of them (the Library, Devices, any a component adds) are
// in the menu of the view's name in the bar (0232), and Search is the magnifier above each (0276). Views are keyed `feature:view`; Search's key has no colon,
// so it is never a view's.
const SEARCH = 'search';
/** Settings' icon at the sidebar's foot (0186, 0190): a gear (Lucide's, ISC, drawn on the 16 units icons have here). */
const SETTINGS_ICON: FileIconType = {
  paths: [
    'M8.147 1.333h-0.293a1.333 1.333 0 0 0 -1.333 1.333v0.12a1.333 1.333 0 0 1 -0.667 1.153l-0.287 0.167a1.333 1.333 0 0 1 -1.333 0l-0.1 -0.053a1.333 1.333 0 0 0 -1.82 0.487l-0.147 0.253a1.333 1.333 0 0 0 0.487 1.82l0.1 0.067a1.333 1.333 0 0 1 0.667 1.147v0.34a1.333 1.333 0 0 1 -0.667 1.16l-0.1 0.06a1.333 1.333 0 0 0 -0.487 1.82l0.147 0.253a1.333 1.333 0 0 0 1.82 0.487l0.1 -0.053a1.333 1.333 0 0 1 1.333 0l0.287 0.167a1.333 1.333 0 0 1 0.667 1.153V13.333a1.333 1.333 0 0 0 1.333 1.333h0.293a1.333 1.333 0 0 0 1.333 -1.333v-0.12a1.333 1.333 0 0 1 0.667 -1.153l0.287 -0.167a1.333 1.333 0 0 1 1.333 0l0.1 0.053a1.333 1.333 0 0 0 1.82 -0.487l0.147 -0.26a1.333 1.333 0 0 0 -0.487 -1.82l-0.1 -0.053a1.333 1.333 0 0 1 -0.667 -1.16v-0.333a1.333 1.333 0 0 1 0.667 -1.16l0.1 -0.06a1.333 1.333 0 0 0 0.487 -1.82l-0.147 -0.253a1.333 1.333 0 0 0 -1.82 -0.487l-0.1 0.053a1.333 1.333 0 0 1 -1.333 0l-0.287 -0.167a1.333 1.333 0 0 1 -0.667 -1.153V2.667a1.333 1.333 0 0 0 -1.333 -1.333z',
    'M10 8a2 2 0 1 1-4 0 2 2 0 0 1 4 0z',
  ],
};
/** The button that puts the sidebar away: a window with its left column, as the core's that brings it back (0168). */
const SIDEBAR_ICON: FileIconType = { paths: ['M3.75 2.75h8.5a2 2 0 0 1 2 2v6.5a2 2 0 0 1-2 2h-8.5a2 2 0 0 1-2-2v-6.5a2 2 0 0 1 2-2z', 'M6 3v10'] };
/** Search's icon above the files: a magnifier, as in its field. */
const SEARCH_ICON: FileIconType = { paths: ['M11.5 7a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0z', 'M10.4 10.4 13.75 13.75'] };
/** ‹ in the bar above Search: back to the view it was opened over. */
const BACK_ICON: FileIconType = { paths: ['M9.75 3.5 5.25 8l4.5 4.5'] };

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
/** The view Search was opened over (0276), to go back to: kept with the choice. */
const beneath = ref<string | null>(null);
const beneathKey = () => `${storageKey()}:beneath`;
const readBeneath = () => {
  beneath.value = browserStorage().local.get(beneathKey());
};
readBeneath();
watch(workspaceKey, readBeneath);
const first = computed(() => (workspace.value.open ? views.value[0] ?? null : null));
const searchShown = computed(() => workspace.value.open && !!search.value && chosen.value === SEARCH);
/** The view drawn: the one chosen, else the first; with Search chosen, the one it was opened over, kept for coming back to. */
const shown = computed(() => {
  if (!workspace.value.open) return null;
  const key = chosen.value === SEARCH ? beneath.value : chosen.value;
  return views.value.find((v) => v.key === key) ?? first.value;
});
function choose(key: string) {
  if (key === SEARCH && chosen.value !== SEARCH && shown.value) {
    beneath.value = shown.value.key;
    browserStorage().local.set(beneathKey(), shown.value.key);
  }
  chosen.value = key;
  browserStorage().local.set(storageKey(), key);
}
/** Out of Search, back to the view it was opened over, with the focus in it where it was in the bar. */
function back() {
  const from = document.activeElement?.closest('.sidebar-bar');
  if (shown.value) choose(shown.value.key);
  if (from) void nextTick(focusShown);
}
/**
 * The views, in the menu of the shown one's name in the bar (0232): the files first, then the others, as components
 * add them; the one shown checked. Not in the workspaces' menu (0190 had them there): that menu is the workspaces'.
 */
const viewMenu = computed(() => workspace.value.open && views.value.length > 1);
const viewItems = (): WindowMenuItem[] => views.value.map((v) => ({
  label: v.label,
  run: () => choose(v.key),
  checked: v.key === shown.value?.key,
  testid: `sidebar-view:${v.key}`,
}));
/** The views' menu open (0417: the window's), for its button's aria-expanded. */
const viewsOpen = ref(false);
async function openViews(e: MouseEvent) {
  viewsOpen.value = true;
  await ctx.window.menu(e.currentTarget as HTMLElement, viewItems());
  viewsOpen.value = false;
}
const hasMenu = computed(() => workspace.value.menu);
/** The name and keys of the view under Search, for ‹'s tooltip. */
const backTip = computed(() => {
  const f = shown.value;
  if (!f) return '';
  return f.keys ? `${S.back(f.label)} (${ctx.keyLabel(f.keys)})` : S.back(f.label);
});
const searchTip = computed(() => (search.value?.keys ? `${search.value.placeholder} (${ctx.keyLabel(search.value.keys)})` : search.value?.placeholder ?? ''));
const hideTip = computed(() => `${S.hide} (${ctx.keyLabel(nav.navigationKeys())})`);

// A view asked for by its keys (⇧⌘E, the files'): shown, with the focus in it (the tree's row that takes it, else the
// first thing that does). After the page is drawn again: the sidebar, put away, is shown again for it first.
const files = useTemplateRef<HTMLElement>('files');
function focusShown() {
  const el = files.value;
  const to = el?.querySelector<HTMLElement>('[tabindex="0"]') ?? el?.querySelector<HTMLElement>('button, input, [tabindex]:not([tabindex="-1"])');
  to?.focus();
}
const stopViewAsked = nav.onViewAsked((key) => {
  if (!views.value.some((v) => v.key === key)) return;
  choose(key);
  void nextTick(focusShown);
});
onBeforeUnmount(stopViewAsked);

// The search field (0156), at the top of Search's view, in the bar (0190): what is typed is the search's query; while
// there is any, what it finds is shown below it. What is typed is kept while another view is shown.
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
/** Where `set` put the cursor, until the field is drawn with it. */
let settingCaret: number | null = null;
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
  // A suggestion taken (0217): what it makes typed, the cursor where it says, back in the field.
  set: (q, caret) => {
    const at = Math.max(0, Math.min(caret ?? q.length, q.length));
    // Said as the cursor until the field has it (those told of the query may ask before it is drawn).
    settingCaret = at;
    query.value = q;
    void nextTick(() => {
      settingCaret = null;
      const el = input.value;
      if (!el) return;
      el.focus();
      el.setSelectionRange(at, at);
    });
  },
  caret: () => settingCaret ?? input.value?.selectionStart ?? query.value.length,
};
// What is found, below the field: once something is typed, or, for a search that says so (0217), at once.
const searching = computed(() => searchShown.value && (query.value.trim() !== '' || !!search.value?.empty));
const mountResults = (el: HTMLElement) => nav.mountSearch(el, field);
/** Search shown, the cursor in its field, what is there chosen: by its keys (⇧⌘F), or the magnifier. */
function openSearch() {
  choose(SEARCH);
  void nextTick(() => {
    input.value?.focus();
    input.value?.select();
  });
}
// After the page is drawn again: the sidebar, put away (0168), is shown again for it first.
const stopAsked = nav.onSearchAsked(openSearch);
onBeforeUnmount(stopAsked);
/** Escape: what is typed cleared; with nothing typed, back to the view under Search (0190, 0276). */
function escape() {
  if (query.value) query.value = '';
  else back();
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

// A file or folder dragged onto the header (the file tree's, or any other workspace file's drag in this page): to the
// top level. Taken through the context's file drags (0424), which are the page's: a drag from another window of the app,
// whose path would name a file of the workspace it came from (0136), is not one, and is not taken.
const header = useTemplateRef<HTMLElement>('header');
const over = ref(false);
let stopDrop = () => {};
onMounted(() => {
  stopDrop = ctx.files.dropTarget(header.value!, {
    over: (on) => (over.value = on),
    drop: ({ path }) => nav.move(path, ''),
  });
});
onBeforeUnmount(() => stopDrop());
</script>

<template>
  <div class="sidebar-surface" data-testid="sidebar">
    <div ref="header" :class="['sidebar-header', { 'sidebar-drop-target': over }]">
      <!-- The workspace's name, the sidebar's heading (0156): the connection's light before it, ＋ at the end of its row.
           Its menu: the workspaces (the views are in the bar's, 0232). -->
      <div class="sidebar-title">
        <ConnectionLight v-if="workspace.open" :info="connection" @trouble="nav.syncTrouble()" />
        <button v-if="hasMenu" type="button" class="sidebar-workspace-switcher" :title="workspace.name" aria-haspopup="menu" data-testid="workspace-switcher" @click="nav.workspaceMenu($event.currentTarget as HTMLElement)">
          <span class="sidebar-workspace-name" data-testid="workspace-name">{{ workspace.name }}</span><span class="sidebar-caret" aria-hidden="true">▾</span>
        </button>
        <span v-else class="sidebar-workspace-name" :title="workspace.name" data-testid="workspace-name">{{ workspace.name }}</span>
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
            @click="nav.askPanel(b.feature, b.id)"
          ><FileIcon :icon="b.icon" /></button>
          <!-- ＋, a new document at once (0097), solid; ▾ beside it (and ＋ right-clicked) its menu: a file of another kind, a folder, what the views add (0156). -->
          <span class="sidebar-new-split">
            <button
              type="button"
              class="sidebar-new-main"
              :title="S.newDocumentIn(newIn.slice(newIn.lastIndexOf('/') + 1), ctx.keyLabel(nav.newDocumentKeys()))"
              :aria-label="S.newDocument"
              data-testid="new-menu"
              @click="nav.newDocument()"
              @contextmenu.prevent="nav.newMenu($event.currentTarget as HTMLElement)"
            ><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M8 3v10M3 8h10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg></button>
            <button
              type="button"
              class="sidebar-new-more"
              :title="S.newMore"
              :aria-label="S.newMore"
              aria-haspopup="menu"
              :aria-expanded="newOpen"
              data-testid="new-menu-more"
              @click="nav.newMenu($event.currentTarget as HTMLElement)"
            ><svg viewBox="0 0 10 10" width="9" height="9" aria-hidden="true"><path d="M2 3.5 5 6.5 8 3.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" /></svg></button>
          </span>
        </template>
      </div>
    </div>
    <div class="sidebar-main">
      <!-- The bar above the view (0190), quiet: at any view, the files or another, peers (0276), its name and the
           magnifier (Search) at its right; at Search, ‹ and its field, ‹ back to the view it was opened over. The name,
           where there are other views, opens a menu of them all (0232). -->
      <div v-if="shown && (searchShown || search || viewMenu)" class="sidebar-bar" data-testid="sidebar-bar">
        <template v-if="!searchShown">
          <button v-if="viewMenu" type="button" class="sidebar-bar-views" :title="S.views" aria-haspopup="menu" :aria-expanded="viewsOpen" data-testid="sidebar-views" @click="openViews">
            <span class="sidebar-bar-title" data-testid="sidebar-bar-title">{{ shown.label }}</span><span class="sidebar-caret" aria-hidden="true">▾</span>
          </button>
          <span v-else class="sidebar-bar-title" data-testid="sidebar-bar-title">{{ shown.label }}</span>
          <span class="sidebar-bar-gap" />
          <button
            v-if="search"
            type="button"
            class="sidebar-bar-button"
            :title="searchTip"
            :aria-label="search!.placeholder"
            :aria-keyshortcuts="search!.keys ? ctx.keyLabel(search!.keys) : undefined"
            data-testid="sidebar-search"
            @click="openSearch"
          ><FileIcon :icon="SEARCH_ICON" /></button>
        </template>
        <template v-else>
          <button type="button" class="sidebar-bar-button sidebar-back" :title="backTip" :aria-label="backTip" data-testid="sidebar-back" @click="back"><FileIcon :icon="BACK_ICON" /></button>
          <!-- Search's field (0156): the magnifier, the placeholder, ⇧⌘F while empty, × once something is typed. -->
          <label v-if="search" class="sidebar-search" :title="search.hint">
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
        </template>
      </div>
      <!-- Search's view (0176): below its field, while something is typed, what it finds. -->
      <div v-if="searchShown" class="sidebar-search-view" role="region" :aria-label="search!.placeholder">
        <ViewMount v-if="searching" class="sidebar-view sidebar-results" :mount="mountResults" />
      </div>
      <div v-show="!searchShown" ref="files" class="sidebar-files" role="region" :aria-label="shown?.label">
        <ViewMount v-if="shown" :key="shown.key" class="sidebar-view" :mount="shown.mount" />
        <div v-else class="sidebar-view" />
      </div>
    </div>
    <!-- Its foot (0190): at its left, the sidebar put away (the core's button that brings it back is drawn there);
         at its right, ⚙, Settings (0186). -->
    <div class="sidebar-foot">
      <button
        type="button"
        class="sidebar-foot-button"
        :title="hideTip"
        :aria-label="S.hide"
        :aria-keyshortcuts="ctx.keyLabel(nav.navigationKeys())"
        data-testid="sidebar-hide"
        @click="nav.hideNavigation()"
      ><FileIcon :icon="SIDEBAR_ICON" /></button>
      <button
        type="button"
        class="sidebar-foot-button"
        :title="S.settings"
        :aria-label="S.settings"
        data-testid="sidebar-settings"
        @click="nav.settings()"
      ><FileIcon :icon="SETTINGS_ICON" /></button>
    </div>
  </div>
</template>
