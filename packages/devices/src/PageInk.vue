<script setup lang="ts">
// A page of a device's document drawn as the device draws it (0252, step 2): its
// strokes and highlights where they are, its typed text laid out as the tablet lays
// it out (typedLayout.ts, measured against reMarkable's own export), and the
// handwriting anchored to that text hung from the baseline of the character it
// names. Drawn in the page's own units (1 unit, 1 CSS pixel)
// and scaled to the width it is given: a notebook's page on its template, or a
// layer over a PDF's page (`over`), clear but for its marks.
//
// Its strokes are drawn from their numbers alone, as SVG paths made here; nothing of
// the device's is put into the page as markup.
//
// With a `tool` (0252, step 3): the pen draws a stroke (said, in the page's units,
// once it is lifted: `draw`), the eraser deletes each stroke it touches (`erase`).
// The text tool (0389), on a page that may be typed on (`typing`): its typed text an
// editor where the tablet keeps it (PageText.vue), a click below the words putting
// the caret at their end; what is typed said (`type`).
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue';

import PageText from './PageText.vue';
import type { Paragraph, Style } from './notebookText.js';
import { S } from './strings.js';
import { layOut, sizeOf, weightOf, type Measure } from './typedLayout.js';
import type { DevicePage, DevicePageStroke } from './contract.js';

/**
 * What the person holds: nothing (they read), a pen, the eraser, or the highlighter (step 4: a PDF's text selected is
 * highlighted, in `marker`'s colour).
 */
export interface InkTool { mode: 'look' | 'pen' | 'eraser' | 'highlighter' | 'text'; pen: string; colour: string; width: number; marker: string }

/** Where the tablet puts a page's typed text when it has none yet (as every notebook page read has it). */
const TEXT_BLOCK = { x: -468, y: 234, width: 936 };

const props = defineProps<{
  page: DevicePage;
  /** The page's size, in its units. */
  width: number;
  height: number;
  /** Over a PDF's page: no paper, no template. */
  over?: boolean;
  /** What draws or erases on it, where its pages may be written. */
  tool?: InkTool | null;
  /**
   * Its typed text, where it may be typed on (0389): the paragraphs its editor opens with, and those to show again or a
   * style to give, each counted.
   */
  typing?: { open: () => Paragraph[]; reset: { paragraphs: Paragraph[]; n: number } | null; restyle: { style: Style; n: number } | null } | null;
}>();
const emit = defineEmits<{
  /** Its typed text, as typed (0389). */
  type: [paragraphs: Paragraph[]];
  /** The style of the paragraph the caret is in. */
  caret: [style: Style | null];
  /** A stroke drawn: its points in the page's units, on the page itself. */
  draw: [points: number[]];
  /** A stroke touched by the eraser: its id, and its points where it is on the page itself. */
  erase: [id: string, points: number[]];
}>();

const root = useTemplateRef<HTMLElement>('root');
const inner = useTemplateRef<HTMLElement>('inner');
const scale = ref(0);
let resized: ResizeObserver | null = null;

/** The font the typed text is drawn and measured in: the tablet's is its own; this is near it. */
const FAMILY = "'Noto Sans', 'Helvetica Neue', Arial, sans-serif";

/** A stroke as a path: its points joined. */
const pathOf = (s: DevicePageStroke) => {
  let d = '';
  for (let i = 0; i + 1 < s.points.length; i += 2) d += `${i ? 'L' : 'M'}${s.points[i]} ${s.points[i + 1]}`;
  // A single point drawn as a dot.
  return s.points.length === 2 ? `${d}l0.01 0` : d;
};

/** Fonts loaded (the text is measured again once they are). */
const fontsReady = ref(0);
let pen: CanvasRenderingContext2D | null = null;
/** How wide some words are in the font they are drawn in. */
const measure: Measure = (words, size, weight) => {
  pen ??= document.createElement('canvas').getContext('2d');
  if (!pen) return words.length * size * 0.5;
  pen.font = `${weight} ${size}px ${FAMILY}`;
  return pen.measureText(words).width;
};

