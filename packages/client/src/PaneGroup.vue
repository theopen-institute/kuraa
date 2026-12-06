<script setup lang="ts">
// One of the main area's panes (0178, App.vue's): where the layout places it, its tabs along its top, and what its tab
// shown shows (a document's live editor, a past version in its place, a file shown as it is, a folder in a
// component's view, a component's page). What it reads and does is the app's, given as one `app`.
import type { CommitInfo, FileAccess, HostApi, OutsideLinkView, TreeFile, WorkspaceInfo } from './api.js';
import type { DocumentType, ShownType } from '@kuraa-writer/kernel';
import type { FormatEditor } from '@kuraa-writer/editor-kit';
import type { OpenIn } from '@kuraa-writer/feature-kit/client';
import { NO_PLATFORM } from '@kuraa-writer/feature-kit/platform';
import type { Json } from '@kuraa-writer/feature-kit';
import type { CarriedEdits, Place } from './Editor.vue';
import type { FeatureHost } from './featureHost.js';
import { APP_KEYS, keyLabel } from './keys.js';
import type * as L from './layout.js';
import type { PaneDrops } from './paneDrops.js';
import type { Pane } from './panes.js';
import type { Settings } from './settings.js';
import type { Shell } from './shell.js';
import { S } from './strings.js';
import type { ShownTab } from './TabStrip.vue';
import type { EditorStatus } from './types.js';
import Editor from './Editor.vue';
import ErrorBanner from './ErrorBanner.vue';
import FeatureMount from './FeatureMount.vue';
import FeaturePanel from './FeaturePanel.vue';
import AccessBar from './AccessBar.vue';
import LinkBar from './LinkBar.vue';
import PastVersion from './PastVersion.vue';
import TabStrip from './TabStrip.vue';
import OpenElsewhere from './OpenElsewhere.vue';

type Mount = (el: HTMLElement) => () => void;

/** A pane as App.vue draws it: its tab shown, and what of it is known (its `paneViews`). */
export interface PaneView {
  id: string;
  tab: L.Tab | null;
  path: string | null;
  type: DocumentType | undefined;
  shown: ShownType | undefined;
  shownMount: Mount | null;
  pane: Pane;
  active: boolean;
  known: boolean;
  mismatch: boolean;
  hostVersion: number | undefined;
  crumbs: { path: string; name: string }[];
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
  readonly shownDrawn: Map<string, number>;
  readonly docMenu: { anchor: HTMLElement } | null;
  readonly conflictJump: string | null;
  readonly textFocus: string | null;
  /** The formatting bar over the text, on a computer (0396): shown. */
  readonly formatBar: boolean;
  readonly drafts: Set<string>;
  readonly carriedEdits: { path: string; edits: CarriedEdits } | null;
  readonly features: FeatureHost['features']['value'];
  readonly overPanels: FeatureHost['overPanels']['value'];
  readonly footPanels: FeatureHost['footPanels']['value'];
  readonly path: string | null;
  readonly editor: InstanceType<typeof Editor> | null;
  readonly openDocument: { path: string; writtenAt: string | null; unsynced: number } | null;
  readonly pastFeatures: ReturnType<FeatureHost['pastEditors']>;
  readonly drops: PaneDrops;
  /** One pane seen at a time (0343: too narrow for two side by side). */
  readonly narrow: boolean;
  fh: Pick<FeatureHost, 'editorCommands' | 'menuItems' | 'messages' | 'closePanel' | 'known' | 'citing'>;
  paneStyle: (group: string) => Record<string, string | undefined>;
  activateGroup: (group: string) => void;
  shownTabs: (group: string) => ShownTab[];
  showTab: (group: string, tab: string) => void;
  closeTab: (group: string, tab: string) => void;
  tabMenu: (group: string, tab: string, at: { x: number; y: number }) => void;
  toggleBeside: () => void;
  /** A new document in a new tab of this pane (0343, 0352: the tabs' ＋). */
  newTab: (group: string) => void;
  /** A document chosen to open in a new tab of `group` (＋ held). */
  pickTab: (group: string) => void;
  /** The other pane shown, in this one's place (0343). */
  otherPane: (group: string) => void;
  bodyRef: (group: string) => (el: unknown) => void;
  closePane: (group: string) => void;
  goTab: (dir: -1 | 1, group?: string) => void;
  folderScrolled: (group: string, e: Event) => void;
  showFolder: (folder: string) => boolean;
  openDocMenu: (e: MouseEvent) => void;
  showNotKept: (commit: string) => void;
  linkOf: (p: string | null | undefined) => OutsideLinkView | null;
  linkAct: (p: string, what: 'take-over' | 'unlink' | 'update') => Promise<void>;
  showPage: (feature: string, page: string, arg: Json, o?: { keep?: boolean; in?: OpenIn }) => boolean;
  fileAt: (p: string | null) => TreeFile | null;
  editorRef: (group: string) => (c: unknown) => void;
  editorFor: (typeId: string) => FormatEditor | undefined;
  readOnlyIn: (group: string) => boolean;
  placeOf: (tab: L.Tab | null, active: boolean) => Place | null;
  keepPlace: (key: string, place: { editor: Place }) => void;
  placeKey: (tab: string, t: L.TabTarget) => string;
  jumped: () => void;
  textFocused: () => void;
  setStatus: (pane: Pane, s: EditorStatus | null) => void;
  setLiveTitle: (p: string, t: string | null) => void;
  setLiveIcon: (p: string, icon: string | null) => void;
  setLiveConflicts: (p: string, n: number) => void;
  treeSoon: () => void;
  followGone: (from: string, to: string | null) => void;
  carry: (to: string, edits: CarriedEdits) => void;
  carryTaken: () => void;
  openLink: (href: string, from: string | null) => void;
  openFile: (p: string) => void;
  toolsChanged: () => void;
  committed: () => void;
  outsideConflict: (savedAs: string, group: string) => void;
  paneText: (group: string) => string | null;
  view: (commit: CommitInfo | null, group: string) => void;
  restoreVersion: () => void;
}

