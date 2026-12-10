// A Khaani project's figures, on its dashboard (0570): its words (how many, written today, this week, days written in a
// row, the words there were each day: the host's PROJECT_WORDS, worked out by ./words.ts), its codes and their passages,
// and its words by kind. Asked again as the host says something changed, no more than once in a few seconds (each save
// says so as you type).
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue';
import type { PageContext } from '@kuraa-writer/page-kit';
import { KINDS } from './method.js';
import type { ProjectView } from './project.js';
import { PROJECT_WORDS } from './routes.js';
import { lastWords } from './store.js';
import { addDays, daysInARow, dayString, firstDay, firstDayOfWeek, weekStart, wordsOverTime, writtenBetween, type ProjectWordsDay } from './words.js';

/** How often, at most, the words are counted again while the project changes. */
const AGAIN_MS = 5000;

/** The chart's spans: the last 30 days, the last year, since the first words. */
export const SPANS = ['month', 'year', 'all'] as const;
export type Span = (typeof SPANS)[number];

export function useFigures(ctx: PageContext, p: ProjectView) {
  // Drawn at once from what they were when last shown here (0603), while they are counted again.
  const words = shallowRef<{ total: number; days: ProjectWordsDay[] } | null>(lastWords.get(p.folder) ?? null);
  /** Today, here: moved on at midnight by the next count. */
  const today = ref(dayString(new Date()));

  let asked = 0;
  let last = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;
  async function count() {
    const n = ++asked;
    last = Date.now();
    try {
      const r = await ctx.route(PROJECT_WORDS, { query: { folder: p.folder } });
      if (n === asked) {
        words.value = r;
        lastWords.set(p.folder, r);
        today.value = dayString(new Date());
      }
    } catch {
      // Not a project (yet), or the host busy: the figures stay as they were, or say nothing.
    }
  }
  /** Counted again: at once where it was not just now, else once the few seconds are up. */
  function again() {
    if (timer) return;
    const wait = Math.max(0, last + AGAIN_MS - Date.now());
    timer = setTimeout(() => {
      timer = null;
      void count();
    }, wait);
  }
  void count();
  const stop = ctx.onMessage(again);
  onBeforeUnmount(() => {
    stop();
    if (timer) clearTimeout(timer);
    asked++;
  });

  const week = computed(() => weekStart(today.value, firstDayOfWeek()));
  const days = computed(() => words.value?.days ?? []);
  const writtenToday = computed(() => writtenBetween(days.value, today.value, today.value));
  const writtenThisWeek = computed(() => writtenBetween(days.value, week.value));
  const inARow = computed(() => daysInARow(days.value, today.value));

  /** The project's codes, and the passages coded with them (step 2: Coding in use, the project given a code). */
  const codes = computed(() => (p.root.value ? p.codes.value.length : null));
  const passages = computed(() => p.codes.value.reduce((n, c) => n + (p.counts.value[c.id] ?? 0), 0));

  /** Each kind's words, in the method's order. */
  const byKind = computed(() => KINDS.map((kind) => ({ kind, words: p.ofKind(kind).reduce((n, d) => n + (d.words ?? 0), 0) })));

  const span = ref<Span>('month');
  /** The chart's days: the span's, from the project's first words where they came later; a week at the least. */
  const points = computed(() => {
    const w = words.value;
    if (!w) return [];
    const back = span.value === 'month' ? 29 : span.value === 'year' ? 364 : Infinity;
    const first = firstDay(w.days) ?? today.value;
    const spanStart = Number.isFinite(back) ? addDays(today.value, -back) : first;
    let from = spanStart > first ? spanStart : first;
    const weekAgo = addDays(today.value, -6);
    if (from > weekAgo) from = weekAgo;
    return wordsOverTime(w.total, w.days, from, today.value);
  });

  return { words, today, week, writtenToday, writtenThisWeek, inARow, codes, passages, byKind, span, points };
}

export type Figures = ReturnType<typeof useFigures>;