/** The typed text laid out as the tablet lays it out: its lines, and where each group hung from it hangs. */
const layout = computed(() => {
  void fontsReady.value;
  return props.page.text ? layOut(props.page.text, measure) : null;
});
/** Where each anchored group hangs: from its character's baseline (a page whose text is all gone: the text block's usual top). */
const anchorY = computed<Record<string, number>>(() => Object.fromEntries(props.page.groups.map((g) => [g.id, layout.value?.hangAt(g.anchor) ?? 234])));
/** A paragraph's lines. */
const linesOf = (i: number) => layout.value?.lines.filter((l) => l.paragraph === i) ?? [];
/** A list item's mark (its number, a bullet, a box), before its first line. */
const markers = computed(() => (props.page.text?.paragraphs ?? []).flatMap((p, i) => {
  const first = linesOf(i)[0];
  if (!first || !p.text.trim()) return [];
  const mark = p.style === 'numbered' ? `${p.number ?? ''}.` : p.style === 'bullet' || p.style === 'bullet2' ? '•' : p.style === 'check' ? '☐' : p.style === 'checked' ? '☑' : null;
  return mark ? [{ key: i, text: mark, x: first.x - 10, y: first.baseline, size: sizeOf(p.style) }] : [];
}));

const fit = () => {
  const w = root.value?.clientWidth ?? 0;
  scale.value = w ? w / props.width : 0;
};

onMounted(() => {
  resized = new ResizeObserver(fit);
  if (root.value) resized.observe(root.value);
  fit();
  void document.fonts?.ready.then(() => fontsReady.value++);
});
onBeforeUnmount(() => resized?.disconnect());

/**
 * The template, roughly: dots, lines or squares, small, medium or large, as its name says. Small dots as reMarkable's
 * export draws them: 42.5 units apart from the page's top left; the others guessed from them.
 */
const template = computed(() => {
  if (props.over) return {};
  const name = (props.page.template ?? '').toLowerCase();
  const step = /\b(l|large)\b/.test(name) ? 85 : /\b(m|medium)\b/.test(name) ? 63.75 : 42.5;
  const ink = 'rgb(0 0 0 / 0.28)';
  if (/dot/.test(name)) return { backgroundImage: `radial-gradient(circle, ${ink} 2.2px, transparent 2.6px)`, backgroundSize: `${step}px ${step}px`, backgroundPosition: `${-step / 2}px ${-step / 2}px` };
  if (/grid|squar/.test(name)) return { backgroundImage: `linear-gradient(${ink} 1.2px, transparent 1.2px), linear-gradient(90deg, ${ink} 1.2px, transparent 1.2px)`, backgroundSize: `${step}px ${step}px` };
  if (/line/.test(name)) return { backgroundImage: `linear-gradient(${ink} 1.2px, transparent 1.2px)`, backgroundSize: `100% ${step}px` };
  return {};
});

const viewBox = computed(() => `${-props.width / 2} 0 ${props.width} ${props.height}`);

// ---------------------------------------------------------------------------
// Drawing and erasing (0252, step 3)

// The highlighter selects the page's text: the layer stays clear of the pointer, under the text.
const editing = computed(() => !!props.tool && (props.tool.mode === 'pen' || props.tool.mode === 'eraser'));
/** Its typed text typed on (0389): an editor in place of the text drawn. */
const typingNow = computed(() => props.tool?.mode === 'text' && !!props.typing);
const block = computed(() => props.page.text ?? TEXT_BLOCK);
const editor = useTemplateRef<InstanceType<typeof PageText>>('editor');
/** A click on the page outside its words, with the text tool: the caret at their end. */
function typeAt(e: PointerEvent) {
  if ((e.target as Element).closest('.page-text')) return;
  e.preventDefault();
  editor.value?.focusEnd();
}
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
  // A highlight, where the eraser is on one of its lines.
  for (const h of props.page.highlights) {
    if (erased.has(h.id) || !h.rects.some((r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h)) continue;
    erased.add(h.id);
    emit('erase', h.id, []);
  }
}

