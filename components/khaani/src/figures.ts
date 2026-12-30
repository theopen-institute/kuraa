// A Khaani project's figures, at the top of its dashboard (0570, 0606): its words (how many, written today, this week,
// days written in a row: the host's PROJECT_WORDS, worked out by ./words.ts) and its codes. Asked again as the host
// says something changed, no more than once in a few seconds (each save says so as you type).
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue';
import { dayString, firstDayOfWeek, weekStart } from '@kuraa-writer/feature-kit';
import type { PageContext } from '@kuraa-writer/page-kit';
import type { ProjectView } from './project.js';
import { PROJECT_WORDS } from './routes.js';
import { lastWords } from './store.js';
import { daysInARow, writtenBetween, type ProjectWordsDay } from './words.js';

/** How often, at most, the words are counted again while the project changes. */
const AGAIN_MS = 5000;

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

  /** The project's codes (step 2: Coding in use, the project given a code). */
  const codes = computed(() => (p.root.value ? p.codes.value.length : null));

  return { words, today, writtenToday, writtenThisWeek, inARow, codes };
}

export type Figures = ReturnType<typeof useFigures>;