defineProps<{
  v: PaneView;
  /** How many panes there are. */
  count: number;
  app: PaneGroupApp;
}>();
</script>

<template>
  <section
    :class="['pane-group', { active: v.active, alone: count === 1 }]"
    :style="app.paneStyle(v.id)"
    data-testid="pane"
    :data-group="v.id"
    :data-active="v.active || undefined"
    :data-shown="v.path ?? (v.tab?.kind === 'folder' ? v.tab.folder : '')"
    @pointerdown.capture="app.activateGroup(v.id)"
    @focusin="app.activateGroup(v.id)"
  >
    <TabStrip
      v-show="v.tabsShown"
      :group="v.id"
      :tabs="app.shownTabs(v.id)"
      :shown="v.tab?.id ?? null"
      :active="v.active"
      :drops="app.drops"
      :beside="count < 2"
      :narrow="app.narrow"
      :others="count > 1"
      @show="(t) => app.showTab(v.id, t)"
      @close="(t) => app.closeTab(v.id, t)"
      @menu="(t, at) => app.tabMenu(v.id, t, at)"
      @beside="app.toggleBeside"
      @add="app.newTab(v.id)"
      @pick="app.pickTab(v.id)"
      @other="app.otherPane(v.id)"
    />
    <div :ref="app.bodyRef(v.id)" class="pane-body">
      <!-- With two panes (0192): this one closed, at its top right, as it is pointed at (⌘' closes the one not worked in). -->
      <button
        v-if="count > 1"
        type="button"
        class="pane-close"
        :title="S.panes.closePane"
        :aria-label="S.panes.closePane"
        data-testid="pane-close"
        @click="app.closePane(v.id)"
      >×</button>
      <!-- Back and forward in its tab (0192), at its top left, while there is somewhere to go. -->
      <nav v-if="(v.back || v.forward) && !v.pane.viewing" class="pane-history" :aria-label="S.panes.history" data-testid="pane-history">
        <button type="button" :disabled="!v.back" :title="`${S.panes.back} (${keyLabel(APP_KEYS.back)})`" :aria-label="S.panes.back" data-testid="pane-back" @click="app.goTab(-1, v.id)">‹</button>
        <button type="button" :disabled="!v.forward" :title="`${S.panes.forward} (${keyLabel(APP_KEYS.forward)})`" :aria-label="S.panes.forward" data-testid="pane-forward" @click="app.goTab(1, v.id)">›</button>
      </nav>
      <!-- Where a drop would land: this pane, or a new one at its side. -->
      <div v-if="app.drops.zone.value?.group === v.id" :class="['drop-zone', app.drops.zone.value.side]" data-testid="drop-zone" />
      <!-- A folder, in a view of a component's (0096: a corkboard, an outline). -->
      <div v-if="v.tab?.kind === 'folder' && app.ready && v.folderMount" class="folder-view-pane" @scroll.capture="(e) => app.folderScrolled(v.id, e)">
        <FeatureMount :key="v.tab.id + '|' + v.tab.view + '|' + v.tab.folder + '|' + (v.tab.paths?.join('\n') ?? '')" class="folder-view" testid="folder-view" :mount="v.folderMount" />
      </div>
      <!-- A page of a component's own (0179: an item of a reference library, whole). -->
      <div v-else-if="v.tab?.kind === 'page' && app.ready && v.pageMount" class="folder-view-pane" @scroll.capture="(e) => app.folderScrolled(v.id, e)">
        <FeatureMount :key="v.tab.id + '|' + v.tab.page + '|' + JSON.stringify(v.tab.arg)" class="folder-view" testid="feature-page" :mount="v.pageMount" />
      </div>
      <div v-else-if="!v.tab && app.ready && count > 1" class="empty pane-empty">{{ S.panes.empty }}</div>
      <!-- A file shown as it is (0198: a PDF), by its format's view. -->
      <div v-if="v.path && v.shownMount && !app.editingSettings" class="shown-file-pane">
        <FeatureMount :key="`${app.api.baseUrl}|${v.path}|${v.shown?.id}|${app.shownDrawn.get(v.path) ?? 0}`" class="shown-file" testid="shown-file" :mount="v.shownMount" />
        <!-- At its foot too, the panels that say they are shown beside a file (0254: reading a PDF aloud). -->
        <div v-if="v.active && app.footPanels.length" class="foot-panels">
          <FeaturePanel
            v-for="o in app.footPanels"
            :key="`${o.active.feature.id}:${o.panel.id}`"
            :active="o.active"
            :panel="o.panel"
            :path="app.path"
            :document-tick="0"
            :view="() => null"
            :state="() => null"
            :document="null"
            :asks="o.asks"
            :header-spec="null"
            @close="(how) => app.fh.closePanel(o.active.feature.id, o.panel.id, how)"
          />
        </div>
      </div>
      <!-- A kind Kuraa does not open (0301): one button, to open it in this computer's own app (else download it). -->
      <OpenElsewhere v-else-if="v.path && !v.type && v.known" :api="app.api" :path="v.path" :opens-files="!!app.workspace?.opensFiles" :platform="app.shell.platform ?? NO_PLATFORM" />
      <template v-if="v.mismatch && v.type">
        <ErrorBanner :error="S.app.versionMismatch(v.type.label)" />
        <details class="banner-details">
          <summary>{{ S.common.details }}</summary>
          {{ S.app.versionMismatchDetails(v.type.label, v.type.version, v.hostVersion ?? 0) }}
        </details>
      </template>
      <div v-if="v.path && v.type && !v.mismatch && !app.editingSettings" class="centre-stack">
        <!-- The way back to the set it is in (0167), at its top left. -->
        <nav v-if="!v.pane.viewing && v.crumbs.length" class="document-crumbs" :aria-label="S.app.documentCrumbs" data-testid="document-crumbs">
          <template v-for="(c, i) in v.crumbs" :key="c.path">
            <span v-if="i" class="document-crumb-sep" aria-hidden="true">›</span>
            <button type="button" class="document-crumb" :data-testid="`document-crumb:${c.path}`" @click="app.showFolder(c.path)">{{ c.name }}</button>
          </template>
        </nav>
        <!-- The document's ⋯ menu: what to do with it (DocumentMenu). -->
        <button
          v-if="!v.pane.viewing"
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
        <div v-show="!v.pane.viewing" class="format-bar-place" />
        <div :style="{ display: v.pane.viewing ? 'none' : 'contents' }">
          <AccessBar v-if="v.access" :access="v.access" @show="app.showNotKept" />
          <LinkBar v-if="app.linkOf(v.path)" :link="app.linkOf(v.path)!" :act="(what) => app.linkAct(v.path!, what)" :show="(at, how) => app.showPage(at.feature, at.page, at.arg, { in: how })" />
          <!-- Conflicts kept in the text (0192): said over it while there are some, with the way to the next. -->
          <div v-if="v.active && !v.pane.showSource && (app.fileAt(v.path)?.conflicts ?? 0) > 0" class="conflicts-bar" role="status" data-testid="conflicts-bar">
            <span>{{ S.menu.conflicts(app.fileAt(v.path)!.conflicts!) }}</span>
            <button type="button" :title="`${S.menu.nextConflictTitle} (F8)`" data-testid="conflict-next" @click="app.editor?.command('nextConflict')">{{ S.menu.nextConflict }}</button>
          </div>
          <Editor
            :ref="app.editorRef(v.id)"
            :key="`${app.api.baseUrl}|${v.path}|${v.type.id}`"
            :api="app.api"
            :settings="app.settings"
            :path="v.path"
            :type="v.type"
            :show-source="v.pane.showSource"
            :format-bar="app.formatBar"
            :run="app.workspace?.run ?? null"
            :format-editor="app.editorFor(v.type.id)"
            :read-only="app.readOnlyIn(v.id)"
            :features="app.features"
            :citing="app.fh.citing.value"
            :features-known="app.fh.known.value"
            :feature-commands="app.fh.editorCommands.value"
            :feature-items="app.fh.menuItems"
            :spelling="app.shell.platform?.get('spelling') ?? undefined"
            :active="v.active"
            :place="app.placeOf(v.tab, v.active)"
            :tab="v.tab?.id ?? null"
            @place="(p, at, tab) => tab && app.keepPlace(app.placeKey(tab, { kind: 'file', path: at }), { editor: p })"
            :jump-to-conflict="v.active && app.conflictJump === v.path"
            @jumped="app.jumped()"
            :focus-text="v.active && app.textFocus === v.path"
            :draft="app.drafts.has(v.path)"
            :carried="app.carriedEdits?.path === v.path ? app.carriedEdits.edits : null"
            @text-focused="app.textFocused()"
            @status="(s) => app.setStatus(v.pane, s)"
            @title="(t) => app.setLiveTitle(v.path!, t)"
            @icon="(i) => app.setLiveIcon(v.path!, i)"
            @conflicts="(n) => app.setLiveConflicts(v.path!, n)"
            @files-changed="app.treeSoon()"
            @gone="(to) => app.followGone(v.path!, to)"
            @carry="(to, edits) => app.carry(to, edits)"
            @carry-taken="app.carryTaken()"
            @open-link="(href) => app.openLink(href, v.path)"
            @open-file="(p) => app.openFile(p)"
            @tools-changed="app.toolsChanged()"
            @committed="app.committed()"
            @outside-conflict="(s) => app.outsideConflict(s, v.id)"
            @feature-message="(f, m, p) => app.fh.messages.emit(f, m, p)"
          >
            <!-- Features' panels over the open document (the Outline: 0089): the active pane's. -->
            <template #over>
              <template v-if="v.active">
                <FeaturePanel
                  v-for="o in app.overPanels"
                  :key="`${o.active.feature.id}:${o.panel.id}`"
                  :active="o.active"
                  :panel="o.panel"
                  :path="app.path"
                  :document-tick="(app.editor?.tick ?? 0) + (app.editor?.featureTick ?? 0)"
                  :view="() => app.editor?.view ?? null"
                  :state="() => app.editor?.featureState(o.active.feature.id) ?? null"
                  :document="app.openDocument"
                  :asks="o.asks"
                  :header-spec="app.editorFor(v.type.id)?.header ?? null"
                  @close="(how) => app.fh.closePanel(o.active.feature.id, o.panel.id, how)"
                />
              </template>
            </template>
          </Editor>
          <!-- At the page's foot (0120): a count, a status: the active pane's. -->
          <div v-if="v.active && app.footPanels.length" class="foot-panels">
            <FeaturePanel
              v-for="o in app.footPanels"
              :key="`${o.active.feature.id}:${o.panel.id}`"
              :active="o.active"
              :panel="o.panel"
              :path="app.path"
              :document-tick="(app.editor?.tick ?? 0) + (app.editor?.featureTick ?? 0)"
              :view="() => app.editor?.view ?? null"
              :state="() => app.editor?.featureState(o.active.feature.id) ?? null"
              :document="app.openDocument"
              :asks="o.asks"
              :header-spec="app.editorFor(v.type.id)?.header ?? null"
              @close="(how) => app.fh.closePanel(o.active.feature.id, o.panel.id, how)"
            />
          </div>
        </div>
        <PastVersion
          v-if="v.pane.viewing"
          :key="v.pane.viewing.outside ?? v.pane.viewing.commit?.hash"
          :commit="v.pane.viewing.commit"
          :outside="v.pane.viewing.outside"
          :start-comparing="v.pane.viewing.compare"
          :text="v.pane.viewing.text"
          :type="v.type"
          :path="v.pane.viewing.commit?.path || v.path"
          :format-editor="app.editorFor(v.type.id)"
          :now="() => app.paneText(v.id)"
          :can-restore="!app.readOnlyIn(v.id)"
          :extend="v.active ? app.pastFeatures : undefined"
          @back="app.view(null, v.id)"
          @restore="app.restoreVersion"
        />
      </div>
    </div>
  </section>
</template>
