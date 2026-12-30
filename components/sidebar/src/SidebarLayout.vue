<script setup lang="ts">
// The sidebar (0087): a layout, down the left of the window. Its header (0156),
// the sidebar's width: the place shown (0429), the open workspace's name with its
// connection's light, or one of yours (the Library, Devices), its menu the places
// (the core's workspaces, yours apart below them; Settings at its foot until 0770),
// and at the line's right a quiet ⚙, Settings (0590), the one way to it here; at the row's end ＋, a new
// document, quiet, with ▾ for the core's menu (new files and folders, what the views add).
// Below it, the view shown (0190): the files or another of the workspace's views,
// peers (0276), each with a quiet bar above it, its name (a menu of the
// workspace's views, 0232) and at its right a magnifier, Search; at one of yours,
// the bar says where what is done there goes (Into, the workspace, a menu of
// them); or Search, with ‹ in the bar back to the view it was opened over. Your
// view is remembered for you in this browser, the workspace's by workspace.
// Search's view is its field, and what the search finds for what is typed there.
// At its foot, the button that puts the sidebar away (at its left, where the
// core's button that brings it back is drawn), unless the core has it in the window's row above (0514). A file dragged onto the header goes to the top level. Sealed (0424): the app reached
// only through its frame (`nav`) and its context (`ctx`); its look its own (styles.css, every class it draws starting "sidebar-").
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { browserStorage, type FileIcon as FileIconType, type NavigationRegion, type PageContext, type SearchField, type WindowMenuItem } from '@kuraa-writer/page-kit';
import { S } from './strings.js';
import ConnectionLight from './ConnectionLight.vue';
import FileIcon from '@kuraa-writer/feature-ui/FileIcon.vue';
import SearchBox from './SearchBox.vue';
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
/** Whether a new document may be made there (0508: not by someone who only reads); a core before it does not say. */
const mayMake = ref(nav.mayMakeHere?.() ?? true);
const search = shallowRef(nav.search());
/** The core draws the button that puts the sidebar away, in the window's row (0514; a core before 0565): none of its own. */
const rowButton = ref(nav.navigationButton?.() ?? false);
/** Room at the top line's left for the window's own buttons (0565: a Mac's, drawn over the page), in px; 0 where none. */
const windowButtons = ref(nav.windowButtons?.() ?? 0);
const stop = nav.onChange(() => {
  rowButton.value = nav.navigationButton?.() ?? false;
  windowButtons.value = nav.windowButtons?.() ?? 0;
  workspace.value = nav.workspace();
  connection.value = nav.connection();
  buttons.value = nav.panelButtons();
  search.value = nav.search();
  const next = nav.views();
  const sig = (list: typeof next) => list.map((v) => `${v.key} ${v.keys ?? ''}`).join('|');
  if (sig(next) !== sig(views.value)) views.value = next;
  newOpen.value = nav.newMenuOpen();
  newIn.value = nav.newDocumentIn();
  mayMake.value = nav.mayMakeHere?.() ?? true;
});
onBeforeUnmount(stop);

// The views: the first (the file tree) is the sidebar's own; all of them (the Library, Devices, any a component adds) are
// in the menu of the view's name in the bar (0232), and Search is the magnifier above each (0276). Views are keyed `feature:view`; Search's key has no colon,
// so it is never a view's.
const SEARCH = 'search';
/** The button that puts the sidebar away: a window with its left column, as the core's that brings it back (0168). */
const SIDEBAR_ICON: FileIconType = { paths: ['M3.75 2.75h8.5a2 2 0 0 1 2 2v6.5a2 2 0 0 1-2 2h-8.5a2 2 0 0 1-2-2v-6.5a2 2 0 0 1 2-2z', 'M6 3v10'] };
/** Settings at the top line's right (0590): a gear, in strokes as the others; its teeth and its hole both centred on 8, 8. */
const SETTINGS_ICON: FileIconType = {
  paths: [
    'M8 10.25a2.25 2.25 0 1 0 0-4.5 2.25 2.25 0 0 0 0 4.5z',
    'M6.9 2.5h2.2l.35 1.6 1.2.7 1.55-.5 1.1 1.9-1.2 1.1v1.4l1.2 1.1-1.1 1.9-1.55-.5-1.2.7-.35 1.6H6.9l-.35-1.6-1.2-.7-1.55.5-1.1-1.9 1.2-1.1v-1.4l-1.2-1.1 1.1-1.9 1.55.5 1.2-.7z',
  ],
};
/** Search's icon above the files: a magnifier, as in its field. */
const SEARCH_ICON: FileIconType = { paths: ['M11.5 7a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0z', 'M10.4 10.4 13.75 13.75'] };
/** ‹ in the bar above Search: back to the view it was opened over. */
const BACK_ICON: FileIconType = { paths: ['M9.75 3.5 5.25 8l4.5 4.5'] };

