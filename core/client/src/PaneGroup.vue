<script setup lang="ts">
// One of the main area's panes (0178, App.vue's): where the layout places it, its tabs along its top (in the window's
// row while it is the only one and has several, with its Back, Forward and ⋯: 0514, 0564), and what its tab shown shows (a document, drawn by the surface that opens it: 0423 §3, `shell.document-surface`, Kuraa's
// editor first; a past version in its place, a file shown as it is, a folder in a component's view, a component's
// page). Without a surface in use that opens it (the editor off), it says so (NoDocumentSurface). Around a document, what is the shell's: the crumbs, the ⋯ button, the access, link and conflicts bars, the
// layer over it (the Outline) and the pane's foot. What it reads and does is the app's, given as one `app`.
import { computed, onBeforeUnmount, ref } from 'vue';
import type { CommitInfo, FileAccess, HostApi, OutsideLinkView, TreeFile, WorkspaceInfo } from './api.js';
import type { DocumentType, ShownType } from '@kuraa-writer/kernel';
import type { OpenDocument, OpenIn } from '@kuraa-writer/page-kit';
import { NO_PLATFORM } from '@kuraa-writer/platform-kit';
import type { Json } from '@kuraa-writer/feature-kit';
import type { FeatureHost } from './featureHost.js';
import type { Crumb } from './folderViews.js';
import { APP_KEYS, keyLabel } from './keys.js';
import { initialOf, inkOn } from './monogram.js';
import type * as L from './layout.js';
import type { PaneDrops } from './paneDrops.js';
import type { Pane } from './panes.js';
import type { Settings } from './settings.js';
import type { Shell } from './shell.js';
import { S } from './strings.js';
import type { ShownTab } from './TabStrip.vue';
import type { WrittenAhead } from './writingAhead.js';
import ErrorBanner from './ErrorBanner.vue';
import DocumentCrumbs from './DocumentCrumbs.vue';
import { EDITOR_PLUGINS } from '@kuraa-writer/editor/contract';
import { contributedTo } from './pointsInUse.js';
import FeatureMount from '@kuraa-writer/feature-ui/FeatureMount.vue';
import FeaturePanel from './FeaturePanel.vue';
import AccessBar from './AccessBar.vue';
import LinkBar from './LinkBar.vue';
import NoDocumentSurface from './NoDocumentSurface.vue';
import TabStrip from './TabStrip.vue';
import OthersHere from './OthersHere.vue';
import OpenElsewhere from './OpenElsewhere.vue';
import ShownVersion from './ShownVersion.vue';

type Mount = (el: HTMLElement) => () => void;

/** A pane as App.vue draws it: its tab shown, and what of it is known (its `paneViews`). */
export interface PaneView {
  id: string;
  tab: L.Tab | null;
  path: string | null;
  type: DocumentType | undefined;
  shown: ShownType | undefined;
  shownMount: Mount | null;
  /** The past version of it shown in its place (1167). */
  shownVersion: CommitInfo | null;
  /** Its document drawn by the surface that opens it (0423 §3), given its tab's frame; null where it shows none. */
  documentMount: Mount | null;
  /** What its document's drawing is kept by: another, drawn anew. */
  documentKey: string;
  /** No surface in use opens its document (0423 §2: the editor off), once the host has said which are. */
  noSurface: boolean;
  /** A past version shown in its document's place, drawn by its surface (`DocumentSurface.version`); null where none does. */
  versionMount: Mount | null;
  versionKey: string;
  pane: Pane;
  /** Its document is shown in the Source view. */
  source: boolean;
  active: boolean;
  known: boolean;
  mismatch: boolean;
  hostVersion: number | undefined;
  crumbs: Crumb[];
  back: boolean;
  forward: boolean;
  folderMount: Mount | null;
  pageMount: Mount | null;
  access: FileAccess | null;
  tabsShown: boolean;
}

