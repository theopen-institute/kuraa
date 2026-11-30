<script setup lang="ts">
// A divider between two panes (0178): dragged to share their room, or moved by the arrow keys while it has the focus
// (a window splitter, as ARIA has one); a double click gives them equal shares. It is drawn where the layout places
// it, as shares of the main area; what it says is its split's shares, changed.
import { computed, ref } from 'vue';
import { shareBetween, type Rect } from './layout.js';
import { S } from './strings.js';

const props = defineProps<{
  /** The split's way: a row's divider stands between left and right, a column's between above and below. */
  dir: 'row' | 'column';
  /** Where it is, as shares of the main area. */
  rect: Rect;
  /** Its split's shares, and which two it is between (index and the one after). */
  sizes: number[];
  index: number;
  /** Its split's length along its way, as a share of the main area's. */
  span: number;
}>();
const emit = defineEmits<{ sizes: [sizes: number[]]; done: [] }>();

const STEP = 0.05;
const row = computed(() => props.dir === 'row');
/** Where its two panes start, and how long they are together, as shares of the main area. */
const pair = computed(() => {
  const at = row.value ? props.rect.x : props.rect.y;
  const before = props.sizes.slice(0, props.index + 1).reduce((s, x) => s + x, 0);
  const splitStart = at - before * props.span;
  const start = splitStart + props.sizes.slice(0, props.index).reduce((s, x) => s + x, 0) * props.span;
  const length = (props.sizes[props.index]! + props.sizes[props.index + 1]!) * props.span;
  return { start, length };
});
/** The first pane's share of the two, now. */
const share = computed(() => props.sizes[props.index]! / (props.sizes[props.index]! + props.sizes[props.index + 1]!));

const dragging = ref(false);
/**
 * Pressed: dragged until let go. Taken from the pointer's press, or the mouse's where a browser says only that
 * (WebKit, after a drag and drop); the second of the two is passed over.
 */
function down(e: PointerEvent | MouseEvent) {
  if (e.button !== 0 || dragging.value) return;
  const el = e.currentTarget as HTMLElement;
  const area = el.parentElement;
  if (!area) return;
  e.preventDefault();
  dragging.value = true;
  const box = area.getBoundingClientRect();
  // Followed on the window, wherever the pointer goes (over a pane, an editor), until it is let go.
  const move = (m: MouseEvent) => {
    const at = row.value ? (m.clientX - box.left) / box.width : (m.clientY - box.top) / box.height;
    emit('sizes', shareBetween(props.sizes, props.index, (at - pair.value.start) / pair.value.length));
  };
  const events = ['pointermove', 'mousemove'] as const;
  const ends = ['pointerup', 'pointercancel', 'mouseup'] as const;
  const up = () => {
    if (!dragging.value) return;
    dragging.value = false;
    for (const t of events) window.removeEventListener(t, move);
    for (const t of ends) window.removeEventListener(t, up);
    emit('done');
  };
  for (const t of events) window.addEventListener(t, move);
  for (const t of ends) window.addEventListener(t, up);
}

function key(e: KeyboardEvent) {
  const less = row.value ? 'ArrowLeft' : 'ArrowUp';
  const more = row.value ? 'ArrowRight' : 'ArrowDown';
  const to = e.key === less ? share.value - STEP : e.key === more ? share.value + STEP : e.key === 'Home' ? 0 : e.key === 'End' ? 1 : null;
  if (to === null) return;
  e.preventDefault();
  emit('sizes', shareBetween(props.sizes, props.index, to));
  emit('done');
}

function even() {
  emit('sizes', shareBetween(props.sizes, props.index, 0.5));
  emit('done');
}

const style = computed(() => ({ left: `${props.rect.x * 100}%`, top: `${props.rect.y * 100}%`, ...(row.value ? { height: `${props.rect.h * 100}%` } : { width: `${props.rect.w * 100}%` }) }));
</script>

<template>
  <div
    :class="['pane-divider', dir, { dragging }]"
    :style="style"
    role="separator"
    :aria-orientation="row ? 'vertical' : 'horizontal'"
    :aria-label="S.panes.divider"
    :aria-valuenow="Math.round(share * 100)"
    aria-valuemin="0"
    aria-valuemax="100"
    :title="S.panes.dividerTip"
    tabindex="0"
    data-testid="pane-divider"
    @pointerdown="down"
    @mousedown="down"
    @keydown="key"
    @dblclick="even"
  />
</template>