// Whose each view is (0429): the workspace's (the files, a view of them a component adds), offered in the bar's menu; the
// person's (the Library, Devices), the same whichever workspace is open, offered beside the workspaces in the header's
// menu, and only while one is open (what they do goes into it).
const workspaceViews = computed(() => views.value.filter((v) => v.scope !== 'person'));
const yourViews = computed(() => (workspace.value.open ? views.value.filter((v) => v.scope === 'person') : []));

// The view shown (0429): one of yours where you chose one, kept for you in this browser, whichever workspace is open;
// else the workspace's view chosen for it, else its first. Kept by the workspace's id where it has one, as its name
// settles while it opens (a choice made then, ⇧⌘F's too, would be lost re-read for the name it settles on). Search is
// opened over either, and kept by workspace, as 0276 has it.
const VIEW_KEY = 'kuraa:sidebar-view';
const YOURS_KEY = 'kuraa:sidebar-yours';
const workspaceKey = () => workspace.value.id ?? workspace.value.name;
const storageKey = () => `${VIEW_KEY}:${workspaceKey()}`;
const searchKey = () => `${storageKey()}:search`;
/** What is typed in the search field (below). */
const query = ref('');
/** The workspace's view chosen for it (its key), and whether Search is open over the view shown. */
const chosen = ref<string | null>(null);
const inSearch = ref(false);
const readChosen = () => {
  const store = browserStorage().local;
  chosen.value = store.get(storageKey());
  // Search again where something is typed in it; with nothing typed (the page opened again), the view under it (0678).
  inSearch.value = store.get(searchKey()) === '1' && query.value.trim() !== '';
};
readChosen();
watch(workspaceKey, readChosen);
/** Your view shown, by its key: yours wherever you work. */
const yours = ref<string | null>(browserStorage().local.get(YOURS_KEY));
function keepYours(key: string | null) {
  yours.value = key;
  const store = browserStorage().local;
  if (key) store.set(YOURS_KEY, key);
  else store.remove(YOURS_KEY);
}
function keepSearch(on: boolean) {
  inSearch.value = on;
  const store = browserStorage().local;
  if (on) store.set(searchKey(), '1');
  else store.remove(searchKey());
}
const first = computed(() => (workspace.value.open ? workspaceViews.value[0] ?? null : null));
const yoursShown = computed(() => yourViews.value.find((v) => v.key === yours.value) ?? null);
/**
 * Search built in (0877, a parameter of the workspace's, 0878: a notes workspace's): its field on a line of its own
 * under the bar, above the files, as the notes app has one box over its notes; what it finds in the files' place while
 * something is typed, the files again once nothing is. No magnifier, no ‹: Search is not a view opened over another
 * there.
 */
const builtIn = computed(() => workspace.value.open && workspace.value.search === 'built-in' && !!search.value);
const searchShown = computed(() => (builtIn.value ? query.value.trim() !== '' : workspace.value.open && !!search.value && inSearch.value));
/** Search's view opened over another (0276), its field in the bar in the view's name's place. */
const overlay = computed(() => searchShown.value && !builtIn.value);
/** The view drawn: yours, else the workspace's chosen, else its first; under Search too, for coming back to. */
const shown = computed(() => {
  if (!workspace.value.open) return null;
  return yoursShown.value ?? workspaceViews.value.find((v) => v.key === chosen.value) ?? first.value;
});
function choose(key: string) {
  if (key === SEARCH) {
    keepSearch(true);
    return;
  }
  keepSearch(false);
  if (yourViews.value.some((v) => v.key === key)) {
    keepYours(key);
    return;
  }
  keepYours(null);
  chosen.value = key;
  browserStorage().local.set(storageKey(), key);
}
/** A workspace chosen in the header's menu, the open one too (0429): it is shown, leaving your view. */
function leaveYours() {
  keepYours(null);
}
/** Out of Search, back to the view it was opened over, with the focus in it where it was in the bar. */
function back() {
  const from = document.activeElement?.closest('.sidebar-bar');
  keepSearch(false);
  if (from) void nextTick(focusShown);
}
/**
 * The workspace's views, in the menu of the shown one's name in the bar (0232, 0429): the files first, then the others
 * of the workspace's, as components add them; the one shown checked. Yours are in the header's menu, beside the
 * workspaces.
 */