/** What a pane reads of the app, and does to it. */
export interface PaneGroupApp {
  readonly ready: boolean;
  readonly editingSettings: boolean;
  readonly api: HostApi;
  readonly settings: Settings;
  readonly workspace: WorkspaceInfo | null;
  readonly shell: Shell;
  readonly shownDrawn: ReadonlyMap<string, number>;
  readonly docMenu: { anchor: HTMLElement } | null;
  /** The formatting bar over the text (0396): shown. */
  readonly formatBar: boolean;
  readonly features: FeatureHost['features']['value'];
  readonly overPanels: FeatureHost['overPanels']['value'];
  readonly footPanels: FeatureHost['footPanels']['value'];
  readonly path: string | null;
  /** The open document as panels follow it: when it was last written, edits not yet at the host. */
  readonly openSync: { path: string; writtenAt: string | null; unsynced: number } | null;
  readonly drops: PaneDrops;
  /** One pane seen at a time (0343: too narrow for two side by side). */
  readonly narrow: boolean;
  /** Who else has the open document open, where the active pane's top band says it (1000 C2: a phone's width); else none. */
  readonly othersHere: readonly { name: string; color: string }[];
  fh: Pick<FeatureHost, 'menuItems' | 'closePanel'>;
  paneStyle: (group: string) => Record<string, string | undefined>;
  activateGroup: (group: string) => void;
  shownTabs: (group: string) => ShownTab[];
  showTab: (group: string, tab: string) => void;
  closeTab: (group: string, tab: string) => void;
  tabMenu: (group: string, tab: string, at: { x: number; y: number }) => void;
  /** A pane split right or down (0489: the strip's button, ⌥ for down). */
  splitPane: (side: 'right' | 'down', group?: string) => void;
  /** A pane's menu (0489: its grip pressed), at a place. */
  paneMenu: (group: string, at: { x: number; y: number }) => void;
  /** A new document in a new tab of this pane (0343, 0352: the tabs' ＋). */
  newTab: (group: string) => void;
  /** A document chosen to open in a new tab of `group` (＋ held). */
  pickTab: (group: string) => void;
  /** The other pane shown, in this one's place (0343). */
  bodyRef: (group: string) => (el: unknown) => void;
  /** What is written in a pane's document before its editor is there (writingAhead.ts), or null. */
  aheadIn: (group: string) => WrittenAhead | null;
  closePane: (group: string) => void;
  goTab: (dir: -1 | 1, group?: string) => void;
  folderScrolled: (group: string, e: Event) => void;
  showFolder: (folder: string) => boolean;
  /** A step of the way back from a document clicked (0167, 0574): the document it names opened, else its folder shown. */
  followCrumb: (c: Crumb) => void;
  openDocMenu: (e: MouseEvent) => void;
  /** Settings › You opened (0565: whose window this is, pressed). */
  showYou: () => void;
  showNotKept: (commit: string) => void;
  /** Whether a pane's file may not be changed by this person. */
  readOnlyIn: (group: string) => boolean;
  /** A pane's file as it is now again, its past version put away; the active pane's restored (1167). */
  backToNow: (group: string) => void;
  restoreVersion: () => void;
  linkOf: (p: string | null | undefined) => OutsideLinkView | null;
  linkAct: (p: string, what: 'take-over' | 'unlink' | 'update') => Promise<void>;
  showPage: (feature: string, page: string, arg: Json, o?: { keep?: boolean; in?: OpenIn }) => boolean;
  fileAt: (p: string | null) => TreeFile | null;
  /**
   * The command of a type's format that goes to the next conflict (1000 M3: its editor module's `menu`, `when:
   * 'conflicts'`), with its keys as they are now ('' for none); null where its editor has none.
   */
  conflictsCommand: (type: string) => { id: string; label: string; keys: string } | null;
  /** A pane's open document (0423 §3: `OpenDocument`), once its surface has said it is open. */
  documentOf: (group: string) => OpenDocument | null;
  /** Goes up as a pane's document changes: what follows it is told. */
  documentTick: (group: string) => number;
  /** A pane's document's view, while it is open and ready: what goes over it is drawn then. */
  documentView: (group: string) => unknown;
  /** Settings › Components opened at the editor (0423 §2: a document's tab with none in use). */
  editorSettings: () => void;
}

