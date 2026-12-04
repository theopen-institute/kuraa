<script setup lang="ts">
// An image of the workspace, shown (0209): fetched from the host, then drawn
// whole in its pane (never made larger than its own size), or at its own size,
// or zoomed (− +, ⌘ or Ctrl with the wheel, a pinch; the keys − + 0 1 while it
// has the focus; two fingers on a touch screen, 0345), on a checkerboard where it is see-through. Its size in pixels,
// its kind and how large its file is, above it. Its fetch stopped if it is
// closed first; a failure said, with Try again. An SVG is drawn as a picture
// (an <img>): nothing in it runs.
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef } from 'vue';
import { PinchGesture } from '@use-gesture/vanilla';
import type { FormatViewContext } from '@kuraa/editor-kit';
import { bytesText, clampZoom, fitZoom, kindOf, MAX_ZOOM, MIN_ZOOM, stepZoom, zoomText } from './zoom.js';

/** What it says. */
const S = {
  loading: 'Loading…',
  failed: (why: string) => `The image could not be had from the host: ${why}`,
  undrawable: 'This image could not be shown: its file may be damaged, or this kind of image is not drawn here.',
  again: 'Try again',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  fit: 'Fit',
  fitTitle: 'The whole image (0)',
  actual: '100%',
  actualTitle: 'Its own size (1)',
  pixels: (w: number, h: number) => `${w} × ${h}`,
  anySize: 'any size',
};

const props = defineProps<{ ctx: FormatViewContext }>();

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
  if (e.key === '+' || e.key === '=') step(1);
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
  <div class="image-file" data-testid="image-file">
    <div class="image-file-bar">
      <span class="image-file-title" :title="ctx.name">{{ ctx.name }}</span>
      <span class="muted" data-testid="image-file-info">{{ natural || bytes !== null ? info : S.loading }}</span>
      <template v-if="sized">
        <span class="muted image-file-zoom" data-testid="image-file-zoom">{{ zoomText(zoom) }}</span>
        <button type="button" :aria-label="S.zoomOut" data-testid="image-file-out" @click="step(-1)">−</button>
        <button type="button" :aria-label="S.zoomIn" data-testid="image-file-in" @click="step(1)">+</button>
        <button type="button" :title="S.fitTitle" :aria-pressed="chosen === null" data-testid="image-file-fit" @click="zoomTo(null)">{{ S.fit }}</button>
        <button type="button" :title="S.actualTitle" :aria-pressed="chosen === 1" data-testid="image-file-actual" @click="zoomTo(1)">{{ S.actual }}</button>
      </template>
    </div>
    <div v-if="failed" class="image-file-failed" role="alert">
      <p>{{ S.failed(failed) }}</p>
      <button type="button" data-testid="image-file-again" @click="load">{{ S.again }}</button>
    </div>
    <p v-else-if="undrawable" class="image-file-failed" role="alert" data-testid="image-file-undrawable">{{ S.undrawable }}</p>
    <!-- The pane scrolls an image larger than it; one smaller is in its middle. -->
    <div ref="scroller" class="image-file-pane" :class="{ fitted: chosen === null }" tabindex="0" :aria-label="ctx.name" data-testid="image-file-pane" @wheel="wheel" @keydown="key">
      <img
        v-if="url && !undrawable"
        :src="url"
        :alt="ctx.name"
        :style="natural ? drawn : { visibility: 'hidden' }"
        :class="{ unsized: natural && !sized }"
        draggable="false"
        data-testid="image-file-img"
        @load="drew"
        @error="undrawable = true"
      >
    </div>
  </div>
</template>

<style>
.image-file { height: 100%; min-height: 0; display: flex; flex-direction: column; background: var(--sunken, #e9e7e3); }
.image-file-bar { display: flex; align-items: center; gap: var(--sp-8); padding: var(--sp-6) var(--sp-12); border-bottom: 1px solid var(--border); background: var(--bg); font-size: var(--fs-12); }
.image-file-title { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
.image-file-zoom { min-width: 3.5em; text-align: right; font-variant-numeric: tabular-nums; }
.image-file-bar button { font-size: var(--fs-12); padding: var(--sp-2) var(--sp-8); }
.image-file-failed { margin: 0; padding: var(--sp-12) var(--sp-16); font-size: var(--fs-13); color: var(--warn, #b45309); }
.image-file-failed p { margin: 0 0 8px; }
/* A pinch is the image's own (0345): the page is not zoomed by one here, only moved by a finger. */
.image-file-pane { flex: 1; min-height: 0; overflow: auto; display: flex; padding: var(--sp-16); outline: none; touch-action: pan-x pan-y; }
.image-file-pane:focus-visible { box-shadow: inset 0 0 0 2px var(--accent, #2563eb); }
/* In its middle while smaller than the pane; from its corner (to scroll to every part of it) once larger. */
.image-file-pane > img {
  margin: auto; flex: none; display: block; max-width: none;
  /* A checkerboard where it is see-through. */
  background-color: #fff;
  background-image: conic-gradient(#e6e6e6 25%, transparent 0 50%, #e6e6e6 0 75%, transparent 0);
  background-size: 16px 16px;
  box-shadow: 0 1px 3px rgb(0 0 0 / 0.2);
}
.image-file-pane > img.unsized { object-fit: contain; box-shadow: none; background: none; }
.image-file-pane.fitted { overflow: hidden; }
</style>
