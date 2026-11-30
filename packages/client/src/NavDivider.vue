<script setup lang="ts">
// The edge of navigation's column (0183): dragged to make the sidebar wider or narrower, or moved by the arrow keys
// while it has the focus (a window splitter, as ARIA has one); a double click gives it its first width again. The
// column is the core's (0168), so this is too, whatever layout draws in it. What it says is the width, in px, as the
// pointer or the keys take it; `done` once let go, to keep it.
import { ref } from 'vue';
import { S } from './strings.js';

const props = defineProps<{ width: number; min: number; max: number }>();
const emit = defineEmits<{ width: [width: number]; reset: []; done: [] }>();

const STEP = 16;
const clamp = (w: number) => Math.round(Math.min(Math.max(w, props.min), Math.max(props.min, props.max)));

const dragging = ref(false);
/**
 * Pressed: dragged until let go, the width where the pointer is from the column's left edge. Taken from the pointer's
 * press, or the mouse's where a browser says only that (WebKit, after a drag and drop); the second is passed over.
 */
function down(e: PointerEvent | MouseEvent) {
  if (e.button !== 0 || dragging.value) return;
  const area = (e.currentTarget as HTMLElement).parentElement;
  if (!area) return;
  e.preventDefault();
  dragging.value = true;
  const left = area.getBoundingClientRect().left;
  // Followed on the window, wherever the pointer goes (over the page, an editor), until it is let go.
  const move = (m: MouseEvent) => emit('width', clamp(m.clientX - left));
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
  const to = e.key === 'ArrowLeft' ? props.width - STEP
    : e.key === 'ArrowRight' ? props.width + STEP
    : e.key === 'Home' ? props.min
    : e.key === 'End' ? props.max
    : null;
  if (to === null) return;
  e.preventDefault();
  emit('width', clamp(to));
  emit('done');
}
</script>

<template>
  <div
    :class="['nav-divider', { dragging }]"
    role="separator"
    aria-orientation="vertical"
    :aria-label="S.app.navigationWidth"
    :aria-valuenow="width"
    :aria-valuemin="min"
    :aria-valuemax="max"
    :title="S.app.navigationWidthTip"
    tabindex="0"
    data-testid="nav-divider"
    @pointerdown="down"
    @mousedown="down"
    @keydown="key"
    @dblclick="emit('reset')"
  />
</template>
