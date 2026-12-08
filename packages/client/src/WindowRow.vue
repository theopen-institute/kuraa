<script setup lang="ts">
// The window's row (0514), along its top, above navigation and the panes. Over navigation's column: room for the window's
// buttons where its title bar is drawn over the page (a Mac's), then what waits for the person (an update), quiet and
// only while there is something, then the button that puts navigation away and shows it again. Over the panes, while
// there is one: its Back and Forward and its tabs (where it has several), which are otherwise each pane's own. At the
// right, who else has the open document open, and whose window this is where several people are signed in (0479).
// The window is dragged by what in it is not a control, and double-clicked to zoom (Tauri's `data-tauri-drag-region`,
// where the window has its title bar over the page; elsewhere the attribute does nothing).
// Where the window's buttons are not in it (a browser, Windows and Linux, a Mac's full screen), the row is beside
// navigation, over the panes alone (`beside`): navigation's column runs to the window's top, the row's button that puts
// it away first, before Back and Forward, and what waits for the person at the right.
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
  /** Navigation's column, as wide as this (px), beside the row's part over it; null: none drawn beside it. */
  nav: number | null;
  /** The button that puts navigation away and shows it again, where the row has it: whether navigation is put away. */
  navButton: { hidden: boolean } | null;
  /** What waits for the person (0514: an update), in a word and a tooltip; pressed, said again. */
  waiting: { label: string; title: string } | null;
  /** The only pane, where its Back, Forward and tabs are the row's. */
  pane: PaneView | null;
  app: PaneGroupApp;
  /** Who else has the open document open. */
  others: { name: string; color: string }[];
  /** Whose window this is, where several people are signed in (0479). */
  person: { name: string; color: string } | null;
}>();
const emit = defineEmits<{ navigation: [hidden: boolean]; waiting: []; person: [] }>();

/** A name's monogram: its first letter. */
const initial = (name: string) => [...name.trim()][0]?.toUpperCase() ?? '?';
/** Dark or light letters, whichever reads on a colour (a person's, as `#rrggbb`; else light). */
function ink(color: string): string {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color.trim());
  if (!m) return '#fff';
  const [r, g, b] = m.slice(1).map((h) => {
    const c = parseInt(h, 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? '#1d1c1a' : '#fff';
}
const shownOthers = computed(() => props.others.slice(0, 4));
const navTip = computed(() => `${props.navButton?.hidden ? S.app.showNavigation : S.app.hideNavigation} (${keyLabel(APP_KEYS.navigation)})`);
</script>

<template>
  <div
    :class="['window-row', { 'window-row-nav': nav !== null }]"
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
    <div class="window-row-main" data-tauri-drag-region="deep">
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
      <button
        v-if="beside && waiting"
        type="button"
        class="window-row-sign"
        :title="waiting.title"
        data-testid="window-waiting"
        @click="emit('waiting')"
      >
        <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><circle cx="8" cy="8" r="6.25" fill="none" stroke="currentColor" stroke-width="1.3" /><path d="M8 4.75v5M5.75 7.75 8 10l2.25-2.25" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" /></svg>
        {{ waiting.label }}
      </button>
      <span v-if="shownOthers.length" class="window-row-others" role="img" :aria-label="S.app.hereNow(others.map((o) => o.name))" :title="S.app.hereNow(others.map((o) => o.name))" data-testid="window-others">
        <span v-for="(o, i) in shownOthers" :key="i" class="window-row-monogram" :style="{ background: o.color, color: ink(o.color) }">{{ initial(o.name) }}</span>
      </span>
      <template v-if="person">
        <span v-if="shownOthers.length" class="window-row-divider" aria-hidden="true" />
        <button type="button" class="window-row-person" :title="S.app.whoseWindow(person.name)" data-testid="window-person" @click="emit('person')">
          <span class="window-row-monogram" :style="{ background: person.color, color: ink(person.color) }" aria-hidden="true">{{ initial(person.name) }}</span>
          <span class="window-row-name">{{ person.name }}</span>
        </button>
      </template>
    </div>
  </div>
</template>
