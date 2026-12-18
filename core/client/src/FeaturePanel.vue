<script setup lang="ts">
// A surface placed as a panel (0082; 0417 §2, step 4d), drawn by its feature into the panel's body: beside the
// document, with a head (its name, and closing it) that is the client's, as every side panel's is; or, `over`, over
// the document's top left, all of it the feature's (0089); or, a `dialog`, in a window over the whole page, modal, its
// frame the client's and all in it the feature's (0092); or, the `inspector`, in a column of its own at the right
// edge, headed as a side panel is (0210). What the panel is told of the open document (it changed, another was
// opened) goes to whoever its surface asked to be told; each time it is asked for, to whoever listens for that.
import { computed, inject, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue';
import type { DocumentVersion, OpenDocument, SurfaceNarrow, WindowClosing } from '@kuraa-writer/page-kit';
import type { ActiveFeature } from './features.js';
import { ONE_PANE_QUERY } from './navColumn.js';
import { sheetSwipe } from './sheetSwipe.js';
import { dialogsOpen } from './focus.js';
import { narrowQuery, type PanelFrame, type SurfacePanel } from './surfaces.js';
import { S } from './strings.js';
import { useDialog, useReturnFocus } from './vue.js';
import { WORKSPACE_KEYS } from './workspaceKeys.js';
import FeatureMount from '@kuraa-writer/feature-ui/FeatureMount.vue';

const props = defineProps<{
  active: ActiveFeature;
  panel: SurfacePanel;
  /** The open document, if any. */
  path: string | null;
  /** Goes up whenever the open document, or the feature's state in it, changes: read here, not in whoever draws the panel. */
  documentTick: () => number;
  /** The open document, as its surface gave it to the shell (0423 §3: `OpenDocument`), once it is open. */
  open: () => OpenDocument | null;
  /** A version of it is shown in its place (0317): no view, no header, until it goes. */
  versionShown?: boolean;
  /** The open document as the client follows it (when last written, edits not yet at the host): read here, as the tick is. */
  document: () => { path: string; writtenAt: string | null; unsynced: number } | null;
  /** Goes up each time the panel is asked for (its keys, a menu, `window.open`). */
  asks: number;
  /** The version of the open document shown in its place (its id), if one is (0317). */
  shownVersion?: string | null;
  /** Show a version of the open document in its place, or the document again (0317). */
  showVersion?: (version: DocumentVersion | null) => void;
  /** A surface's narrow form, where this is a surface placed as a panel (0417 §2): its frame's look on a small screen. */
  narrow?: SurfaceNarrow | null;
}>();
/** Closed, and how (a surface is told: 0417 §2): Escape, a press around a dialog, or its own ×. */
const emit = defineEmits<{ close: [how?: WindowClosing] }>();

const root = useTemplateRef<HTMLElement>('root');
useReturnFocus(root);
// A sheet, below 900px (0294): drawn down by its head, closed (0345).
const head = useTemplateRef<HTMLElement>('head');
let stopSwipe: (() => void) | null = null;
onMounted(() => {
  if (!root.value || !head.value) return;
  const sheet = matchMedia(ONE_PANE_QUERY);
  stopSwipe = sheetSwipe(root.value, head.value, { enabled: () => sheet.matches, close: () => emit('close') });
});
onBeforeUnmount(() => stopSwipe?.());

// A dialog (0092): the focus kept in it; Escape and a click outside close it, unless it is held open.
const held = ref(false);
// A surface's narrow form (0417 §2), while the window is as narrow as it is for: its frame's class, which its look and
// what is inside it follow.
const narrowNow = ref(false);
let stopNarrow: (() => void) | null = null;
watch(() => props.narrow, (form) => {
  stopNarrow?.();
  stopNarrow = null;
  if (!form || typeof matchMedia !== 'function') {
    narrowNow.value = false;
    return;
  }
  const q = matchMedia(narrowQuery(form));
  const changed = () => (narrowNow.value = q.matches);
  changed();
  q.addEventListener('change', changed);
  stopNarrow = () => q.removeEventListener('change', changed);
}, { immediate: true });
onBeforeUnmount(() => stopNarrow?.());
const dialog = useTemplateRef<HTMLDialogElement>('dialog');
const tryClose = (how: WindowClosing) => {
  if (!held.value) emit('close', how);
};
useDialog(dialog, () => tryClose('escape'));
/**
 * A workspace's key (⌘1–⌘9) in a dialog alone over the page, Go to file's (0902: the tester's "you cannot do
 * command-something to open a workspace with this bar open"): that workspace opened, and the dialog closed as a click
 * outside it closes it; not while it is held open, nor where something in it took the key for itself, nor with another
 * dialog over it or under it (the page's keys wait for those).
 */
const workspaceKeys = inject(WORKSPACE_KEYS, null);
function workspaceKey(e: KeyboardEvent) {
  if (e.defaultPrevented || held.value || dialogsOpen() !== 1 || !workspaceKeys?.onKey(e)) return;
  emit('close', 'away');
}

const listeners = new Set<() => void>();
const askers = new Set<() => void>();
const tell = (set: Set<() => void>, what: string) => {
  for (const fn of [...set]) {
    try {
      fn();
    } catch (e) {
      console.error(`[kuraa] the feature ${props.active.feature.id}'s panel failed on ${what}`, e);
    }
  }
};
watch(() => [props.path, props.documentTick(), props.document()?.writtenAt, props.document()?.unsynced, props.shownVersion], () => tell(listeners, 'a change'));
watch(() => props.asks, () => tell(askers, 'being asked for'));
let first: ReturnType<typeof setTimeout> | undefined;
onBeforeUnmount(() => clearTimeout(first));

// A new context (and drawing) only for another panel: the document changing is told, not redrawn.
const mount = computed(() => {
  const { panel } = props;
  const shown = () => (props.versionShown ? null : props.open());
  const ctx: PanelFrame = {
    path: () => props.path,
    view: () => shown()?.view() ?? null,
    state: () => props.open()?.state(props.active.feature.id) ?? null,
    open: shown,
    document: () => {
      const d = props.document();
      return props.path && d?.path === props.path ? { ...d } : null;
    },
    onDocument: (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    onAsk: (fn) => {
      askers.add(fn);
      return () => askers.delete(fn);
    },
    close: () => emit('close', 'done'),
    header: () => shown()?.header() ?? null,
    holdOpen: (hold) => {
      held.value = hold;
    },
    showVersion: (version) => props.showVersion?.(version),
    shownVersion: () => props.shownVersion ?? null,
  };
  return (el: HTMLElement) => {
    const down = panel.mount(el, ctx);
    // Opened by being asked for: told so once it is drawn.
    clearTimeout(first);
    first = setTimeout(() => tell(askers, 'being asked for'));
    return () => {
      listeners.clear();
      askers.clear();
      down();
    };
  };
});
</script>

<template>
  <FeatureMount v-if="panel.place === 'over'" :key="`${active.feature.id}:${panel.id}`" class="feature-over" :testid="`feature-over-${active.feature.id}-${panel.id}`" :mount="mount" />
  <FeatureMount v-else-if="panel.place === 'foot'" :key="`${active.feature.id}:${panel.id}`" class="feature-foot" :testid="`feature-foot-${active.feature.id}-${panel.id}`" :mount="mount" />
  <dialog v-else-if="panel.place === 'dialog'" ref="dialog" :class="['modal-backdrop', narrow && narrowNow ? `surface-narrow-${narrow}` : null]" :aria-label="panel.label" @mousedown.self="tryClose('away')" @keydown="workspaceKey">
    <div :class="['modal', 'feature-dialog', { 'surface-frame': !!narrow }]" :data-testid="`feature-dialog-${active.feature.id}-${panel.id}`">
      <FeatureMount :key="`${active.feature.id}:${panel.id}`" class="feature-dialog-body" :mount="mount" />
    </div>
  </dialog>
  <aside v-else ref="root" :class="['pane', 'pane-right', 'feature-panel', panel.place === 'inspector' ? 'edge-panel' : 'side-panel']" :aria-label="panel.label" :data-testid="`feature-panel-${active.feature.id}-${panel.id}`" @keydown.esc="(e: KeyboardEvent) => { if (!e.defaultPrevented) emit('close', 'escape'); }">
    <div ref="head" class="pane-header" data-testid="panel-head">
      <span>{{ panel.label }}</span>
      <div class="pane-header-actions">
        <button type="button" :title="S.features.closePanel(panel.label)" :aria-label="S.features.closePanel(panel.label)" @click="emit('close', 'done')">×</button>
      </div>
    </div>
    <FeatureMount :key="`${active.feature.id}:${panel.id}`" class="feature-panel-body" :mount="mount" />
  </aside>
</template>
