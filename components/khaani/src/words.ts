// A Khaani project's words (0570, the dashboard's figures): how many there are, how many were written each day, and
// what the dashboard makes of them (written today, this week, days written in a row). The host counts them
// (./wordlog.ts); this is what both halves share, and what the page works out. And a day in words, as the dashboard's
// Field list heads its days (0606).

/** A day's words in a project's documents: `net`, how many more there are (fewer, below nought); `added`, written (a rewrite counting too). */
export interface ProjectWordsDay {
  /** YYYY-MM-DD, the day where it was written. */
  date: string;
  net: number;
  added: number;
}

/** A day as YYYY-MM-DD, where this is (a Date's own day, not UTC's). */
export const dayString = (d: Date): string => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The day `n` days after `day` (before, for below nought). */
export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return dayString(new Date(y!, m! - 1, d! + n));
}

/**
 * The day a week begins on, here: the language's own (Monday in most of the world, Sunday in some), where the browser
 * says; else Monday. 1 Monday … 7 Sunday, as `Intl.Locale`'s week info numbers them.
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

/** The first day of the week `today` is in, the week beginning on `firstDay` (1 Monday … 7 Sunday). */
export function weekStart(today: string, firstDay = 1): string {
  const [y, m, d] = today.split('-').map(Number);
  const weekday = new Date(y!, m! - 1, d!).getDay() || 7;
  return addDays(today, -((weekday - firstDay + 7) % 7));
}

/** The words written from a day on (that day too), to another (that day too; none: every day after). */
export const writtenBetween = (days: readonly ProjectWordsDay[], from: string, to?: string): number =>
  days.reduce((n, d) => (d.date >= from && (!to || d.date <= to) ? n + d.added : n), 0);

/** Days written in a row, to today: today too where words were written today, else to yesterday (today is not over). */
export function daysInARow(days: readonly ProjectWordsDay[], today: string): number {
  const written = new Set(days.filter((d) => d.added > 0).map((d) => d.date));
  let day = written.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (written.has(day)) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
/** A day of the month with its ending: 1st, 2nd, 3rd, 4th, 11th, 22nd. */
const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;

/**
 * A day as it is said, by how far it is from today (0606), as a new document's name says its moment (0273: date-fns'
 * formatRelative, without the time of day): 'Today', 'Yesterday', 'Tomorrow'; two to six days ago, 'Tuesday' in this
 * week and 'Last Friday' in the week before; else 'March 3rd', and 'March 3rd, 2025' in another year. Days are
 * YYYY-MM-DD, where the writer is.
 */
export function spokenDay(day: string, today: string): string {
  const at = (d: string) => {
    const [y, m, n] = d.split('-').map(Number);
    return new Date(y!, m! - 1, n!);
  };
  const a = at(day);
  const now = at(today);
  const diff = Math.round((a.getTime() - now.getTime()) / 86_400_000);
  if (diff === 0) return 'Today';
  if (diff === -1) return 'Yesterday';
  if (diff === 1) return 'Tomorrow';
  if (diff >= -6 && diff < -1) return a.getDay() < now.getDay() ? WEEKDAYS[a.getDay()]! : `Last ${WEEKDAYS[a.getDay()]}`;
  if (diff > 1 && diff < 7) return WEEKDAYS[a.getDay()]!;
  const date = `${MONTHS[a.getMonth()]} ${ordinal(a.getDate())}`;
  return a.getFullYear() === now.getFullYear() ? date : `${date}, ${a.getFullYear()}`;
}
