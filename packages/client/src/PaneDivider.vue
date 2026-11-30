<script setup lang="ts">
// The divider between the main area and the pane beside it (0178): dragged to share the row between them, or moved
// by ← and → while it has the focus (a window splitter, as ARIA has one). What it says is the share of the row the
// pane beside takes, from MIN to MAX; a double click puts it back at half.
import { ref } from 'vue';
import { S } from './strings.js';

const props = defineProps<{
  /** The share of the row the pane beside takes (0..1). */
  share: number;
}>();
const emit = defineEmits<{ share: [share: number]; done: [] }>();

const MIN = 0.2;
const MAX = 0.8;
const STEP = 0.05;
const clamp = (n: number) => Math.min(MAX, Math.max(MIN, n));

const dragging = ref(false);
function down(e: PointerEvent) {
  if (e.button !== 0) return;
  const el = e.currentTarget as HTMLElement;
  const row = el.parentElement;
  if (!row) return;
  e.preventDefault();
  el.setPointerCapture(e.pointerId);
  dragging.value = true;
  const box = row.getBoundingClientRect();
  const move = (m: PointerEvent) => emit('share', clamp((box.right - m.clientX) / box.width));
  const up = () => {
    dragging.value = false;
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', up);
    emit('done');
  };
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
}

function key(e: KeyboardEvent) {
  // The pane beside is on the right: → gives it less, ← more.
  const to = e.key === 'ArrowLeft' ? props.share + STEP : e.key === 'ArrowRight' ? props.share - STEP : e.key === 'Home' ? MAX : e.key === 'End' ? MIN : null;
  if (to === null) return;
  e.preventDefault();
  emit('share', clamp(to));
  emit('done');
}

function reset() {
  emit('share', 0.5);
  emit('done');
}
</script>

<template>
  <div
    :class="['pane-divider', { dragging }]"
    role="separator"
    aria-orientation="vertical"
    :aria-label="S.app.paneDivider"
    :aria-valuenow="Math.round((1 - share) * 100)"
    aria-valuemin="20"
    aria-valuemax="80"
    :title="S.app.paneDividerTip"
    tabindex="0"
    data-testid="pane-divider"
    @pointerdown="down"
    @keydown="key"
    @dblclick="reset"
  />
</template>
