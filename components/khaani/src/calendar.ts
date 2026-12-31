// A Khaani project's observations on a calendar (0604): each on the day it says it was observed (`khaani-date`, 0598;
// its `dated`, 0602, a time of day after the day where it says one), shown a month or a week at a time. What the calendar works out, apart from how it is drawn
// (./ObservationCalendar.vue), so it can be tested on its own. Days are YYYY-MM-DD, where the writer is (feature-kit's days,
// whose weeks and months are every calendar's, 1117).
import { addDays, addMonths, dayString, monthStart, weekOf } from '@kuraa-writer/feature-kit';

export const CALENDAR_VIEWS = ['month', 'week'] as const;
export type CalendarView = (typeof CALENDAR_VIEWS)[number];

/** An observation as the calendar places it: its day, and its time of day where it says one. */
export interface Placed<D> {
  doc: D;
  day: string;
  /** HH:MM, or null for a day alone. */
  time: string | null;
}

/**
 * Where an observation goes on the calendar: the day it was observed (its `dated`: `2026-12-10`, `2026-12-10 14:30`);
 * null where it says none, counted apart as undated (0602 offers to date it from another field).
 */
export function placeOf<D extends { dated?: string | null }>(doc: D): Placed<D> | null {
  const said = doc.dated;
  if (!said || !/^\d{4}-\d{2}-\d{2}/.test(said)) return null;
  return { doc, day: said.slice(0, 10), time: said.length > 10 ? said.slice(11, 16) : null };
}

/** Observations by day, each day's in the order they were observed (a time of day first, as it says; then by title). */
export function byDay<D extends { title: string; dated?: string | null }>(docs: readonly D[]): { days: Map<string, Placed<D>[]>; undated: D[] } {
  const days = new Map<string, Placed<D>[]>();
  const undated: D[] = [];
  for (const doc of docs) {
    const at = placeOf(doc);
    if (!at) {
      undated.push(doc);
      continue;
    }
    days.set(at.day, [...(days.get(at.day) ?? []), at]);
  }
  for (const list of days.values()) list.sort((a, b) => (a.time ?? '').localeCompare(b.time ?? '') || a.doc.title.localeCompare(b.doc.title));
  return { days, undated };
}

/**
 * Field memos by day (1134): each on the days of the observations it was written from, once a day, by title. Those from
 * no dated observation are on none.
 */
export function memosByDay<D extends { title: string; path: string; from: readonly string[]; dated?: string | null }>(memos: readonly D[], observation: (path: string) => D | null | undefined): Map<string, D[]> {
  const days = new Map<string, D[]>();
  for (const memo of [...memos].sort((a, b) => a.title.localeCompare(b.title))) {
    const on = new Set(memo.from.map((path) => observation(path)).flatMap((o) => (o ? placeOf(o)?.day ?? [] : [])));
    for (const day of on) days.set(day, [...(days.get(day) ?? []), memo]);
  }
  return days;
}

/** The days a view shows, first to last: a month's (its own days alone) or a week's. */
export function span(view: CalendarView, day: string, firstDay: number): { from: string; to: string } {
  if (view === 'week') {
    const w = weekOf(day, firstDay);
    return { from: w[0]!, to: w[6]! };
  }
  const from = monthStart(day);
  return { from, to: addDays(addMonths(from, 1), -1) };
}

/** Where ‹ and › go from a day, in a view: a week or a month either side. */
export const step = (view: CalendarView, day: string, n: number): string => (view === 'week' ? addDays(day, 7 * n) : addMonths(day, n));

/** A day of the Field list (0606): its day (null: one said nowhere), and its observations, latest first. */
export interface JournalDay<D> {
  day: string | null;
  entries: (Placed<D> & { undated: boolean })[];
}

/**
 * Observations as the Field list runs (0606): the latest first, each under the day it was observed, a time of day
 * before none; one not dated under the day it last changed (`undated`, so it can say so), else under none, last. At
 * most `limit` observations, the latest.
 */
export function journalOf<D extends { title: string; dated?: string | null; changed?: string | null }>(docs: readonly D[], limit = Infinity): JournalDay<D>[] {
  const placed = docs.map((doc) => {
    const at = placeOf(doc);
    if (at) return { ...at, undated: false };
    const changed = doc.changed ? new Date(doc.changed) : null;
    return { doc, day: changed && !Number.isNaN(changed.getTime()) ? dayString(changed) : '', time: null, undated: true };
  });
  const desc = (a: string, b: string) => (a === b ? 0 : !a ? 1 : !b ? -1 : a < b ? 1 : -1);
  placed.sort((a, b) => desc(a.day, b.day) || desc(a.time ?? '', b.time ?? '') || a.doc.title.localeCompare(b.doc.title));
  const out: JournalDay<D>[] = [];
  for (const x of placed.slice(0, limit)) {
    const day = x.day || null;
    const last = out.at(-1);
    if (last && last.day === day) last.entries.push(x);
    else out.push({ day, entries: [x] });
  }
  return out;
}