const viewMenu = computed(() => workspace.value.open && !yoursShown.value && workspaceViews.value.length > 1);
/**
 * The shown view's name a menu (0568, ▾ beside ＋ before): the workspace's views, where there are several, and then,
 * where the person may make a file, ＋'s (the core's: a file of another kind, a folder, what the views add).
 */
const placeMenu = computed(() => viewMenu.value || (workspace.value.open && !yoursShown.value && mayMake.value));
const placeTip = computed(() => (!mayMake.value ? S.views : viewMenu.value ? S.viewsAndNew : S.newMore));
const viewItems = (): WindowMenuItem[] => workspaceViews.value.map((v) => ({
  label: v.label,
  run: () => choose(v.key),
  checked: v.key === shown.value?.key,
  testid: `sidebar-view:${v.key}`,
}));
/** The views' menu open (0417: the window's), for its button's aria-expanded. */
const viewsOpen = ref(false);
async function openViews(e: MouseEvent) {
  if (mayMake.value) {
    nav.newMenu(e.currentTarget as HTMLElement, viewMenu.value ? viewItems() : undefined);
    return;
  }
  viewsOpen.value = true;
  await ctx.window.menu(e.currentTarget as HTMLElement, viewItems());
  viewsOpen.value = false;
}
/**
 * The header's menu (0429): the places, the core's workspaces and, apart below them, yours, the one shown checked. A
 * workspace chosen there is shown, the open one too, leaving yours.
 */
function openPlaces(e: MouseEvent) {
  const more = yourViews.value.map((v) => ({ label: v.label, run: () => choose(v.key), checked: v.key === yoursShown.value?.key, testid: `sidebar-view:${v.key}` }));
  // A host of one folder alone lists no workspaces: the folder first, as a place to go back to.
  const folder = !hasMenu.value && workspace.value.open && more.length
    ? [{ label: workspace.value.name, run: leaveYours, checked: !yoursShown.value, testid: 'sidebar-workspace' }]
    : [];
  // No Settings at its foot (0770): the gear beside the name is it.
  nav.workspaceMenu(e.currentTarget as HTMLElement, [...folder, ...more], { chosen: leaveYours, settings: false });
}
/** *Into ▾* above one of yours (0429): the workspaces alone, nothing to add, no Settings; one chosen is opened, and yours stays shown. */
function openInto(e: MouseEvent) {
  nav.workspaceMenu(e.currentTarget as HTMLElement, [], { workspacesOnly: true });
}
/** The header's name: the place shown, the workspace or one of yours. */
const placeName = computed(() => yoursShown.value?.label ?? workspace.value.name);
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

