<script setup lang="ts">
// A menu at the pointer, for right-clicks (or by a row, from the keyboard; or
// under a button): Reka UI's dropdown menu (0160), placed at a point and kept on
// the screen, its items reached by the arrow keys, Home and End, or by typing
// their first letters. Closed by choosing, pressing elsewhere, Escape, Tab,
// scrolling, or a drag starting (a long press held on, on a touch screen: the menu
// it opened gives way to the drag, 0309); not by focus going elsewhere on its own (a document's title taking it
// as it opens). Choosing, Escape or Tab gives focus back to what had it (the row it
// was opened on), before what was chosen runs.
import { computed, inject, onBeforeUnmount, onMounted, ref } from 'vue';
import { DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuRoot, DropdownMenuSeparator } from 'reka-ui';
import { keyLabel } from './keys.js';
import { pressSettled } from './longPress.js';
import { MENU_DRAWER, systemItem } from './webPlatform.js';

export interface ContextItem {
  label: string;
  run: () => void;
  danger?: boolean;
  testid?: string;
  /** A line before it: it starts a group of its own (an action after a list, say). */
  divided?: boolean;
  /** A component's item that makes something (0571: `FeatureMenuItem.makes`): a folder's menu lists them together. */
  makes?: boolean;
  /** A component's item that adds files from the device (0571: Import…): a folder's menu then has no Add files…. */
  addsFiles?: boolean;
  /** A component's item that makes a folder one of a kind, or an ordinary one again (0608: `FeatureMenuItem.folderKind`). */
  folderKind?: 'make' | 'unmake';
  /** Actions on what the item is, as icons at the right of its row. */
  icons?: ContextIcon[];
  /**
   * Checked or not (the open workspace, say): ✓ in a column of its own at the left,
   * which every item of the menu then has, so their words stay aligned.
   */
  checked?: boolean;
  /** Its keys (keys.ts), shown at its right: a workspace's (0394). */
  keys?: string;
  /** Shown, but not to be chosen now (0417: a feature's, `ctx.window.menu`). */
  disabled?: boolean;
  /** A colour (CSS) as a dot before its words (0417: a pen's colour); the System's menu shows its words alone. */
  swatch?: string;
  /** What it says when pointed at. */
  title?: string;
  /**
   * One of the system's own edits (0791: Cut, Copy, Paste in a text's menu): the System's menu draws its own item,
   * which the system does (`run` not called); this menu runs `run`.
   */
  edit?: 'cut' | 'copy' | 'paste';
  /**
   * Makes something new (0516: Add a workspace…): ＋ in the ✓ column, at the left of its words, and both in the accent
   * colour, as an action rather than one more of the things listed; not in italics, which say *not here* (0496). The
   * System's menu shows its words plain.
   */
  adds?: boolean;
  /**
   * Fetches things from elsewhere to choose among (0649: Workspaces on your other devices…, in a browser on a server
   * that has not had the list since it started): ↓ in the ✓ column, and both in the accent colour, as `adds` is: an
   * action, never read as one more of the things listed.
   */
  fetches?: boolean;
  /**
   * How what it is stands, as a small icon right after its words, saying what when pointed at (0480: the devices a
   * workspace is copied from, offline; 0562: `syncing`, turning, a workspace opening or copied here, and how far). Not
   * to be pressed: the item is.
   */
  status?: { icon: 'offline' | 'syncing'; label: string; testid?: string };
  /**
   * Not ready yet (0562: a workspace opening or being copied here): greyed as one not to be chosen is, yet it can be,
   * and is done once ready.
   */
  pending?: boolean;
  /**
   * How far what it is has come (0927: a workspace's first copy, waiting for its history): a thin bar under its words,
   * the part here of 0 to 1, with how much in words ("120 of 480 MB").
   */
  progress?: { part: number; words: string; testid?: string };
  /**
   * A line to read rather than choose (0461: your settings still arriving): its words wrapped to the width the other
   * items give the menu, in place of widening it to theirs; muted, a size down.
   */
  note?: boolean;
  /** Its words in grey italics (0496: a workspace of yours not on this device, downloaded when chosen). */
  muted?: boolean;
}