const props = defineProps<{
  v: PaneView;
  /** How many panes there are. */
  count: number;
  app: PaneGroupApp;
  /** Its Back, Forward, tabs and ⋯ drawn in the window's row instead (0514, 0564: the only pane, with several tabs). */
  inRow?: boolean;
  /** Its Back and Forward always drawn, greyed where there is nowhere to go (0564: the only pane, in its top band). */
  steady?: boolean;
  /** At the panes' top left, under the window's row there (0564): its top band clear of it (`--row-over`). */
  corner?: boolean;
  /** At a phone's width, the drawer put away (0994): its top band clear of the button at the top left that opens it. */
  navCorner?: boolean;
  /** At the window's top with no row over it (0564): dragged by what in its top band is not a control. */
  windowTop?: boolean;
  /** Whose window this is, where several people are signed in (0479), at its top right in ⋯'s place (0565, 0568: the top right pane). */
  person?: { name: string; color: string } | null;
}>();

// What its panels are given of its document, made once (0831 R5): its changes read in each panel, not in the pane's
// drawing, which a keystroke would otherwise draw again, its panels with it.
const documentTick = () => props.app.documentTick(props.v.id);
const openDocument = () => props.app.documentOf(props.v.id);
/** The bar over its conflicts: its format's way to the next (1000 M3), where it has one. */
const conflictsGo = computed(() => (props.v.type ? props.app.conflictsCommand(props.v.type.id) : null));
/** A file shown as it is: no document to follow. */
const noTick = () => 0;
const noDocument = () => null;
/** Its document as panels follow it (when last written, edits not yet at the host): it changes as it is typed in too. */
const openSync = () => props.app.openSync;
/** Its document's view is open and ready: what goes over it is drawn then. */
const viewReady = computed(() => !!props.app.documentView(props.v.id));

/** What is written in its document before it is there (1036): its field has the focus as it comes. */
const ahead = computed(() => props.app.aheadIn(props.v.id));
/** A component in use marks the margin: a phone's text leaves it room (1121), a document still being made too. */
const marginKept = computed(() => contributedTo(props.app.features, EDITOR_PLUGINS).some(({ value }) => value.marksMargin === true));
/** As it is in the page: a ref's function is called before that, when it cannot have the focus yet. */
const vTakeFocus = { mounted: (el: HTMLElement) => el.focus({ preventScroll: true }) };

/** Its document's menu at its top right (⋯, or the monogram in its place): a document shown, its tabs not in the row. */
const docMenuHere = computed(() => !props.v.pane.viewing && !props.inRow);

/**
 * Its document scrolled from its top (0853), by path: what floats over the top (Back and Forward, the crumbs, the ⋯)
 * then has a band of its own, as the text goes under it. Only a scroller that scrolls up and down tells (a table or a
 * block of code scrolls sideways on its own).
 */
const topScrolledAt = ref<string | null>(null);
function topScrolled(e: Event) {
  const el = e.target;
  if (!(el instanceof HTMLElement) || el.scrollHeight <= el.clientHeight + 1) return;
  topScrolledAt.value = el.scrollTop > 4 ? props.v.path : null;
}

/** Its grip made to drag the pane by (0489), while it is drawn. */
let gripDown: (() => void) | null = null;
let gripAt: HTMLElement | null = null;
function gripRef(el: unknown) {
  const e = el instanceof HTMLElement ? el : null;
  if (e === gripAt) return;
  gripDown?.();
  gripDown = null;
  gripAt = e;
  if (e) gripDown = props.app.drops.grip(e, () => props.v.id);
}
onBeforeUnmount(() => gripDown?.());
</script>