// The search field (0156, SearchBox.vue), at the top of Search's view, in the bar (0190), or on its own line above a
// notes workspace's files (0877): what is typed is the search's query; while there is any, what it finds is shown below
// it. What is typed is kept while another view is shown. (`query`, the field's words, is declared with the views above:
// whether Search is open again reads it.)
const box = useTemplateRef<InstanceType<typeof SearchBox>>('box');
/** The query the search last found nothing for; and the one Return was pressed on before the search had answered. */
let nothingFor: string | null = null;
let returned: string | null = null;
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
watch(query, () => {
  returned = null;
  tell(queryListeners);
});
/** Where `set` put the cursor, until the field is drawn with it. */
let settingCaret: number | null = null;
const field: SearchField = {
  query: () => query.value,
  workspaceId: () => workspace.value.id,
  onQuery: (fn) => {
    queryListeners.add(fn);
    return () => queryListeners.delete(fn);
  },
  focus: () => box.value?.focus(),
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
      box.value?.caretTo(at);
    });
  },
  caret: () => settingCaret ?? box.value?.caret() ?? query.value.length,
  found: (q, any) => {
    nothingFor = any ? null : q;
    if (returned !== q) return;
    returned = null;
    if (!any) void makeTyped();
  },
};
/** Whether Return in the field makes a document called what is typed (1108): built in, where one may be made. */
const makes = computed(() => builtIn.value && mayMake.value && !!nav.newNamed);
const boxSearch = computed(() => (makes.value ? { ...search.value!, placeholder: S.searchOrMake } : search.value!));
/** Return in the built-in field, with nothing found: a document of that title, as the notes app's box makes a note; the field emptied for the next. */
function enter() {
  if (!makes.value || !query.value.trim()) return;
  if (nothingFor === query.value) void makeTyped();
  else returned = query.value;
}
async function makeTyped() {
  const typed = query.value;
  if (makes.value && (await nav.newNamed!(typed)) && query.value === typed) query.value = '';
}
// What is found, below the field: once something is typed, or, for a search that says so (0217), at once.
const searching = computed(() => searchShown.value && (query.value.trim() !== '' || !!search.value?.empty));
const mountResults = (el: HTMLElement) => nav.mountSearch(el, field);
/** Search shown, the cursor in its field, what is there chosen: by its keys (⇧⌘F), or the magnifier; built in (0877), the cursor alone. */
function openSearch() {
  if (!builtIn.value) choose(SEARCH);
  void nextTick(() => {
    box.value?.focus();
    box.value?.select();
  });
}
// After the page is drawn again: the sidebar, put away (0168), is shown again for it first.
const stopAsked = nav.onSearchAsked(openSearch);
onBeforeUnmount(stopAsked);
/** Escape: what is typed cleared; with nothing typed, back to the view under Search (0190, 0276), or, built in (0877), to the files. */
function escape() {
  if (query.value) query.value = '';
  else if (builtIn.value) focusShown();
  else back();
}
/** ↓ in the field: the first result. */
function down(e: KeyboardEvent) {
  if (!searching.value) return;
  e.preventDefault();
  tell(downListeners);
}
// A file or folder (or several chosen together, 1118) dragged onto the header (the file tree's, or any other workspace file's drag in this page): to the
// top level. Taken through the context's file drags (0424), which are the page's: a drag from another window of the app,
// whose path would name a file of the workspace it came from (0136), is not one, and is not taken.
const header = useTemplateRef<HTMLElement>('header');
const over = ref(false);
let stopDrop = () => {};
onMounted(() => {
  stopDrop = ctx.files.dropTarget(header.value!, {
    over: (on) => (over.value = on),
    drop: ({ path, together }) => nav.move(path, '', together),
  });
});
onBeforeUnmount(() => stopDrop());

// Search with nothing typed is left as the sidebar is put away (0678): shown again, it is the view under it, not an
// empty field. Put away, the sidebar is styled out of sight, not taken down (a computer's: no width; a drawer: slid out
// of the window), so it watches itself go. (What is typed is kept while it is away, and Search with it.)
const surface = useTemplateRef<HTMLElement>('surface');
const watching: { disconnect(): void }[] = [];
function awayNow() {
  const el = surface.value;
  if (!el || !inSearch.value || query.value.trim()) return;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.right <= 0 || getComputedStyle(el).visibility === 'hidden') keepSearch(false);
}
onMounted(() => {
  const el = surface.value;
  if (!el) return;
  if (typeof ResizeObserver !== 'undefined') {
    const r = new ResizeObserver(awayNow);
    r.observe(el);
    watching.push(r);
  }
  if (typeof IntersectionObserver !== 'undefined') {
    const i = new IntersectionObserver(awayNow);
    i.observe(el);
    watching.push(i);
  }
});
onBeforeUnmount(() => watching.forEach((w) => w.disconnect()));
</script>

