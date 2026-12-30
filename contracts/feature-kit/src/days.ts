// Days on a calendar (1117): the plain arithmetic of days, weeks and months, one copy for every component that shows a
// calendar or counts by the day, so that their weeks begin on the same day and their months have the same weeks. A day
// is YYYY-MM-DD, where the writer is, never a moment: no time zone moves it.

/**
 * A day as YYYY-MM-DD, where this is (a Date's own day, not UTC's).
 * @since feature-kit 7.3
 */
export const dayString = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * The day `n` days after `day` (before, for below nought).
 * @since feature-kit 7.3
 */
export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return dayString(new Date(y!, m! - 1, d! + n));
}

/**
 * The day a number of months after `day` (before, below nought), its day of the month kept where the month has it, else its last.
 * @since feature-kit 7.3
 */
export function addMonths(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const last = new Date(y!, m! + n, 0).getDate();
  return dayString(new Date(y!, m! - 1 + n, Math.min(d!, last)));
}

/**
 * The day a week begins on, here: the language's own (Monday in most of the world, Sunday in some), where the browser
 * says; else Monday. 1 Monday … 7 Sunday, as `Intl.Locale`'s week info numbers them.
 * @since feature-kit 7.3
 */
export function firstDayOfWeek(language?: string): number {
  try {
    const l = new Intl.Locale(language ?? (typeof navigator === 'undefined' ? 'en' : navigator.language)) as Intl.Locale & { weekInfo?: { firstDay: number }; getWeekInfo?: () => { firstDay: number } };
    const day = l.getWeekInfo?.().firstDay ?? l.weekInfo?.firstDay;
    if (day && day >= 1 && day <= 7) return day;
  } catch {
    // A language the browser does not know: Monday.
  }
  return 1;
}

/**
 * The first day of the week `day` is in, the week beginning on `firstDay` (1 Monday … 7 Sunday).
 * @since feature-kit 7.3
 */
export function weekStart(day: string, firstDay = 1): string {
  const [y, m, d] = day.split('-').map(Number);
  const weekday = new Date(y!, m! - 1, d!).getDay() || 7;
  return addDays(day, -((weekday - firstDay + 7) % 7));
}

/**
 * The days of a week, from the first of the week `day` is in (`firstDay`: 1 Monday … 7 Sunday).
 * @since feature-kit 7.3
 */
export function weekOf(day: string, firstDay: number): string[] {
  const start = weekStart(day, firstDay);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

/**
 * The first day of the month a day is in.
 * @since feature-kit 7.3
 */
export const monthStart = (day: string): string => `${day.slice(0, 7)}-01`;

/**
 * The month a day is in as a calendar shows it: its weeks, whole (days of the months either side at their ends), from
 * the week its first day is in to the week its last is in: four to six of them.
 * @since feature-kit 7.3
 */
export function monthGrid(day: string, firstDay: number): string[][] {
  const first = monthStart(day);
  const month = first.slice(0, 7);
  const weeks: string[][] = [];
  for (let start = weekStart(first, firstDay); start.slice(0, 7) <= month && weeks.length < 6; start = addDays(start, 7)) weeks.push(weekOf(start, firstDay));
  return weeks;
}