<template>
  <section
    :class="['pane-group', { active: v.active, alone: count === 1, 'tabs-shown': v.tabsShown && !inRow, 'under-row': corner, 'nav-corner': navCorner, 'window-top': windowTop }]"
    :style="app.paneStyle(v.id)"
    data-testid="pane"
    :data-group="v.id"
    :data-active="v.active || undefined"
    :data-shown="v.path ?? (v.tab?.kind === 'folder' ? v.tab.folder : '')"
    @pointerdown.capture="app.activateGroup(v.id)"
    @focusin="app.activateGroup(v.id)"
  >
    <TabStrip
      v-if="!inRow"
      v-show="v.tabsShown"
      :data-tauri-drag-region="windowTop ? 'deep' : undefined"
      :group="v.id"
      :tabs="app.shownTabs(v.id)"
      :shown="v.tab?.id ?? null"
      :active="v.active"
      :drops="app.drops"
      :beside="count < 2"
      :narrow="app.narrow"
      @show="(t) => app.showTab(v.id, t)"
      @close="(t) => app.closeTab(v.id, t)"
      @menu="(t, at) => app.tabMenu(v.id, t, at)"
      @beside="(down) => app.splitPane(down ? 'down' : 'right', v.id)"
      @add="app.newTab(v.id)"
      @pick="app.pickTab(v.id)"
    />
    <div :ref="app.bodyRef(v.id)" class="pane-body">
      <!-- Whose window this is (0479), at the page's top right (0565), in place of ⋯ (0568): their monogram in their
           colour; pressed, the document's menu, as ⋯ is; Settings › You where there is no document. -->
      <button
        v-if="person"
        type="button"
        class="window-person pane-person"
        :title="docMenuHere ? S.app.whoseWindowMenu(person.name) : S.app.whoseWindow(person.name)"
        :aria-label="docMenuHere ? S.app.whoseWindowMenu(person.name) : S.app.whoseWindow(person.name)"
        :aria-haspopup="docMenuHere ? 'menu' : undefined"
        :aria-expanded="docMenuHere ? v.active && !!app.docMenu : undefined"
        data-testid="window-person"
        @click="(e) => (docMenuHere ? app.openDocMenu(e) : app.showYou())"
      ><span class="window-monogram" :style="{ backgroundColor: person.color, color: inkOn(person.color) }" aria-hidden="true">{{ initialOf(person.name) }}</span></button>
      <!--
        With several panes (0192, 0489): at its top right, as it is pointed at, its grip (dragged, the pane moved; pressed,
        its menu) and its × (this one closed).
      -->
      <template v-if="count > 1">
        <button
          :ref="gripRef"
          type="button"
          class="pane-close pane-grip"
          :title="S.panes.gripTip"
          :aria-label="S.panes.grip"
          aria-haspopup="menu"
          data-testid="pane-grip"
          @click="(e) => { const b = (e.currentTarget as HTMLElement).getBoundingClientRect(); app.paneMenu(v.id, { x: b.left, y: b.bottom }); }"
        ><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><g fill="currentColor"><circle cx="5.5" cy="3.5" r="1.25" /><circle cx="10.5" cy="3.5" r="1.25" /><circle cx="5.5" cy="8" r="1.25" /><circle cx="10.5" cy="8" r="1.25" /><circle cx="5.5" cy="12.5" r="1.25" /><circle cx="10.5" cy="12.5" r="1.25" /></g></svg></button>
        <button
          type="button"
          class="pane-close"
          :title="S.panes.closePane"
          :aria-label="S.panes.closePane"
          data-testid="pane-close"
          @click="app.closePane(v.id)"
        >×</button>
      </template>
      <!-- Back and forward in its tab (0192), at its top left: the only pane's always (0564), greyed where there is nowhere
           to go and while a past version is shown; with several panes, while there is somewhere to go (in the window's row
           instead while it has the tabs, 0514). -->
      <nav v-if="!inRow && (steady || ((v.back || v.forward) && !v.pane.viewing))" class="pane-history" :aria-label="S.panes.history" :data-tauri-drag-region="windowTop ? 'deep' : undefined" data-testid="pane-history">
        <button type="button" :disabled="!v.back || !!v.pane.viewing" :title="`${S.panes.back} (${keyLabel(APP_KEYS.back)})`" :aria-label="S.panes.back" data-testid="pane-back" @click="app.goTab(-1, v.id)">
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M10 3.5 5.5 8l4.5 4.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" /></svg>
        </button>
        <button type="button" :disabled="!v.forward || !!v.pane.viewing" :title="`${S.panes.forward} (${keyLabel(APP_KEYS.forward)})`" :aria-label="S.panes.forward" data-testid="pane-forward" @click="app.goTab(1, v.id)">
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" /></svg>
        </button>
      </nav>
      <!-- A document still being made (1016): its title, where the document will be, and its text, typed from the start
           (1036); there until its editor has it, over it as it opens. -->
      <div v-if="ahead" :key="ahead.id" class="pane-making" :class="{ 'bar-to-come': app.formatBar, 'margin-kept': marginKept }" role="group" :aria-label="S.panes.making(ahead.title)" data-testid="pane-making">
        <div class="pane-making-page">
          <h1 class="pane-making-title">{{ ahead.title }}</h1>
          <textarea v-take-focus v-model="ahead.words" class="pane-making-text" rows="1" :aria-label="ahead.title" data-testid="pane-making-text" @compositionstart="ahead.composing = true" @compositionend="ahead.composing = false" />
        </div>
      </div>
      <!-- A folder, in a view of a component's (0096: a corkboard, an outline). -->
      <div v-if="v.tab?.kind === 'folder' && app.ready && v.folderMount" class="folder-view-pane" @scroll.capture="(e) => app.folderScrolled(v.id, e)">
        <!-- In a folder's text, the ⋯ menu of the document the cursor is in (1155). -->
        <button
          v-if="docMenuHere && !person && v.active && app.openSync"
          type="button"
          class="document-menu-button"
          :title="S.docMenu.title"
          :aria-label="S.docMenu.label"
          aria-haspopup="menu"
          :aria-expanded="!!app.docMenu"
          data-testid="document-menu-button"
          @click="app.openDocMenu"
        >⋯</button>
        <FeatureMount :key="v.tab.id + '|' + v.tab.view + '|' + v.tab.folder + '|' + (v.tab.paths?.join('\n') ?? '')" class="folder-view" testid="folder-view" :mount="v.folderMount" />
      </div>
      <!-- A page of a component's own (0179: an item of a reference library, whole). -->
      <div v-else-if="v.tab?.kind === 'page' && app.ready && v.pageMount" class="folder-view-pane" @scroll.capture="(e) => app.folderScrolled(v.id, e)">
        <FeatureMount :key="v.tab.id + '|' + v.tab.page + '|' + JSON.stringify(v.tab.arg)" class="folder-view" testid="feature-page" :mount="v.pageMount" />
      </div>
      <!-- Nothing open as the workspace opens, its files not come yet (0911: for a while on a slow line): said, not left blank. -->
      <div v-else-if="!v.tab && app.ready && !app.workspace && !app.editingSettings" class="pane-opening" role="status" data-testid="pane-opening">{{ S.panes.opening }}</div>
      <div v-else-if="!v.tab && app.ready && count > 1" class="empty pane-empty">{{ S.panes.empty }}</div>
      <!-- A file shown as it is (0198: a PDF), by its format's view. -->
      <div v-if="v.path && v.shownMount && !app.editingSettings" class="shown-file-pane">
        <!-- The way back to the set it is in, as a document's (0167). -->
        <DocumentCrumbs :crumbs="v.crumbs" :window-top="windowTop" @follow="app.followCrumb" />
        <!-- Its ⋯ menu, as a document's (0764): what to do with the file (Open in…, Delete…); its view's bar in the band
             under it, as a document's formatting bar is (the view puts it there: FormatViewContext.top). -->
        <button
          v-if="docMenuHere && !person"
          type="button"
          class="document-menu-button"
          :title="S.docMenu.title"
          :aria-label="S.docMenu.label"
          aria-haspopup="menu"
          :aria-expanded="v.active && !!app.docMenu"
          data-testid="document-menu-button"
          @click="app.openDocMenu"
        >⋯</button>
        <ShownVersion v-if="v.shownVersion" :commit="v.shownVersion" :may-restore="!app.readOnlyIn(v.id)" @back="app.backToNow(v.id)" @restore="app.restoreVersion" />
        <FeatureMount :key="`${app.api.baseUrl}|${v.path}|${v.shown?.id}|${v.shownVersion?.hash ?? ''}|${app.shownDrawn.get(v.path) ?? 0}`" class="shown-file" testid="shown-file" :mount="v.shownMount" />
        <!-- At its foot too, the panels that say they are shown beside a file (0254: reading a PDF aloud). -->
        <div v-if="v.active && app.footPanels.length" class="foot-panels">
          <FeaturePanel
            v-for="o in app.footPanels"
            :key="`${o.active.feature.id}:${o.panel.id}`"
            :active="o.active"
            :panel="o.panel"
            :path="app.path"
            :document-tick="noTick"
            :open="noDocument"
            :document="noDocument"
            :asks="o.asks"
            @close="(how) => app.fh.closePanel(o.active.feature.id, o.panel.id, how)"
          />
        </div>
      </div>
      <!-- A kind Kuraa does not open (0301): one button, to open it in this computer's own app (else download it). -->
      <OpenElsewhere v-else-if="v.path && !v.type && v.known" :api="app.api" :path="v.path" :opens-files="!!app.workspace?.opensFiles" :platform="app.shell.platform ?? NO_PLATFORM" />
      <!-- A file's tab before the file list has come (0853: as the app starts), what it is not known yet: said, not left
           blank. Tabs of files gone since are closed as the list comes. -->
      <div v-else-if="v.path && !v.type && !v.known && !app.editingSettings" class="pane-opening" role="status" data-testid="pane-opening">{{ S.panes.opening }}</div>
      <template v-if="v.mismatch && v.type">
        <ErrorBanner :error="S.app.versionMismatch(v.type.label)" />
        <details class="banner-details">
          <summary>{{ S.common.details }}</summary>
          {{ S.app.versionMismatchDetails(v.type.label, v.type.version, v.hostVersion ?? 0) }}
        </details>
      </template>
      <div v-if="v.path && v.type && !v.mismatch && !app.editingSettings" :class="['centre-stack', { 'top-scrolled': topScrolledAt === v.path }]" @scroll.capture="topScrolled">
        <!-- The way back to the set or the documents it is in, at its top left. -->
        <DocumentCrumbs v-if="!v.pane.viewing" :crumbs="v.crumbs" :window-top="windowTop" @follow="app.followCrumb" />
        <!-- Who else has it open, before its ⋯, at a phone's width (1000 C2). -->
        <OthersHere v-if="v.active && docMenuHere && app.othersHere.length" :others="app.othersHere" />
        <!-- The document's ⋯ menu: what to do with it (DocumentMenu); in the window's row while that has the tabs (0564);
             the monogram of whose window it is in its place where several are signed in (0568). -->
        <button
          v-if="docMenuHere && !person"
          type="button"
          class="document-menu-button"
          :title="S.docMenu.title"
          :aria-label="S.docMenu.label"
          aria-haspopup="menu"
          :aria-expanded="v.active && !!app.docMenu"
          data-testid="document-menu-button"
          @click="app.openDocMenu"
        >⋯</button>
        <!-- The formatting bar's place (0396): the pane's top band, over the editor, which puts its bar here. -->
        <div v-show="!v.pane.viewing" class="format-bar-place" :data-tauri-drag-region="windowTop ? 'deep' : undefined" />
        <div :style="{ display: v.pane.viewing ? 'none' : 'contents' }">
          <AccessBar v-if="v.access" :access="v.access" @show="app.showNotKept" />
          <LinkBar v-if="app.linkOf(v.path)" :link="app.linkOf(v.path)!" :act="(what) => app.linkAct(v.path!, what)" :show="(at, how) => app.showPage(at.feature, at.page, at.arg, { in: how })" />
          <!-- Conflicts kept in the text (0192): said over it while there are some, with the way to the next where its format has one (1000 M3). -->
          <div v-if="v.active && !v.source && (app.fileAt(v.path)?.conflicts ?? 0) > 0" class="conflicts-bar" role="status" data-testid="conflicts-bar">
            <span>{{ S.menu.conflicts(app.fileAt(v.path)!.conflicts!) }}</span>
            <button v-if="conflictsGo" type="button" :title="conflictsGo.keys ? `${conflictsGo.label} (${keyLabel(conflictsGo.keys)})` : conflictsGo.label" data-testid="conflict-next" @click="app.documentOf(v.id)?.command(conflictsGo.id)">{{ S.menu.nextConflict }}</button>
          </div>
          <!-- The document, drawn by the surface that opens it (0423 §3), given its tab's frame; over it, features' panels (the Outline: 0089), the active pane's, over the rich view only. -->
          <div class="document-surface">
            <template v-if="v.active && viewReady && !v.source && !v.type.lines">
              <FeaturePanel
                v-for="o in app.overPanels"
                :key="`${o.active.feature.id}:${o.panel.id}`"
                :active="o.active"
                :panel="o.panel"
                :path="app.path"
                :document-tick="documentTick"
                :open="openDocument"
                :document="openSync"
                :asks="o.asks"
                @close="(how) => app.fh.closePanel(o.active.feature.id, o.panel.id, how)"
              />
            </template>
            <NoDocumentSurface v-if="v.noSurface" :text="S.app.noEditor(v.type.label)" :api="app.api" :path="v.path" :opens-files="!!app.workspace?.opensFiles" :platform="app.shell.platform ?? NO_PLATFORM" @settings="app.editorSettings" />
            <FeatureMount v-else-if="v.documentMount" :key="v.documentKey" class="document-mount" :mount="v.documentMount" />
          </div>
          <!-- At the page's foot (0120): a count, a status: the active pane's. -->
          <div v-if="v.active && app.footPanels.length" class="foot-panels">
            <FeaturePanel
              v-for="o in app.footPanels"
              :key="`${o.active.feature.id}:${o.panel.id}`"
              :active="o.active"
              :panel="o.panel"
              :path="app.path"
              :document-tick="documentTick"
              :open="openDocument"
              :document="openSync"
              :asks="o.asks"
              @close="(how) => app.fh.closePanel(o.active.feature.id, o.panel.id, how)"
            />
          </div>
        </div>
        <template v-if="v.pane.viewing">
          <!-- A past version in the document's place, drawn by its surface (0423 §5: read-only views are the editor's). -->
          <FeatureMount v-if="v.versionMount" :key="v.versionKey" class="document-mount" :mount="v.versionMount" />
          <NoDocumentSurface v-else :text="S.app.noEditorVersion" :api="app.api" :path="v.path" :opens-files="!!app.workspace?.opensFiles" :platform="app.shell.platform ?? NO_PLATFORM" @settings="app.editorSettings" />
        </template>
      </div>
    </div>
  </section>
</template>