/** An action as an icon at the right of an item's row: what it does is its tooltip. */
export interface ContextIcon {
  /** What keeps a workspace from syncing (0377), as its light shows it (0662): a yellow dot with a "!" where syncing is delayed, a red one where it fails. */
  icon: 'sync-delayed' | 'sync-failing';
  label: string;
  run: () => void;
  testid?: string;
  /** Going on now: the icon turns. */
  busy?: boolean;
  /** A count beside it; none at 0. */
  count?: number;
  /** Something is wrong: drawn in the warning colour. */
  warn?: boolean;
}

const props = defineProps<{ x: number; y: number; items: ContextItem[] }>();
/** Closed: by a press elsewhere (`outside`, what was pressed), choosing, Escape, Tab or scrolling. */
const emit = defineEmits<{ close: [outside?: Event] }>();
/** Some item can be checked: every item has the check's column. */
const checks = computed(() => props.items.some((i) => i.checked !== undefined));

/** Where it opens: the point, for its placing (a virtual element, as Floating UI has them). */
const at = { getBoundingClientRect: () => new DOMRect(props.x, props.y, 0, 0) };
/** What had focus when it opened: it gets it back. */
const opener = document.activeElement as HTMLElement | null;
const giveBack = () => {
  // Not scrolled to it: a scroll closes what the item chosen opens (a code box, 0794), and the place has not moved.
  if (opener?.isConnected) opener.focus({ preventScroll: true });
};

/**
 * Drawn another way where a feature in use draws the page's menus (0369, step 4: the System pop-up menus, the
 * system's own): told which was chosen, it is done as here. Not one with icons on its rows, nor one with an icon turning
 * (0562), which only the page draws; the page's own where the other way fails. Opened by a long press on something that
 * can be dragged, once that press is no drag (1017: the system's takes the finger).
 */
const drawn = props.items.some((i) => i.icons?.length || i.status?.icon === 'syncing')
  ? null
  : (inject(MENU_DRAWER, null)?.({ at: { x: props.x, y: props.y }, items: props.items.flatMap((item, i) => [...(item.divided && i ? [null] : []), systemItem(String(i), { ...item, detail: item.progress?.words ?? item.status?.label })]) }, pressSettled()) ?? null);
const elsewhere = ref(!!drawn);
let gone = false;
onBeforeUnmount(() => (gone = true));
drawn?.then(
  (id) => {
    const item = id === null ? undefined : props.items[Number(id)];
    // Gone already with nothing chosen (a drag began): the focus is not this menu's to move.
    if (!item && gone) return;
    giveBack();
    emit('close');
    item?.run();
  },
  (e: unknown) => {
    console.error('[kuraa] the menu could not be drawn by the system: drawn here', e);
    elsewhere.value = false;
  },
);

function choose(e: Event, item: { run: () => void }) {
  // Closed here, not by the menu itself: focus first, then what was chosen.
  e.preventDefault();
  giveBack();
  emit('close');
  item.run();
}
/** Opened with its first item focused, ready for Enter. */
function focusFirst(e: Event) {
  e.preventDefault();
  (e.target as HTMLElement | null)?.querySelector<HTMLElement>('[role^="menuitem"]:not([data-disabled])')?.focus({ preventScroll: true });
}
function outside(e: CustomEvent<{ originalEvent: PointerEvent }>) {
  e.preventDefault();
  emit('close', e.detail.originalEvent);
}
function leave() {
  giveBack();
  emit('close');
}
/**
 * Escape closes it, here, not by the menu itself: reka-ui closes a menu only where nothing before it took the key, and a
 * note shown (NoticeToast) takes every Escape from outside its corner so as to stay. Taken here too, so the Escape that
 * closes a menu takes nothing else with it.
 */
function escaped(e: KeyboardEvent) {
  e.preventDefault();
  leave();
}

