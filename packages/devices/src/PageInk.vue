<script setup lang="ts">
// A page of a device's document drawn as the device draws it (0252, step 2): its
// strokes and highlights where they are, its typed text where its block is, and the
// handwriting anchored to that text hung from the line of the character it names,
// as the text is laid out here. Drawn in the page's own units (1 unit, 1 CSS pixel)
// and scaled to the width it is given: a notebook's page on its template, or a
// layer over a PDF's page (`over`), clear but for its marks.
//
// Its strokes are drawn from their numbers alone, as SVG paths made here; nothing of
// the device's is put into the page as markup.
//
// With a `tool` (0252, step 3): the pen draws a stroke (said, in the page's units,
// once it is lifted: `draw`), the eraser deletes each stroke it touches (`erase`).
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef, watch } from 'vue';
import type { DevicePage, DevicePageStroke } from '@kuraa/feature-kit/client';
import { S } from './strings.js';

/** What the person holds: nothing (they read), a pen, or the eraser. */
export interface InkTool { mode: 'look' | 'pen' | 'eraser'; pen: string; colour: string; width: number }

const props = defineProps<{
  page: DevicePage;
  /** The page's size, in its units. */
  width: number;
  height: number;
  /** Over a PDF's page: no paper, no template. */
  over?: boolean;
  /** What draws or erases on it, where its pages may be written. */
  tool?: InkTool | null;
}>();
const emit = defineEmits<{
  /** A stroke drawn: its points in the page's units, on the page itself. */
  draw: [points: number[]];
  /** A stroke touched by the eraser: its id, and its points where it is on the page itself. */
  erase: [id: string, points: number[]];
}>();

const root = useTemplateRef<HTMLElement>('root');
const inner = useTemplateRef<HTMLElement>('inner');
const scale = ref(0);
let resized: ResizeObserver | null = null;

/**
 * The typed text's line heights and sizes, in the page's units, by style. The tablet's own are not known exactly: these
 * are as rmc (an established reader of the format) has them, and are to be set by eye against the tablet.
 */
const LINE: Record<string, number> = { heading: 150, bold: 70, plain: 71, bullet: 71, bullet2: 71, check: 71, checked: 71, numbered: 71 };
const FONT: Record<string, number> = { heading: 60, bold: 34, plain: 34, bullet: 34, bullet2: 34, check: 34, checked: 34, numbered: 34 };

/** A stroke as a path: its points joined. */
const pathOf = (s: DevicePageStroke) => {
  let d = '';
  for (let i = 0; i + 1 < s.points.length; i += 2) d += `${i ? 'L' : 'M'}${s.points[i]} ${s.points[i + 1]}`;
  // A single point drawn as a dot.
  return s.points.length === 2 ? `${d}l0.01 0` : d;
};

/** Where each anchored group hangs: from the line of its character, as the text is laid out here. */
const anchorY = ref<Record<string, number>>({});

function measure() {
  const box = inner.value;
  const s = scale.value;
  if (!box || !s) return;
  const top = box.getBoundingClientRect().top;
  const paragraphs = [...box.querySelectorAll<HTMLElement>('[data-paragraph]')];
  const out: Record<string, number> = {};
  const range = document.createRange();
  for (const g of props.page.groups) {
    if (g.anchor === 'end') {
      // The text's end: below its last line (where the tablet puts what is written after the text).
      const last = paragraphs[paragraphs.length - 1];
      out[g.id] = last ? (last.getBoundingClientRect().bottom - top) / s : props.page.text?.y ?? 0;
      continue;
    }
    const p = paragraphs[g.anchor.paragraph];
    if (!p) continue;
    const node = p.querySelector('[data-words]')?.firstChild;
    const len = node?.textContent?.length ?? 0;
    if (!node || !len) {
      out[g.id] = (p.getBoundingClientRect().top - top) / s;
      continue;
    }
    // The character itself, or (a paragraph's end) the one before it: its line's top.
    const at = Math.min(g.anchor.offset, len - 1);
    range.setStart(node, at);
    range.setEnd(node, at + 1);
    const r = range.getClientRects()[0] ?? p.getBoundingClientRect();
    const line = LINE[props.page.text?.paragraphs[g.anchor.paragraph]?.style ?? 'plain'] ?? 71;
    // The line's top: its box centred on the character's.
    out[g.id] = (r.top + r.height / 2 - top) / s - line / 2;
  }
  anchorY.value = out;
}

const fit = () => {
  const w = root.value?.clientWidth ?? 0;
  scale.value = w ? w / props.width : 0;
};

onMounted(async () => {
  resized = new ResizeObserver(() => {
    fit();
    void nextTick(measure);
  });
  if (root.value) resized.observe(root.value);
  fit();
  await nextTick();
  await document.fonts?.ready;
  measure();
});
onBeforeUnmount(() => resized?.disconnect());
watch(() => props.page, () => void nextTick(measure));

