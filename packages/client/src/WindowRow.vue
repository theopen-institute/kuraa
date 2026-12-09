<script setup lang="ts">
// The window's row (0514), along its top, while it has something to hold (0564). Over navigation's column: room for the
// window's buttons where its title bar is drawn over the page (a Mac's), then what waits for the person (an update), quiet
// and only while there is something, then the button that puts navigation away and shows it again. Over the panes, only
// while the only pane has several tabs: its Back and Forward, its tabs and its document's ⋯; with one tab they are the
// pane's own, in its top band, and the row is drawn `short`: its part over navigation's column alone, over the column's
// top (or, navigation put away, over the panes' top left corner), the page running to the window's top beside it.
// Who else has the document open is at the window's lower right (0564), and whose window it is at navigation's foot.
// The window is dragged by what in it is not a control, and double-clicked to zoom (Tauri's `data-tauri-drag-region`,
// where the window has its title bar over the page; elsewhere the attribute does nothing).
// Where the window's buttons are not in it (a browser, Windows and Linux, a Mac's full screen), the row is beside
// navigation, over the panes alone (`beside`): navigation's column runs to the window's top, with its own button that
// puts it away (0564); the row's button only shows it again, first, before Back and Forward.
import { computed } from 'vue';
import { APP_KEYS, keyLabel } from './keys.js';
import type { PaneGroupApp, PaneView } from './PaneGroup.vue';
import { S } from './strings.js';
import TabStrip from './TabStrip.vue';

const props = defineProps<{
  /** Room for the window's buttons at its left (its title bar over the page, not full screen). */
  buttons: boolean;
  /** Beside navigation, over the panes alone: no part over navigation's column. */
  beside?: boolean;
  /** Its part over navigation alone, over the column's top or the panes' corner (0564): nothing over the panes. */
  short?: boolean;
  /** Navigation's column, as wide as this (px), beside the row's part over it; null: none drawn beside it. */
  nav: number | null;
  /** The button that puts navigation away and shows it again, where the row has it: whether navigation is put away. */
  navButton: { hidden: boolean } | null;
  /** What waits for the person (0514: an update), in a word and a tooltip; pressed, said again. */
  waiting: { label: string; title: string } | null;
  /** The only pane, where its Back, Forward and tabs are the row's. */
  pane: PaneView | null;
  /** Its document's ⋯ (0564), where it shows one: whether its menu is open. */
  menu: { open: boolean } | null;
  app: PaneGroupApp;
}>();
const emit = defineEmits<{ navigation: [hidden: boolean]; waiting: []; menu: [e: MouseEvent] }>();

const navTip = computed(() => `${props.navButton?.hidden ? S.app.showNavigation : S.app.hideNavigation} (${keyLabel(APP_KEYS.navigation)})`);
</script>

<template>
  <div
    :class="['window-row', { 'window-row-nav': nav !== null, 'window-row-short': short }]"
    :style="nav !== null ? { '--row-nav': `${nav}px` } : undefined"
    data-tauri-drag-region="deep"
    data-testid="window-row"
  >
    <div v-if="!beside" class="window-row-start" data-tauri-drag-region="deep">
      <span v-if="buttons" class="window-row-buttons" aria-hidden="true" />
      <span class="window-row-waiting">
        <button
          v-if="waiting"
          type="button"
          class="window-row-sign"
          :title="waiting.title"
          data-testid="window-waiting"
          @click="emit('waiting')"
        >
          <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" stroke-width="1.3" /><path d="M8 4.75v5M5.75 7.75 8 10l2.25-2.25" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" /></svg>
          {{ waiting.label }}
        </button>
      </span>
      <button
        v-if="navButton"
        type="button"
        class="window-row-button"
        :title="navTip"
        :aria-label="navButton.hidden ? S.app.showNavigation : S.app.hideNavigation"
        :aria-keyshortcuts="keyLabel(APP_KEYS.navigation)"
        :aria-pressed="!navButton.hidden"
        :data-testid="navButton.hidden ? 'show-navigation' : 'hide-navigation'"
        @click="emit('navigation', !navButton.hidden)"
      ><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><rect x="1.75" y="2.75" width="12.5" height="10.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.3" /><path d="M6 3v10" stroke="currentColor" stroke-width="1.3" /></svg></button>
    </div>
    <div v-if="!short" class="window-row-main" data-tauri-drag-region="deep">
      <button
        v-if="beside && navButton"
        type="button"
        class="window-row-button"
        :title="navTip"
        :aria-label="navButton.hidden ? S.app.showNavigation : S.app.hideNavigation"
        :aria-keyshortcuts="keyLabel(APP_KEYS.navigation)"
        :aria-pressed="!navButton.hidden"
        :data-testid="navButton.hidden ? 'show-navigation' : 'hide-navigation'"
        @click="emit('navigation', !navButton.hidden)"
      ><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><rect x="1.75" y="2.75" width="12.5" height="10.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.3" /><path d="M6 3v10" stroke="currentColor" stroke-width="1.3" /></svg></button>
      <template v-if="pane">
        <!-- Back and forward in its tab (0192), always there, so its tabs keep their place: greyed where there is nowhere
             to go, and while a past version is shown. -->
        <nav class="window-row-history" :aria-label="S.panes.history" data-testid="pane-history">
          <button type="button" class="window-row-button" :disabled="!pane.back || !!pane.pane.viewing" :title="`${S.panes.back} (${keyLabel(APP_KEYS.back)})`" :aria-label="S.panes.back" data-testid="pane-back" @click="app.goTab(-1, pane.id)">
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M10 3.5 5.5 8l4.5 4.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" /></svg>
          </button>
          <button type="button" class="window-row-button" :disabled="!pane.forward || !!pane.pane.viewing" :title="`${S.panes.forward} (${keyLabel(APP_KEYS.forward)})`" :aria-label="S.panes.forward" data-testid="pane-forward" @click="app.goTab(1, pane.id)">
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" /></svg>
          </button>
        </nav>
        <!-- Its tabs (0178), shown where it has several: a pane's strip, drawn here; not a place to drag the window by. -->
        <TabStrip
          v-show="pane.tabsShown"
          class="window-row-tabs"
          data-tauri-drag-region="false"
          :group="pane.id"
          :tabs="app.shownTabs(pane.id)"
          :shown="pane.tab?.id ?? null"
          :active="pane.active"
          :drops="app.drops"
          :beside="true"
          :narrow="app.narrow"
          @show="(t) => app.showTab(pane!.id, t)"
          @close="(t) => app.closeTab(pane!.id, t)"
          @menu="(t, at) => app.tabMenu(pane!.id, t, at)"
          @beside="(down) => app.splitPane(down ? 'down' : 'right', pane!.id)"
          @add="app.newTab(pane!.id)"
          @pick="app.pickTab(pane!.id)"
        />
      </template>
      <span class="window-row-gap" />
      <!-- Its document's ⋯ menu (DocumentMenu), at the row's right while the tabs are here (0564). -->
      <button
        v-if="menu"
        type="button"
        class="window-row-button window-row-menu"
        :title="S.docMenu.title"
        :aria-label="S.docMenu.label"
        aria-haspopup="menu"
        :aria-expanded="menu.open"
        data-testid="document-menu-button"
        @click="(e) => emit('menu', e)"
      ><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><g fill="currentColor"><circle cx="3.5" cy="8" r="1.25" /><circle cx="8" cy="8" r="1.25" /><circle cx="12.5" cy="8" r="1.25" /></g></svg></button>
    </div>
  </div>
</template>
