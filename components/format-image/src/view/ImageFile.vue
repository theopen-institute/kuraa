<script setup lang="ts">
// An image of the workspace, shown (0209): fetched from the host, then drawn
// whole in its pane (never made larger than its own size), or at its own size,
// or zoomed (− +, ⌘ or Ctrl with the wheel, a pinch; the keys − + 0 1 while it
// has the focus; two fingers on a touch screen, 0345), on a checkerboard where it is see-through. Its size in pixels,
// its kind and how large its file is, above it. Its fetch stopped if it is
// closed first; a failure said, with Try again. Areas of it are its places (1152:
// ./areas.ts), which comments are made on. An SVG is drawn as a picture
// (an <img>): nothing in it runs.
import { computed, h as make, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch, type FunctionalComponent } from 'vue';
import { PinchGesture } from '@use-gesture/vanilla';
import { Scan, ZoomIn, ZoomOut, type IconNode } from 'lucide';
import type { FormatViewContext } from '@kuraa-writer/format-kit';
import { pictureAreas, styleOf } from './areas.js';
import { bytesText, clampZoom, fitZoom, kindOf, MAX_ZOOM, MIN_ZOOM, stepZoom, zoomText } from './zoom.js';

/** What it says. */
const S = {
  loading: 'Loading…',
  bar: 'Image',
  failed: (why: string) => `The image could not be had from the host: ${why}`,
  undrawable: 'This image could not be shown.',
  again: 'Try again',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  fit: 'Fit',
  fitTitle: 'The whole image (0)',
  actual: '1:1',
  actualTitle: 'Its own size (1)',
  pixels: (w: number, h: number) => `${w} × ${h}`,
  anySize: 'any size',
};

const props = defineProps<{ ctx: FormatViewContext }>();