const close = () => emit('close');
/**
 * A finger put down elsewhere (0343): the menu closed at once, as a touch screen's menus are, and that touch nothing
 * more (a tap there is not a click on what it lands on, as a long press there opens what is there's own menu). Reka UI
 * would close it only on the click a tap ends with, so a long press elsewhere, which makes none, left it open.
 */
function touchedOutside(e: PointerEvent) {
  if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
  if (e.target instanceof Element && e.target.closest('.context-menu')) return;
  swallowTap(e);
  emit('close', e);
}
/**
 * A scroll of the person's elsewhere closes it (a wheel's or a trackpad's: a finger put down closes it by itself, and
 * the keys are the menu's); its own, where it is taller than its room (ArrowDown to a last item), does not, nor one the
 * page makes under it: the file list longer or shorter as files come, a document followed (1116).
 */
let wheeled = false;
const wheel = () => {
  wheeled = true;
};
function scrolled(e: Event) {
  if (!wheeled) return;
  if (e.target instanceof Element && e.target.closest('.context-menu')) return;
  close();
}
onMounted(() => {
  window.addEventListener('wheel', wheel, { capture: true, passive: true });
  window.addEventListener('scroll', scrolled, true);
  window.addEventListener('blur', close);
  window.addEventListener('resize', close);
  window.addEventListener('dragstart', close, true);
  window.addEventListener('pointerdown', touchedOutside, true);
});
onBeforeUnmount(() => {
  window.removeEventListener('wheel', wheel, true);
  window.removeEventListener('scroll', scrolled, true);
  window.removeEventListener('blur', close);
  window.removeEventListener('resize', close);
  window.removeEventListener('dragstart', close, true);
  window.removeEventListener('pointerdown', touchedOutside, true);
});
</script>

<script lang="ts">
/**
 * The click a touch that closed a menu ends with, if it ends with one (a tap; not a scroll, not a long press): turned
 * away, before anything hears it. Done with at the next touch, whatever this one became.
 */
function swallowTap(down: PointerEvent) {
  const view = (down.target as Node | null)?.ownerDocument?.defaultView ?? window;
  const click = (e: MouseEvent) => {
    e.preventDefault();
    e.stopImmediatePropagation();
    done();
  };
  const next = (e: PointerEvent) => {
    if (e !== down) done();
  };
  function done() {
    view.removeEventListener('click', click, true);
    view.removeEventListener('pointerdown', next, true);
  }
  view.addEventListener('click', click, true);
  view.addEventListener('pointerdown', next, true);
}
</script>

