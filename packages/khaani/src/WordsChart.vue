<script setup lang="ts">
// A Khaani project's words over time, on its dashboard (0570): the words there were at the end of each day (one line),
// over the last 30 days, the last year or since its first words; a point's day, words and words written on it shown on
// hover (or on a key: ← →). Beside it, each kind's words.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { KIND } from './method.js';
import { SPANS, type Figures } from './figures.js';
import { S } from './strings.js';

const props = defineProps<{ f: Figures }>();
const f = props.f;

const HEIGHT = 168;
const PAD = { top: 10, right: 12, bottom: 22, left: 48 };

const box = ref<HTMLElement | null>(null);
const width = ref(480);
let watcher: ResizeObserver | null = null;
onMounted(() => {
  if (!box.value) return;
  width.value = box.value.clientWidth || width.value;
  watcher = new ResizeObserver(() => (width.value = box.value?.clientWidth || width.value));
  watcher.observe(box.value);
});
onBeforeUnmount(() => watcher?.disconnect());

const fmt = (x: number) => x.toLocaleString();
const dateOf = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y!, m! - 1, d!);
};
const withYear = computed(() => f.span.value !== 'month');
const dayLabel = (day: string, long = false) =>
  dateOf(day).toLocaleDateString(undefined, long || withYear.value ? { day: 'numeric', month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' });

/** A round top for the scale: 1, 2 or 5 times a power of ten, above the most words. */
function niceTop(max: number): number {
  if (max <= 0) return 10;
  const step = 10 ** Math.floor(Math.log10(max));
  for (const m of [1, 2, 5, 10]) if (m * step >= max) return m * step;
  return 10 * step;
}

const pts = computed(() => f.points.value);
const top = computed(() => niceTop(Math.max(0, ...pts.value.map((p) => p.words))));
const plotW = computed(() => Math.max(10, width.value - PAD.left - PAD.right));
const plotH = HEIGHT - PAD.top - PAD.bottom;
const xOf = (i: number) => PAD.left + (pts.value.length <= 1 ? plotW.value : (i / (pts.value.length - 1)) * plotW.value);
const yOf = (w: number) => PAD.top + plotH - (w / top.value) * plotH;
const line = computed(() => pts.value.map((p, i) => `${i ? 'L' : 'M'}${xOf(i).toFixed(1)},${yOf(p.words).toFixed(1)}`).join(''));
const area = computed(() => (pts.value.length ? `${line.value}L${xOf(pts.value.length - 1).toFixed(1)},${yOf(0)}L${xOf(0).toFixed(1)},${yOf(0)}Z` : ''));
const ticks = computed(() => [0, top.value / 2, top.value]);
/** Days named along the foot: the first, the last, and one between where there is room. */
const feet = computed(() => {
  const n = pts.value.length;
  if (!n) return [];
  const at = n > 2 && plotW.value > 260 ? [0, Math.floor((n - 1) / 2), n - 1] : n > 1 ? [0, n - 1] : [0];
  return at.map((i, k) => ({ x: xOf(i), label: dayLabel(pts.value[i]!.date), anchor: k === 0 ? 'start' : k === at.length - 1 ? 'end' : 'middle' }));
});

// The point shown: the one nearest the pointer, or chosen by key.
const hover = ref<number | null>(null);
function point(e: PointerEvent) {
  const svg = e.currentTarget as SVGElement;
  const x = e.clientX - svg.getBoundingClientRect().left;
  const n = pts.value.length;
  if (!n) return;
  hover.value = n === 1 ? 0 : Math.max(0, Math.min(n - 1, Math.round(((x - PAD.left) / plotW.value) * (n - 1))));
}
function key(e: KeyboardEvent) {
  const n = pts.value.length;
  if (!n) return;
  if (e.key === 'ArrowLeft') hover.value = Math.max(0, (hover.value ?? n) - 1);
  else if (e.key === 'ArrowRight') hover.value = Math.min(n - 1, (hover.value ?? -1) + 1);
  else return;
  e.preventDefault();
}
const shown = computed(() => (hover.value === null ? null : (pts.value[hover.value] ?? null)));
/** The tip beside the point, never over it: to its right in the chart's first half or so, else to its left. */
const tipStyle = computed(() => {
  if (hover.value === null) return {};
  const x = xOf(hover.value);
  return x < width.value * 0.6 ? { left: `${x + 10}px` } : { left: `${x - 10}px`, transform: 'translateX(-100%)' };
});

const summary = computed(() => {
  const ps = pts.value;
  if (!ps.length) return S.overTime;
  return S.chartSummary(dayLabel(ps[0]!.date, true), ps[0]!.words, dayLabel(ps[ps.length - 1]!.date, true), ps[ps.length - 1]!.words);
});

const kindMost = computed(() => Math.max(1, ...f.byKind.value.map((k) => k.words)));
</script>

<template>
  <div class="khaani-charts">
    <section class="khaani-chart-card" data-testid="khaani-words-chart">
      <header class="khaani-chart-head">
        <h3>{{ S.overTime }}</h3>
        <div class="khaani-views" role="group" :aria-label="S.spanLabel">
          <button v-for="s in SPANS" :key="s" type="button" :aria-pressed="f.span.value === s" :data-testid="`khaani-span:${s}`" @click="f.span.value = s">{{ S.span[s] }}</button>
        </div>
      </header>
      <div ref="box" class="khaani-chart">
        <p v-if="!f.words.value" class="khaani-muted">{{ S.counting }}</p>
        <template v-else>
          <svg :width="width" :height="HEIGHT" role="img" :aria-label="summary" tabindex="0" @pointermove="point" @pointerleave="hover = null" @keydown="key" @blur="hover = null">
            <g class="khaani-chart-grid">
              <template v-for="t in ticks" :key="t">
                <line :x1="PAD.left" :x2="PAD.left + plotW" :y1="yOf(t)" :y2="yOf(t)" />
                <text :x="PAD.left - 6" :y="yOf(t)" text-anchor="end" dominant-baseline="middle">{{ fmt(t) }}</text>
              </template>
              <text v-for="ft in feet" :key="ft.x" :x="ft.x" :y="HEIGHT - 6" :text-anchor="ft.anchor">{{ ft.label }}</text>
            </g>
            <path class="khaani-chart-area" :d="area" />
            <path class="khaani-chart-line" :d="line" />
            <template v-if="shown && hover !== null">
              <line class="khaani-chart-cross" :x1="xOf(hover)" :x2="xOf(hover)" :y1="PAD.top" :y2="PAD.top + plotH" />
              <circle class="khaani-chart-dot" :cx="xOf(hover)" :cy="yOf(shown.words)" r="4" />
            </template>
          </svg>
          <div v-if="shown" class="khaani-chart-tip" :style="tipStyle" data-testid="khaani-chart-tip">
            <span class="khaani-chart-tip-day">{{ dayLabel(shown.date, true) }}</span>
            <strong>{{ S.wordsN(shown.words) }}</strong>
            <span v-if="shown.added" class="khaani-muted">{{ S.writtenN(shown.added) }}</span>
          </div>
        </template>
      </div>
    </section>
    <section class="khaani-chart-card" data-testid="khaani-words-by-kind">
      <h3>{{ S.byKind }}</h3>
      <ul class="khaani-bars">
        <li v-for="k in f.byKind.value" :key="k.kind" :data-kind="k.kind">
          <span class="khaani-bar-label">{{ KIND[k.kind].many }}</span>
          <span class="khaani-bar-track"><span class="khaani-bar" :style="{ width: k.words ? `max(2px, ${(k.words / kindMost) * 100}%)` : 0 }" /></span>
          <span class="khaani-bar-value">{{ fmt(k.words) }}</span>
        </li>
      </ul>
    </section>
  </div>
</template>
