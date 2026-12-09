// A Khaani project's words (0570, the dashboard's figures): how many there are, how many were written each day, and
// what the dashboard makes of them (written today, this week, days written in a row, the words there were on each day).
// The host counts them (./wordlog.ts); this is what both halves share, and what the page works out.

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

/** A day of the chart: the words there were at its end, and those written on it. */
export interface WordsPoint {
  date: string;
  words: number;
  added: number;
}

/**
 * The words there were at the end of each day from `from` to `today`, from those there are now (`total`) and how many
 * more each day made (`net`): each day's, today's less what the days after it made. A day before the first counted
 * (or before the project was) is nought, never below.
 */
export function wordsOverTime(total: number, days: readonly ProjectWordsDay[], from: string, today: string): WordsPoint[] {
  const byDay = new Map(days.map((d) => [d.date, d]));
  // What the days after `today` made (a commit dated ahead of this clock): already in the total.
  let words = total - days.reduce((n, d) => (d.date > today ? n + d.net : n), 0);
  const out: WordsPoint[] = [];
  for (let day = today; day >= from; day = addDays(day, -1)) {
    const d = byDay.get(day);
    out.push({ date: day, words: Math.max(0, words), added: d?.added ?? 0 });
    words -= d?.net ?? 0;
  }
  return out.reverse();
}

/** The first day words were written in the project; null for none. */
export const firstDay = (days: readonly ProjectWordsDay[]): string | null =>
  days.reduce<string | null>((first, d) => (d.added > 0 || d.net !== 0) && (!first || d.date < first) ? d.date : first, null);