<template>
  <div ref="surface" class="sidebar-surface" data-testid="sidebar">
    <!-- The top line (0565): the place shown, the sidebar's heading (0156, 0429), the workspace's name or one of yours (the
         Library, Devices), and its menu: the places, the workspaces and yours apart below them (the workspace's views
         are in the bar's, 0232). On a Mac, after the window's own buttons, room left for them; the window is dragged by
         what in it is not a control (`data-tauri-drag-region`, nothing elsewhere). -->
    <div
      ref="header"
      :class="['sidebar-header', { 'sidebar-drop-target': over }]"
      :style="windowButtons ? { paddingLeft: `${windowButtons}px` } : undefined"
      data-tauri-drag-region="deep"
    >
      <div class="sidebar-title">
        <button type="button" class="sidebar-workspace-switcher" :title="placeName" aria-haspopup="menu" data-testid="workspace-switcher" @click="openPlaces">
          <span class="sidebar-workspace-name" data-testid="workspace-name">{{ placeName }}</span><span class="sidebar-caret" aria-hidden="true">▾</span>
        </button>
        <!-- Settings (0590), quiet, at the line's right, opened at You (0483); the menu's Settings… gone for it (0770). -->
        <button type="button" class="sidebar-settings" :title="S.settings" :aria-label="S.settings" data-testid="sidebar-settings" @click="nav.settings()"><FileIcon :icon="SETTINGS_ICON" /></button>
      </div>
    </div>
    <div class="sidebar-main">
      <!-- The bar above the view (0190), quiet: at a workspace's view, the files or another, peers (0276), the
           workspace's light and the view's name (0565; the light in the header before), the name a menu (0232, 0568):
           the workspace's other views, where it has some, and what ＋ makes besides a document (▾ beside ＋ before). At one of yours (0429), where what is done there goes: Into, the
           workspace's light and name, a menu of the workspaces. At Search, ‹ and its field, ‹ back to the view it was
           opened over. At its right (0565; in the header before, 0156): the workspace's panels' buttons, the magnifier
           (Search), ＋. -->
      <div v-if="shown || workspace.open" class="sidebar-bar" data-testid="sidebar-bar">
        <template v-if="!overlay && yoursShown">
          <span class="sidebar-into" data-testid="sidebar-into">
            <span class="sidebar-into-word">{{ S.into }}</span>
            <ConnectionLight :info="connection" @trouble="nav.syncTrouble()" />
            <button v-if="hasMenu" type="button" class="sidebar-bar-views" :title="S.intoTip(workspace.name)" aria-haspopup="menu" data-testid="sidebar-into-switcher" @click="openInto">
              <span class="sidebar-bar-title" data-testid="sidebar-into-name">{{ workspace.name }}</span><span class="sidebar-caret" aria-hidden="true">▾</span>
            </button>
            <span v-else class="sidebar-bar-title" :title="S.intoTip(workspace.name)" data-testid="sidebar-into-name">{{ workspace.name }}</span>
          </span>
          <span class="sidebar-bar-gap" />
        </template>
        <template v-else-if="!overlay">
          <span class="sidebar-bar-place">
            <ConnectionLight v-if="workspace.open" :info="connection" @trouble="nav.syncTrouble()" />
            <template v-if="shown">
              <button v-if="placeMenu" type="button" class="sidebar-bar-views" :title="placeTip" aria-haspopup="menu" :aria-expanded="viewsOpen || newOpen" data-testid="sidebar-views" @click="openViews">
                <span class="sidebar-bar-title" data-testid="sidebar-bar-title">{{ shown.label }}</span><span class="sidebar-caret" aria-hidden="true">▾</span>
              </button>
              <span v-else class="sidebar-bar-title" data-testid="sidebar-bar-title">{{ shown.label }}</span>
            </template>
          </span>
          <span class="sidebar-bar-gap" />
        </template>
        <template v-else>
          <!-- The workspace's light kept in sight while searching (0565), where it is beside the view's name. -->
          <ConnectionLight v-if="workspace.open" :info="connection" @trouble="nav.syncTrouble()" />
          <button type="button" class="sidebar-bar-button sidebar-back" :title="backTip" :aria-label="backTip" data-testid="sidebar-back" @click="back"><FileIcon :icon="BACK_ICON" /></button>
          <!-- Search's field (0156): the magnifier, the placeholder, ⇧⌘F while empty, × once something is typed. -->
          <SearchBox v-if="search" ref="box" v-model="query" :ctx="ctx" :search="search" @escape="escape" @down="down" />
        </template>
        <template v-if="workspace.open">
          <!-- The workspace's panels that have an icon, as buttons. -->
          <button
            v-for="b in buttons"
            :key="`${b.feature}:${b.id}`"
            type="button"
            class="sidebar-bar-button"
            :title="b.keys ? `${b.label} (${ctx.keyLabel(b.keys)})` : b.label"
            :aria-label="b.label"
            :data-testid="`${b.id}-button`"
            @click="nav.askPanel(b.feature, b.id)"
          ><FileIcon :icon="b.icon" /></button>
        </template>
        <button
          v-if="search && !searchShown && !builtIn"
          type="button"
          class="sidebar-bar-button"
          :title="searchTip"
          :aria-label="search!.placeholder"
          :aria-keyshortcuts="search!.keys ? ctx.keyLabel(search!.keys) : undefined"
          data-testid="sidebar-search"
          @click="openSearch"
        ><FileIcon :icon="SEARCH_ICON" /></button>
        <!-- ＋, a new document at once (0097), quiet; right-clicked, its menu (0156), which is at the view's name too (0568:
             ▾ beside ＋ before). Not where you may not make a file (0508). -->
        <button
          v-if="workspace.open && mayMake"
          type="button"
          class="sidebar-new-main"
          :title="S.newDocumentIn(newIn.slice(newIn.lastIndexOf('/') + 1), ctx.keyLabel(nav.newDocumentKeys()))"
          :aria-label="S.newDocument"
          data-testid="new-menu"
          @click="nav.newDocument()"
          @contextmenu.prevent="nav.newMenu($event.currentTarget as HTMLElement)"
        ><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M8 3v10M3 8h10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg></button>
      </div>
      <!-- The workspace not all here yet (a copy waiting for its history, 0846): said plainly under its name, with what it
           waits for, until it has come (shell.surfaces 2.7); how far it has come, a bar with its words, where that is
           known (2.8, 0927). -->
      <div v-if="workspace.open && connection.waiting" class="sidebar-waiting" role="status" data-testid="workspace-waiting">
        <svg class="sidebar-waiting-turn" viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M2.8 6.6A5.4 5.4 0 0 1 12.6 5.2M13.2 9.4a5.4 5.4 0 0 1-9.8 1.4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" /><path d="M12.8 2.4v2.9H9.9M3.2 13.6v-2.9h2.9" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" /></svg>
        <span class="sidebar-waiting-words">
          <span class="sidebar-waiting-heading">{{ connection.waiting.heading }}</span>
          <span v-if="connection.waiting.bar" class="sidebar-waiting-progress" data-testid="workspace-progress">
            <span
              class="sidebar-waiting-bar"
              role="progressbar"
              aria-valuemin="0"
              aria-valuemax="100"
              :aria-valuenow="Math.round(connection.waiting.bar.part * 100)"
              :aria-valuetext="connection.waiting.bar.words"
            ><span class="sidebar-waiting-fill" :style="{ width: `${connection.waiting.bar.part * 100}%` }" /></span>
            <span class="sidebar-waiting-amount" data-testid="workspace-progress-words">{{ connection.waiting.bar.words }}</span>
          </span>
          <span class="sidebar-waiting-line" data-testid="workspace-waiting-line">{{ connection.waiting.line }}</span>
        </span>
      </div>
      <!-- Search built in (0877, 0878): its field on its own line above the files. -->
      <div v-if="builtIn" class="sidebar-search-line" data-testid="sidebar-search-line">
        <SearchBox ref="box" v-model="query" :ctx="ctx" :search="boxSearch" @escape="escape" @down="down" @enter="enter" />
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
    <!-- Its foot (0565, 0190): at its right, the sidebar put away; the core's button that brings it back at the window's
         lower left. None where the core has it in the window's row (a core of 0514 to 0564). -->
    <div v-if="!rowButton" class="sidebar-foot">
      <button
        type="button"
        class="sidebar-foot-button"
        :title="hideTip"
        :aria-label="S.hide"
        :aria-keyshortcuts="ctx.keyLabel(nav.navigationKeys())"
        data-testid="sidebar-hide"
        @click="nav.hideNavigation()"
      ><FileIcon :icon="SIDEBAR_ICON" /></button>
    </div>
  </div>
</template>
