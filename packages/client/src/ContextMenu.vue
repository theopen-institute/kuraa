<script setup lang="ts">
// A menu at the pointer, for right-clicks (or by a row, from the keyboard; or
// under a button): Reka UI's dropdown menu (0160), placed at a point and kept on
// the screen, its items reached by the arrow keys, Home and End, or by typing
// their first letters. Closed by choosing, pressing elsewhere, Escape, Tab,
// scrolling, or a drag starting (a long press held on, on a touch screen: the menu
// it opened gives way to the drag, 0309); not by focus going elsewhere on its own (a document's title taking it
// as it opens). Choosing, Escape or Tab gives focus back to what had it (the row it
// was opened on), before what was chosen runs.
import { computed, onBeforeUnmount, onMounted } from 'vue';
import { DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuRoot, DropdownMenuSeparator } from 'reka-ui';

export interface ContextItem {
  label: string;
  run: () => void;
  danger?: boolean;
  testid?: string;
  /** A line before it: it starts a group of its own (an action after a list, say). */
  divided?: boolean;
  /** Actions on what the item is, as icons at the right of its row. */
  icons?: ContextIcon[];
  /**
   * Checked or not (the open workspace, say): ✓ in a column of its own at the left,
   * which every item of the menu then has, so their words stay aligned.
   */
  checked?: boolean;
}

/** An action as an icon at the right of an item's row: what it does is its tooltip. */
export interface ContextIcon {
  icon: 'sync';
  label: string;
  run: () => void;
  testid?: string;
  /** Going on now: the icon turns. */
  busy?: boolean;
  /** A count beside it (saves waiting, say); none at 0. */
  count?: number;
  /** Something is wrong (the last sync failed): drawn in the warning colour. */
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
  if (opener?.isConnected) opener.focus();
};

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

const close = () => emit('close');
let listening = 0;
onMounted(() => {
  // Scrolling closes it from the next frame: a scroll made just before it opened (the row
  // scrolled into view as it was right-clicked) is only told of then, before this runs.
  listening = requestAnimationFrame(() => window.addEventListener('scroll', close, true));
  window.addEventListener('blur', close);
  window.addEventListener('resize', close);
  window.addEventListener('dragstart', close, true);
});
onBeforeUnmount(() => {
  cancelAnimationFrame(listening);
  window.removeEventListener('scroll', close, true);
  window.removeEventListener('blur', close);
  window.removeEventListener('resize', close);
  window.removeEventListener('dragstart', close, true);
});
</script>

<template>
  <DropdownMenuRoot :open="true" :modal="false" @update:open="(open) => open || close()">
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
      @escape-key-down="giveBack"
      @keydown.tab.prevent="leave"
    >
      <template v-for="(item, i) in items" :key="`${i}:${item.label}`">
        <DropdownMenuSeparator v-if="item.divided" class="context-divider" />
        <div :class="item.icons?.length ? 'context-row' : 'context-item'">
          <DropdownMenuCheckboxItem
            v-if="item.checked !== undefined"
            as="button"
            type="button"
            :model-value="item.checked"
            :class="{ danger: item.danger }"
            :data-testid="item.testid"
            @select="choose($event, item)"
          >
            <span class="context-check" aria-hidden="true">{{ item.checked ? '✓' : '' }}</span>{{ item.label }}
          </DropdownMenuCheckboxItem>
          <DropdownMenuItem v-else as="button" type="button" :class="{ danger: item.danger }" :data-testid="item.testid" @select="choose($event, item)">
            <span v-if="checks" class="context-check" aria-hidden="true" />{{ item.label }}
          </DropdownMenuItem>
          <DropdownMenuItem
            v-for="icon in item.icons ?? []"
            :key="icon.icon"
            as="button"
            type="button"
            :class="['context-icon', { spinning: icon.busy, warn: icon.warn }]"
            :title="icon.label"
            :aria-label="icon.label"
            :text-value="icon.label"
            :data-testid="icon.testid"
            @select="choose($event, icon)"
          >
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M13 8a5 5 0 1 1-1.5-3.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" /><path d="M11.8 1.8v3h-3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
            <span v-if="icon.count" class="context-count">{{ icon.count }}</span>
          </DropdownMenuItem>
        </div>
      </template>
    </DropdownMenuContent>
  </DropdownMenuRoot>
</template>