function down(e: PointerEvent) {
  if (typingNow.value && e.button === 0) return typeAt(e);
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
    :class="{ 'page-ink-over': over, 'page-ink-editing': editing, 'page-ink-erasing': tool?.mode === 'eraser', 'page-ink-typing': typingNow }"
    :style="over ? {} : { aspectRatio: `${width} / ${height}` }"
    :data-page="page.id"
    data-testid="device-page"
    @pointerdown="down"
    @pointermove="move"
    @pointerup="up"
    @pointercancel="up"
  >
    <div ref="inner" class="page-ink-inner" :style="{ width: `${width}px`, height: `${height}px`, transform: `scale(${scale})`, ...template }">
      <svg class="page-ink-marks" :viewBox="viewBox" :width="width" :height="height" :aria-label="S.marks" role="img">
        <g v-if="page.text && !typingNow" class="page-ink-typed" :font-family="FAMILY">
          <text
            v-for="(p, i) in page.text.paragraphs"
            :key="i"
            :data-paragraph="i"
            :data-number="p.number"
            :font-size="sizeOf(p.style)"
            :font-weight="weightOf(p.style)"
          ><tspan v-for="l in linesOf(i)" :key="l.start" :x="l.x" :y="l.baseline">{{ l.text }}</tspan></text>
          <text v-for="m in markers" :key="`m${m.key}`" class="page-ink-marker" :x="m.x" :y="m.y" :font-size="m.size" text-anchor="end">{{ m.text }}</text>
        </g>
        <rect v-for="h in page.highlights.flatMap((h) => h.rects.map((r, k) => ({ ...r, key: `${h.id}:${k}`, colour: h.colour, text: h.text })))" :key="h.key" class="page-ink-highlight" :x="h.x" :y="h.y" :width="h.w" :height="h.h" :fill="h.colour"><title>{{ h.text }}</title></rect>
        <path v-for="s in page.strokes" :key="s.id" :d="pathOf(s)" :stroke="s.colour" :stroke-width="s.width" :stroke-opacity="s.opacity ?? 1" fill="none" stroke-linecap="round" stroke-linejoin="round" />
        <g v-for="g in page.groups" :key="g.id" class="page-ink-group" :transform="`translate(${g.originX} ${anchorY[g.id] ?? 0})`">
          <path v-for="s in g.strokes" :key="s.id" :d="pathOf(s)" :stroke="s.colour" :stroke-width="s.width" :stroke-opacity="s.opacity ?? 1" fill="none" stroke-linecap="round" stroke-linejoin="round" />
        </g>
        <path v-if="livePath" class="page-ink-live" :d="livePath" :stroke="tool!.colour" :stroke-width="tool!.width" fill="none" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
      <PageText
        v-if="typingNow"
        ref="editor"
        :paragraphs="typing!.open()"
        :left="block.x + width / 2"
        :top="block.y"
        :width="block.width"
        :family="FAMILY"
        :reset="typing!.reset"
        :restyle="typing!.restyle"
        @type="(ps: Paragraph[]) => emit('type', ps)"
        @caret="(st: Style | null) => emit('caret', st)"
      />
    </div>
  </div>
</template>

<style>
.page-ink { position: relative; width: 100%; overflow: hidden; background: #fff; color: #1a1a1a; }
.page-ink-over { position: absolute; inset: 0; background: none; pointer-events: none; }
/* Drawing or erasing on it: it takes the pointer (over a PDF's page too, above its text), and a finger draws, not scrolls. */
.page-ink-editing { pointer-events: auto; cursor: crosshair; touch-action: none; user-select: none; }
.page-ink-erasing { cursor: cell; }
/* Typing on it: a click anywhere on the page puts the caret in its text. */
.page-ink-typing { cursor: text; }
.page-ink-inner { position: absolute; left: 0; top: 0; transform-origin: 0 0; }
.page-ink-marks { position: absolute; left: 0; top: 0; overflow: visible; }
.page-ink-highlight { opacity: 0.35; mix-blend-mode: multiply; }
.page-ink-typed { fill: #1a1a1a; white-space: pre; }
</style>
