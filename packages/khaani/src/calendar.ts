// A Khaani project's observations on a calendar (0602): each on the day it says it was observed (`khaani-date`, 0598),
// shown a month, a week or a list at a time. What the dashboard's calendar works out, apart from how it is drawn
// (./ObservationCalendar.vue), so it can be tested on its own. Days are YYYY-MM-DD, where the writer is (./words.ts).
import { addDays, weekStart } from './words.js';

export const CALENDAR_VIEWS = ['month', 'week', 'list'] as const;
export type CalendarView = (typeof CALENDAR_VIEWS)[number];

/** An observation as the calendar places it: its day, and its time of day where it says one. */
export interface Placed<D> {
  doc: D;
  day: string;
  /** HH:MM, or null for a day alone. */
  time: string | null;
}

/**
 * Where an observation goes on the calendar: the day it was observed (`khaani-date`), else the latest day its header
 * names (an import's `created`, 0570's `dated`); null where it names none, counted apart as undated.
 */
export function placeOf<D extends { observed?: string | null; dated?: string | null }>(doc: D): Placed<D> | null {
  const said = doc.observed ?? null;
  if (said) return { doc, day: said.slice(0, 10), time: said.length > 10 ? said.slice(11, 16) : null };
  return doc.dated ? { doc, day: doc.dated, time: null } : null;
}

/** Observations by day, each day's in the order they were observed (a time of day first, as it says; then by title). */
export function byDay<D extends { title: string; observed?: string | null; dated?: string | null }>(docs: readonly D[]): { days: Map<string, Placed<D>[]>; undated: D[] } {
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

/** The first day of the month a day is in. */
export const monthStart = (day: string): string => `${day.slice(0, 7)}-01`;

/** The day a number of months after `day` (before, below nought), its day of the month kept where the month has it, else its last. */
export function addMonths(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const first = new Date(y!, m! - 1 + n, 1);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return `${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, '0')}-${String(Math.min(d!, last)).padStart(2, '0')}`;
}

/** The days of a week, from the first of the week `day` is in (`firstDay`: 1 Monday … 7 Sunday). */
export function weekOf(day: string, firstDay: number): string[] {
  const start = weekStart(day, firstDay);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/**
 * A month as a calendar shows it: its weeks, whole (days of the months either side at their ends), from the week its
 * first day is in to the week its last is in: four to six of them.
 */
export function monthGrid(day: string, firstDay: number): string[][] {
  const first = monthStart(day);
  const month = first.slice(0, 7);
  const weeks: string[][] = [];
  for (let start = weekStart(first, firstDay); start.slice(0, 7) <= month || weeks.length === 0; start = addDays(start, 7)) {
    weeks.push(weekOf(start, firstDay));
    if (weeks.length > 6) break;
  }
  return weeks;
}

/** The days a view shows, first to last: a month's (its own days alone, for the list) or a week's. */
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