/** A Lucide icon, as the formatting bar draws its own (0396). */
const Icon: FunctionalComponent<{ node: IconNode }> = (p) => make('svg', { class: 'format-image-bar-icon', viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' }, p.node.map(([tag, attrs]) => make(tag, attrs)));
/** Where its bar is (0764): the pane's band, as a document's formatting bar is; else over its own top, with its name. */
const band = shallowRef<HTMLElement | null>(null);
onMounted(() => (band.value = props.ctx.top?.() ?? null));

const url = shallowRef<string | null>(null);
const bytes = ref<number | null>(null);
const failed = shallowRef<string | null>(null);
const undrawable = ref(false);
/** Its own size in pixels, once drawn; 0 × 0 for an SVG with none of its own (drawn at any size). */
const natural = ref<{ width: number; height: number } | null>(null);
/** The zoom chosen; null: the whole image, fitted. */
const chosen = ref<number | null>(null);
const box = ref({ width: 0, height: 0 });
let stop: AbortController | null = null;

const scroller = useTemplateRef<HTMLElement>('scroller');
const picture = useTemplateRef<HTMLElement>('picture');
const areas = pictureAreas(() => picture.value, () => scroller.value);

/** Whether it has a size of its own to zoom from. */
const sized = computed(() => !!natural.value && natural.value.width > 0 && natural.value.height > 0);
const zoom = computed(() => chosen.value ?? (natural.value ? fitZoom(natural.value, box.value) : 1));
const info = computed(() =>
  [
    natural.value ? (sized.value ? S.pixels(natural.value.width, natural.value.height) : S.anySize) : null,
    kindOf(props.ctx.name),
    bytes.value === null ? null : bytesText(bytes.value),
  ].filter(Boolean).join(' · '),
);
/** How large it is drawn: by its zoom, or (an SVG of no size of its own) as large as its pane. */
const drawn = computed(() =>
  sized.value
    ? { width: `${natural.value!.width * zoom.value}px`, height: `${natural.value!.height * zoom.value}px` }
    : { width: '100%', height: '100%' },
);

// Drawn at another size: what is chosen in it is somewhere else on the screen.
watch(drawn, () => void nextTick(areas.moved));

async function load() {
  stop?.abort();
  const mine = (stop = new AbortController());
  failed.value = null;
  undrawable.value = false;
  natural.value = null;
  forget();
  try {
    const b = await props.ctx.file({ signal: mine.signal });
    if (mine.signal.aborted) return;
    bytes.value = b.size;
    url.value = URL.createObjectURL(b);
  } catch (e) {
    if (!mine.signal.aborted) failed.value = e instanceof Error ? e.message : String(e);
  }
}

function forget() {
  if (url.value) URL.revokeObjectURL(url.value);
  url.value = null;
}

function drew(e: Event) {
  const img = e.target as HTMLImageElement;
  natural.value = { width: img.naturalWidth, height: img.naturalHeight };
  // Its places, once it is drawn: of a picture with a size of its own, which its areas are parts of.
  if (sized.value) void nextTick(() => props.ctx.offer?.(areas.places));
}

/**
 * Zoom to `to` (null: fitted), keeping the place under `at` (a point in the pane; its middle where none is given)
 * where it was.
 */
function zoomTo(to: number | null, at?: { x: number; y: number }) {
  const el = scroller.value;
  if (!sized.value || !el) {
    chosen.value = to;
    return;
  }
  const from = zoom.value;
  const rect = el.getBoundingClientRect();
  const px = at ? at.x - rect.left : el.clientWidth / 2;
  const py = at ? at.y - rect.top : el.clientHeight / 2;
  // The place under the point, in the image's own pixels.
  const ix = (el.scrollLeft + px) / from;
  const iy = (el.scrollTop + py) / from;
  chosen.value = to === null ? null : clampZoom(to);
  void nextTick(() => {
    el.scrollLeft = ix * zoom.value - px;
    el.scrollTop = iy * zoom.value - py;
  });
}

const step = (by: 1 | -1, at?: { x: number; y: number }) => zoomTo(stepZoom(zoom.value, by), at);

/** ⌘ or Ctrl with the wheel, or a pinch on a trackpad (which the browser sends as one): zoomed about the pointer. */
function wheel(e: WheelEvent) {
  if (!(e.ctrlKey || e.metaKey) || !sized.value) return;
  e.preventDefault();
  zoomTo(zoom.value * Math.exp(-e.deltaY / 200), { x: e.clientX, y: e.clientY });
}

function key(e: KeyboardEvent) {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === 'Escape' && areas.chosen.value) areas.choose(null);
  else if (e.target === e.currentTarget && areas.byKey(e)) void 0;
  else if (e.key === '+' || e.key === '=') step(1);
  else if (e.key === '-' || e.key === '_') step(-1);
  else if (e.key === '0') zoomTo(null);
  else if (e.key === '1') zoomTo(1);
  else return;
  e.preventDefault();
}

let sizes: ResizeObserver | null = null;
/** Two fingers on a touch screen, drawn apart or together (0345): zoomed about the point between them, as they move. */
let pinch: PinchGesture | null = null;
onMounted(() => {
  void load();
  if (scroller.value) {
    pinch = new PinchGesture(scroller.value, ({ offset: [to], origin: [x, y] }) => {
      if (sized.value) zoomTo(to, { x, y });
    }, { from: () => [zoom.value, 0], scaleBounds: { min: MIN_ZOOM, max: MAX_ZOOM }, pinchOnWheel: false, pointer: { touch: true } });
  }
  sizes = new ResizeObserver(([entry]) => {
    if (entry) box.value = { width: entry.contentRect.width, height: entry.contentRect.height };
  });
  if (scroller.value) sizes.observe(scroller.value);
});
onBeforeUnmount(() => {
  stop?.abort();
  sizes?.disconnect();
  pinch?.destroy();
  forget();
});
</script>

<template>
  <div class="format-image-file" data-testid="image-file">
    <!-- Its bar (0764): in the pane's band where it has one, as a document's formatting bar is (0396), and drawn as that
         is; else over its own top, with its name. -->
    <Teleport :to="band ?? 'body'" :disabled="!band">
    <div :class="['format-image-bar', { 'format-image-bar-top': band }]" role="toolbar" :aria-label="S.bar" data-testid="image-file-bar">
      <span v-if="!band" class="format-image-title" :title="ctx.name">{{ ctx.name }}</span>
      <span class="format-image-bar-note" data-testid="image-file-info">{{ natural || bytes !== null ? info : S.loading }}</span>
      <template v-if="sized">
        <span class="format-image-bar-divider" aria-hidden="true" />
        <button type="button" class="format-image-bar-button" :title="S.zoomOut" :aria-label="S.zoomOut" data-testid="image-file-out" @click="step(-1)"><Icon :node="ZoomOut" /></button>
        <span class="format-image-bar-note format-image-zoom" data-testid="image-file-zoom">{{ zoomText(zoom) }}</span>
        <button type="button" class="format-image-bar-button" :title="S.zoomIn" :aria-label="S.zoomIn" data-testid="image-file-in" @click="step(1)"><Icon :node="ZoomIn" /></button>
        <span class="format-image-bar-divider" aria-hidden="true" />
        <button type="button" :class="['format-image-bar-button', { 'format-image-bar-on': chosen === null }]" :title="S.fitTitle" :aria-label="S.fit" :aria-pressed="chosen === null" data-testid="image-file-fit" @click="zoomTo(null)"><Icon :node="Scan" /></button>
        <button type="button" :class="['format-image-bar-button', 'format-image-bar-text', { 'format-image-bar-on': chosen === 1 }]" :title="S.actualTitle" :aria-pressed="chosen === 1" data-testid="image-file-actual" @click="zoomTo(1)">{{ S.actual }}</button>
      </template>
    </div>
    </Teleport>
    <div v-if="failed" class="format-image-failed" role="alert">
      <p>{{ S.failed(failed) }}</p>
      <button type="button" data-testid="image-file-again" @click="load">{{ S.again }}</button>
    </div>
    <p v-else-if="undrawable" class="format-image-failed" role="alert" data-testid="image-file-undrawable">{{ S.undrawable }}</p>
    <!-- The pane scrolls an image larger than it; one smaller is in its middle. -->
    <div ref="scroller" class="format-image-pane" :class="{ 'format-image-fitted': chosen === null }" tabindex="0" :aria-label="ctx.name" data-testid="image-file-pane" @wheel="wheel" @keydown="key" @scroll.passive="areas.moved">
      <div
        v-if="url && !undrawable"
        ref="picture"
        :class="['format-image-picture', { 'format-image-unsized': natural && !sized }]"
        :style="natural ? drawn : { visibility: 'hidden' }"
        @pointerdown="areas.down"
        @pointermove="areas.move"
        @pointerup="areas.up"
        @pointercancel="areas.up"
        @click="areas.click"
      >
        <img :src="url" :alt="ctx.name" draggable="false" data-testid="image-file-img" @load="drew" @error="undrawable = true">
        <template v-for="[layer, list] in areas.marks.value" :key="layer">
          <button
            v-for="m in list"
            :key="m.id"
            type="button"
            :class="['format-image-mark', { 'format-image-spot': !m.area.w && !m.area.h }]"
            :style="{ ...styleOf(m.area), '--mark': m.color }"
            :title="m.title"
            :aria-label="m.title"
            data-testid="image-file-mark"
            @pointerdown.stop
            @click.stop="areas.clicked(layer, m)"
          />
        </template>
        <span v-if="areas.chosen.value" :class="['format-image-chosen', { 'format-image-spot': !areas.chosen.value.w && !areas.chosen.value.h }]" :style="styleOf(areas.chosen.value)" data-testid="image-file-chosen" />
      </div>
    </div>
  </div>
</template>
