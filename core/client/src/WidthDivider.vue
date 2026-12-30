<script setup lang="ts">
// The edge of a column of the window's (navigation's: 0186; the inspector's and a side peek's: 1112): dragged to make it
// wider or narrower, or moved by the arrow keys while it has the focus (a window splitter, as ARIA has one); a double
// click gives it its first width again. One that can be put away (`away`: navigation's, 1116) is, dragged under half its
// least width, and comes back as it was, or as the drag goes back. The column is the core's (0168), so this is too, whatever draws in it. It is in
// the box whose left or right edge the column is at (`side`), over the column's other edge.
import { ref } from 'vue';
import { followPointer } from './followPointer.js';
import type { KeptWidth } from './keptWidth.js';
import { S } from './strings.js';

const props = defineProps<{ column: KeptWidth; side: 'left' | 'right'; label: string; away?: (away: boolean) => void }>();

const STEP = 16;
const dragging = ref(false);
/**
 * Pressed: dragged until let go, the width where the pointer is from the column's other edge. Taken from the pointer's
 * press, or the mouse's where a browser says only that (WebKit, after a drag and drop); the second is passed over.
 */
function down(e: PointerEvent | MouseEvent) {
  if (e.button !== 0 || dragging.value) return;
  const area = (e.currentTarget as HTMLElement).parentElement;
  if (!area) return;
  e.preventDefault();
  dragging.value = true;
  const { left, right } = area.getBoundingClientRect();
  // Kept from here on, as this is taken down with a column put away while the drag goes on.
  const { column, side, away } = props;
  const was = column.chosen.value;
  let gone = false;
  followPointer((m: MouseEvent) => {
    const width = side === 'left' ? m.clientX - left : right - m.clientX;
    if (away && gone !== width < column.min / 2) away((gone = !gone));
    if (!gone) column.to(width);
  }, () => {
    dragging.value = false;
    // Put away: as wide as before the drag, once it is shown again.
    if (!gone) column.done();
    else if (was === null) column.reset();
    else column.to(was);
  });
}

function key(e: KeyboardEvent) {
  const { drawn, min, max } = props.column;
  const [narrower, wider] = props.side === 'left' ? ['ArrowLeft', 'ArrowRight'] : ['ArrowRight', 'ArrowLeft'];
  const to = e.key === narrower ? drawn.value - STEP
    : e.key === wider ? drawn.value + STEP
    : e.key === 'Home' ? min
    : e.key === 'End' ? max.value
    : null;
  if (to === null) return;
  e.preventDefault();
  props.column.to(to);
  props.column.done();
}
</script>

<template>
  <div
    :class="['width-divider', side, { dragging }]"
    role="separator"
    aria-orientation="vertical"
    :aria-label="label"
    :aria-valuenow="column.drawn.value"
    :aria-valuemin="column.min"
    :aria-valuemax="column.max.value"
    :title="S.app.widthTip"
    tabindex="0"
    @pointerdown="down"
    @mousedown="down"
    @keydown="key"
    @dblclick="column.reset()"
  />
</template>