/** The template, roughly: dots, lines or squares, small, medium or large, as its name says. */
const template = computed(() => {
  if (props.over) return {};
  const name = (props.page.template ?? '').toLowerCase();
  const step = /\b(l|large)\b/.test(name) ? 90 : /\b(m|medium)\b/.test(name) ? 68 : 45;
  const ink = 'rgb(0 0 0 / 0.28)';
  if (/dot/.test(name)) return { backgroundImage: `radial-gradient(circle, ${ink} 2.2px, transparent 2.6px)`, backgroundSize: `${step}px ${step}px`, backgroundPosition: `${(props.width / 2) % step - step / 2}px ${-step / 2}px` };
  if (/grid|squar/.test(name)) return { backgroundImage: `linear-gradient(${ink} 1.2px, transparent 1.2px), linear-gradient(90deg, ${ink} 1.2px, transparent 1.2px)`, backgroundSize: `${step}px ${step}px` };
  if (/line/.test(name)) return { backgroundImage: `linear-gradient(${ink} 1.2px, transparent 1.2px)`, backgroundSize: `100% ${step}px` };
  return {};
});

const viewBox = computed(() => `${-props.width / 2} 0 ${props.width} ${props.height}`);

// ---------------------------------------------------------------------------
// Drawing and erasing (0252, step 3)

const editing = computed(() => !!props.tool && props.tool.mode !== 'look');
/** The stroke being drawn, in the page's units, until the pen is lifted. */
const live = ref<number[] | null>(null);
/** Strokes the eraser has touched in this movement: each said once. */
let erased = new Set<string>();

/** Where a pointer is, in the page's units: `x` from its middle, `y` from its top. */
function unitsAt(e: PointerEvent): [number, number] | null {
  const box = inner.value?.getBoundingClientRect();
  const s = scale.value;
  if (!box || !s) return null;
  const r1 = (n: number) => Math.round(n * 10) / 10;
  return [r1((e.clientX - box.left) / s - props.width / 2), r1((e.clientY - box.top) / s)];
}

/** How far a point is from a stroke's line, in the page's units. */
function distance(px: number, py: number, pts: number[], dx: number, dy: number): number {
  let best = Infinity;
  for (let i = 0; i + 1 < pts.length; i += 2) {
    const ax = pts[i]! + dx, ay = pts[i + 1]! + dy;
    const bx = (pts[i + 2] ?? pts[i]!) + dx, by = (pts[i + 3] ?? pts[i + 1]!) + dy;
    const l = (bx - ax) ** 2 + (by - ay) ** 2;
    const t = l ? Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / l)) : 0;
    best = Math.min(best, Math.hypot(px - (ax + t * (bx - ax)), py - (ay + t * (by - ay))));
  }
  return best;
}

/** The strokes under the eraser, where it is: each within its own width and a little more of the point. */
function eraseAt(x: number, y: number) {
  const reach = 12;
  const near = (s: DevicePageStroke, dx: number, dy: number) => distance(x, y, s.points, dx, dy) <= s.width / 2 + reach;
  const hit = [
    ...props.page.strokes.filter((s) => near(s, 0, 0)).map((s) => ({ s, dx: 0, dy: 0 })),
    ...props.page.groups.flatMap((g) => {
      const dy = anchorY.value[g.id];
      return dy === undefined ? [] : g.strokes.filter((s) => near(s, g.originX, dy)).map((s) => ({ s, dx: g.originX, dy }));
    }),
  ];
  for (const { s, dx, dy } of hit) {
    if (erased.has(s.id)) continue;
    erased.add(s.id);
    emit('erase', s.id, dx || dy ? s.points.map((v, i) => Math.round((v + (i % 2 ? dy : dx)) * 10) / 10) : s.points);
  }
}