<template>
  <DropdownMenuRoot v-if="!elsewhere" :open="true" :modal="false" @update:open="(open) => open || close()">
    <DropdownMenuContent
      class="context-menu"
      data-testid="context-menu"
      :reference="at"
      side="bottom"
      align="start"
      :side-offset="0"
      :collision-padding="4"
      @open-auto-focus="focusFirst"
      @close-auto-focus.prevent
      @pointer-down-outside="outside"
      @focus-outside.prevent
      @escape-key-down="escaped"
      @keydown.tab.prevent="leave"
      @contextmenu.prevent
    >
      <template v-for="(item, i) in items" :key="`${i}:${item.label}`">
        <DropdownMenuSeparator v-if="item.divided" class="context-divider" />
        <div :class="item.icons?.length ? 'context-row' : 'context-item'">
          <DropdownMenuCheckboxItem
            v-if="item.checked !== undefined"
            as="button"
            type="button"
            :model-value="item.checked"
            :disabled="item.disabled"
            :class="{ danger: item.danger, adds: item.adds, muted: item.muted, pending: item.pending, progressing: !!item.progress }"
            :title="item.title"
            :data-testid="item.testid"
            @select="choose($event, item)"
          >
            <span class="context-check" aria-hidden="true">{{ item.checked ? '✓' : '' }}</span><span v-if="item.swatch" class="context-swatch" :style="{ backgroundColor: item.swatch }" aria-hidden="true" />{{ item.label }}<span v-if="item.status" :class="['context-status', { spinning: item.status.icon === 'syncing' }]" role="img" :title="item.status.label" :aria-label="item.status.label" :data-testid="item.status.testid"><svg v-if="item.status.icon === 'syncing'" viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M2.8 6.6A5.4 5.4 0 0 1 12.6 5.2M13.2 9.4a5.4 5.4 0 0 1-9.8 1.4" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" /><path d="M12.8 2.4v2.9H9.9M3.2 13.6v-2.9h2.9" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" /></svg><svg v-else viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M4.6 12.5h6.6a2.8 2.8 0 0 0 .5-5.55A3.9 3.9 0 0 0 4.3 6.4 3.05 3.05 0 0 0 4.6 12.5Z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" /><path d="M2.5 2.5l11 11" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" /></svg></span><span v-if="item.keys" class="context-keys" aria-hidden="true">{{ keyLabel(item.keys) }}</span><span v-if="item.progress" class="context-progress" :data-testid="item.progress.testid"><span class="context-progress-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="Math.round(item.progress.part * 100)" :aria-valuetext="item.progress.words"><span class="context-progress-fill" :style="{ width: `${item.progress.part * 100}%` }" /></span><span class="context-progress-words">{{ item.progress.words }}</span></span>
          </DropdownMenuCheckboxItem>
          <DropdownMenuItem v-else as="button" type="button" :disabled="item.disabled" :class="{ danger: item.danger, adds: item.adds, fetches: item.fetches, note: item.note, muted: item.muted, pending: item.pending, progressing: !!item.progress }" :title="item.title" :data-testid="item.testid" @select="choose($event, item)">
            <span v-if="checks || item.adds || item.fetches" class="context-check" aria-hidden="true">{{ item.adds ? '＋' : item.fetches ? '↓' : '' }}</span><span v-if="item.swatch" class="context-swatch" :style="{ backgroundColor: item.swatch }" aria-hidden="true" />{{ item.label }}<span v-if="item.status" :class="['context-status', { spinning: item.status.icon === 'syncing' }]" role="img" :title="item.status.label" :aria-label="item.status.label" :data-testid="item.status.testid"><svg v-if="item.status.icon === 'syncing'" viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M2.8 6.6A5.4 5.4 0 0 1 12.6 5.2M13.2 9.4a5.4 5.4 0 0 1-9.8 1.4" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" /><path d="M12.8 2.4v2.9H9.9M3.2 13.6v-2.9h2.9" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" /></svg><svg v-else viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M4.6 12.5h6.6a2.8 2.8 0 0 0 .5-5.55A3.9 3.9 0 0 0 4.3 6.4 3.05 3.05 0 0 0 4.6 12.5Z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" /><path d="M2.5 2.5l11 11" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" /></svg></span><span v-if="item.keys" class="context-keys" aria-hidden="true">{{ keyLabel(item.keys) }}</span><span v-if="item.progress" class="context-progress" :data-testid="item.progress.testid"><span class="context-progress-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="Math.round(item.progress.part * 100)" :aria-valuetext="item.progress.words"><span class="context-progress-fill" :style="{ width: `${item.progress.part * 100}%` }" /></span><span class="context-progress-words">{{ item.progress.words }}</span></span>
          </DropdownMenuItem>
          <DropdownMenuItem
            v-for="icon in item.icons ?? []"
            :key="icon.icon"
            as="button"
            type="button"
            :class="['context-icon', icon.icon, { spinning: icon.busy, warn: icon.warn }]"
            :title="icon.label"
            :aria-label="icon.label"
            :text-value="icon.label"
            :data-testid="icon.testid"
            @select="choose($event, icon)"
          >
            <svg viewBox="0 0 14 14" width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="7" fill="currentColor" /><path d="M7 3.4v4.4" stroke="var(--context-sync-ink)" stroke-width="1.8" stroke-linecap="round" /><circle cx="7" cy="10.3" r="1" fill="var(--context-sync-ink)" /></svg>
            <span v-if="icon.count" class="context-count">{{ icon.count }}</span>
          </DropdownMenuItem>
        </div>
      </template>
    </DropdownMenuContent>
  </DropdownMenuRoot>
</template>
