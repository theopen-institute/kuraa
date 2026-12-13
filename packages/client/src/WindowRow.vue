<script setup lang="ts">
// The window's row (0514), drawn only where it holds something (0564, 0565). Beside navigation, over the centre column
// (`beside`): while the only pane has several tabs, its Back, Forward, tabs and document's ⋯, and whose window this is
// after it where several people are signed in (0479); room for the window's buttons first where navigation is put away
// on a Mac's window. Along the window's top, whole: at a phone's width with the window's buttons over the page (0294), or
// a Mac's window with no navigation, room for the buttons and what waits for the person (an update). `short`: the room
// for the window's buttons and the button that brings navigation back, over the panes' top left corner, navigation put
// away, no tabs (0706: on every platform).
// Navigation's column otherwise runs to the window's top, its top line leaving room for the window's buttons (0565).
// The window is dragged by what in the row is not a control, and double-clicked to zoom (Tauri's
// `data-tauri-drag-region`, where the window has its title bar over the page; elsewhere the attribute does nothing).
import { APP_KEYS, keyLabel } from './keys.js';
import { initialOf, inkOn } from './monogram.js';
import type { PaneGroupApp, PaneView } from './PaneGroup.vue';
import { S } from './strings.js';
import TabStrip from './TabStrip.vue';

defineProps<{
  /** Room for the window's buttons at its left (its title bar over the page, not full screen). */
  buttons: boolean;
  /** Beside navigation, over the centre column alone. */
  beside?: boolean;
  /** Over the panes' top left corner alone (0565): the room for the window's buttons, the button that shows navigation. */
  short?: boolean;
  /** The button that brings navigation back (0706), after the window's buttons' room: navigation put away. */
  show: boolean;
  /** What waits for the person (0514: an update), in a word and a tooltip; pressed, said again. */
  waiting: { label: string; title: string } | null;
  /** The only pane, where its Back, Forward and tabs are the row's. */
  pane: PaneView | null;
  /** Its document's ⋯ (0564), where it shows one: whether its menu is open. */
  menu: { open: boolean } | null;
  /** Whose window this is, where several people are signed in (0479), in ⋯'s place (0565, 0568). */
  person: { name: string; color: string } | null;
  app: PaneGroupApp;
}>();
const emit = defineEmits<{ waiting: []; menu: [e: MouseEvent]; person: []; show: [] }>();
/** Its tooltip: what it does, and its keys (⌘\\). */
const showTip = `${S.app.showNavigation} (${keyLabel(APP_KEYS.navigation)})`;
</script>

<template>
  <div :class="['window-row', { 'window-row-short': short }]" data-tauri-drag-region="deep" data-testid="window-row">
    <div v-if="!beside" class="window-row-start" data-tauri-drag-region="deep">
      <span v-if="buttons" class="window-row-buttons" aria-hidden="true" />
      <!-- Navigation put away (0706): the button that brings it back, where navigation's own was, at its top line's left. -->
      <button
        v-if="show"
        type="button"
        class="window-row-button window-row-show"
        :title="showTip"
        :aria-label="S.app.showNavigation"
        :aria-keyshortcuts="keyLabel(APP_KEYS.navigation)"
        data-testid="show-navigation"
        @click="emit('show')"
      ><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><rect x="1.75" y="2.75" width="12.5" height="10.5" rx="2" fill="none" stroke="currentColor" stroke-width="1.3" /><path d="M6 3v10" stroke="currentColor" stroke-width="1.3" /></svg></button>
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
    </div>
    <div v-if="!short" class="window-row-main" data-tauri-drag-region="deep">
      <span v-if="beside && buttons" class="window-row-buttons" aria-hidden="true" />
      <!-- Navigation put away (0706): the button that brings it back, where navigation's own was, at its top line's left. -->
      <button
        v-if="beside && show"
        type="button"
        class="window-row-button window-row-show"
        :title="showTip"
        :aria-label="S.app.showNavigation"
        :aria-keyshortcuts="keyLabel(APP_KEYS.navigation)"
        data-testid="show-navigation"
        @click="emit('show')"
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
      <!-- Its document's ⋯ menu (DocumentMenu), at the row's right while the tabs are here (0564); the monogram of whose
           window it is in its place where several are signed in (0568). -->
      <button
        v-if="menu && !person"
        type="button"
        class="window-row-button window-row-menu"
        :title="S.docMenu.title"
        :aria-label="S.docMenu.label"
        aria-haspopup="menu"
        :aria-expanded="menu.open"
        data-testid="document-menu-button"
        @click="(e) => emit('menu', e)"
      ><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><g fill="currentColor"><circle cx="3.5" cy="8" r="1.25" /><circle cx="8" cy="8" r="1.25" /><circle cx="12.5" cy="8" r="1.25" /></g></svg></button>
      <!-- Whose window this is (0479), in ⋯'s place (0568): their monogram in their colour; pressed, the document's menu
           as ⋯ is, Settings › You where there is none. -->
      <button
        v-if="person"
        type="button"
        class="window-person"
        :title="menu ? S.app.whoseWindowMenu(person.name) : S.app.whoseWindow(person.name)"
        :aria-label="menu ? S.app.whoseWindowMenu(person.name) : S.app.whoseWindow(person.name)"
        :aria-haspopup="menu ? 'menu' : undefined"
        :aria-expanded="menu ? menu.open : undefined"
        data-testid="window-person"
        @click="(e) => (menu ? emit('menu', e) : emit('person'))"
      ><span class="window-monogram" :style="{ backgroundColor: person.color, color: inkOn(person.color) }" aria-hidden="true">{{ initialOf(person.name) }}</span></button>
    </div>
  </div>
</template>