function down(e: PointerEvent) {
  if (!editing.value || e.button > 0) return;
  const at = unitsAt(e);
  if (!at) return;
  e.preventDefault();
  (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
  if (props.tool!.mode === 'pen') live.value = [...at];
  else {
    erased = new Set();
    eraseAt(...at);
  }
}

function move(e: PointerEvent) {
  if (!editing.value) return;
  const events = e.getCoalescedEvents?.() ?? [e];
  for (const ev of events.length ? events : [e]) {
    const at = unitsAt(ev);
    if (!at) continue;
    if (props.tool!.mode === 'pen' && live.value) {
      const n = live.value.length;
      // Points closer than half a unit to the last add nothing.
      if (Math.hypot(at[0] - live.value[n - 2]!, at[1] - live.value[n - 1]!) >= 0.5) live.value.push(...at);
    } else if (props.tool!.mode === 'eraser' && e.buttons & 1) eraseAt(...at);
  }
}

function up() {
  const pts = live.value;
  live.value = null;
  erased = new Set();
  // A tap: a dot, as the tablet draws one.
  if (pts) emit('draw', pts.length === 2 ? [...pts, pts[0]! + 0.5, pts[1]!] : pts);
}

const livePath = computed(() => (live.value && props.tool ? pathOf({ id: '', pen: props.tool.pen, colour: props.tool.colour, width: props.tool.width, points: live.value }) : ''));
</script>

<template>
  <div
    ref="root"
    class="page-ink"
    :class="{ 'page-ink-over': over, 'page-ink-editing': editing, 'page-ink-erasing': tool?.mode === 'eraser' }"
    :style="over ? {} : { aspectRatio: `${width} / ${height}` }"
    :data-page="page.id"
    data-testid="device-page"
    @pointerdown="down"
    @pointermove="move"
    @pointerup="up"
    @pointercancel="up"
  >
    <div ref="inner" class="page-ink-inner" :style="{ width: `${width}px`, height: `${height}px`, transform: `scale(${scale})`, ...template }">
      <div v-if="page.text" class="page-ink-text" :style="{ left: `${page.text.x + width / 2}px`, top: `${page.text.y}px`, width: `${page.text.width}px` }">
        <p
          v-for="(p, i) in page.text.paragraphs"
          :key="i"
          :data-paragraph="i"
          :class="`style-${p.style}`"
          :data-number="p.number"
          :style="{ fontSize: `${FONT[p.style] ?? 34}px`, lineHeight: `${LINE[p.style] ?? 71}px`, minHeight: `${LINE[p.style] ?? 71}px` }"
        ><span data-words>{{ p.text }}</span></p>
      </div>
      <svg class="page-ink-marks" :viewBox="viewBox" :width="width" :height="height" :aria-label="S.marks" role="img">
        <rect v-for="h in page.highlights.flatMap((h) => h.rects.map((r, k) => ({ ...r, key: `${h.id}:${k}`, colour: h.colour, text: h.text })))" :key="h.key" class="page-ink-highlight" :x="h.x" :y="h.y" :width="h.w" :height="h.h" :fill="h.colour"><title>{{ h.text }}</title></rect>
        <path v-for="s in page.strokes" :key="s.id" :d="pathOf(s)" :stroke="s.colour" :stroke-width="s.width" :stroke-opacity="s.opacity ?? 1" fill="none" stroke-linecap="round" stroke-linejoin="round" />
        <g v-for="g in page.groups" v-show="anchorY[g.id] !== undefined" :key="g.id" :transform="`translate(${g.originX} ${anchorY[g.id] ?? 0})`">
          <path v-for="s in g.strokes" :key="s.id" :d="pathOf(s)" :stroke="s.colour" :stroke-width="s.width" :stroke-opacity="s.opacity ?? 1" fill="none" stroke-linecap="round" stroke-linejoin="round" />
        </g>
        <path v-if="livePath" class="page-ink-live" :d="livePath" :stroke="tool!.colour" :stroke-width="tool!.width" fill="none" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </div>
  </div>
</template>

<style>
.page-ink { position: relative; width: 100%; overflow: hidden; background: #fff; color: #1a1a1a; }
.page-ink-over { position: absolute; inset: 0; background: none; pointer-events: none; }
/* Drawing or erasing on it: it takes the pointer (over a PDF's page too, above its text), and a finger draws, not scrolls. */
.page-ink-editing { pointer-events: auto; cursor: crosshair; touch-action: none; user-select: none; }
.page-ink-erasing { cursor: cell; }
.page-ink-inner { position: absolute; left: 0; top: 0; transform-origin: 0 0; }
.page-ink-marks { position: absolute; left: 0; top: 0; overflow: visible; }
.page-ink-highlight { opacity: 0.35; mix-blend-mode: multiply; }
.page-ink-text { position: absolute; font-family: 'Noto Sans', 'Helvetica Neue', Arial, sans-serif; }
.page-ink-text p { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; position: relative; }
.page-ink-text .style-heading { font-weight: 600; }
.page-ink-text .style-bold { font-weight: 700; }
.page-ink-text :is(.style-bullet, .style-bullet2, .style-check, .style-checked, .style-numbered) { padding-left: 56px; }
.page-ink-text .style-bullet2 { margin-left: 56px; }
.page-ink-text :is(.style-bullet, .style-bullet2)::before { content: '•'; position: absolute; left: 16px; }
.page-ink-text .style-check::before { content: '☐'; position: absolute; left: 6px; }
.page-ink-text .style-checked::before { content: '☑'; position: absolute; left: 6px; }
.page-ink-text .style-numbered::before { content: attr(data-number) '.'; position: absolute; left: 0; }
</style>
