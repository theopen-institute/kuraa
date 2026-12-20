// Notion's dates as days (0194, 0957). Notion writes a date property in the format chosen for it: Full date
// (`January 5, 2024`), M/D/Y, D/M/Y, Y/M/D, or Relative (`Today`, kept as words), a time after it or not. A date
// written with slashes is read by hand, never by the system: `05/01/2024` is 5 January where the property is D/M/Y and
// May 1 where it is M/D/Y, and the export does not say which. Each property's order is the one its own values say (a
// first number over 12: day first; a second: month first), else the one the rest of the export's say, else the
// person is asked in Import's dialog, the order of the system's locale suggested.
import type { ImportQuestion } from '@kuraa-writer/import/contract';
import { S } from './strings.js';

/** Which comes first in a date written with slashes: its day (D/M/Y) or its month (M/D/Y). */
export type DateOrder = 'dmy' | 'mdy';

/** A time after a date, as Notion writes one (`3:14 PM`, `15:14`). */
const TIME = String.raw`(?:\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AaPp][Mm])?)?`;
/** D/M/Y or M/D/Y. */
const SLASH = new RegExp(String.raw`^(\d{1,2})\/(\d{1,2})\/(\d{4})${TIME}$`);
/** Y/M/D. */
const YMD = new RegExp(String.raw`^(\d{4})\/(\d{1,2})\/(\d{1,2})${TIME}$`);

const words = (s: string) => s.replace(/^@/, '').trim();
const pad = (n: number) => String(n).padStart(2, '0');
/** A day by its numbers, or null where there is none such (a 13th month, 31 February). */
function dayOf(y: number, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1 || d > new Date(Date.UTC(y, m, 0)).getUTCDate()) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

/**
 * A date as Notion writes it (`January 5, 2024`, `Jan 5, 2024 3:14 PM`, `2024/01/05`, `05/01/2024`, `2024-01-05`) as
 * its day, or null; one written with slashes in `order` (month first where unsaid).
 */
export function day(s: string, order: DateOrder = 'mdy'): string | null {
  const t = words(s);
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const ymd = YMD.exec(t);
  if (ymd) return dayOf(Number(ymd[1]), Number(ymd[2]), Number(ymd[3]));
  const slash = SLASH.exec(t);
  if (slash) {
    const [a, b, y] = [Number(slash[1]), Number(slash[2]), Number(slash[3])];
    return order === 'dmy' ? dayOf(y, b, a) : dayOf(y, a, b);
  }
  // A month by its name: the system reads those alike everywhere.
  if (!/\d/.test(t) || !/[A-Za-z]{3}/.test(t)) return null;
  const ms = Date.parse(t);
  if (Number.isNaN(ms)) return null;
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** A date or a range of dates (`05/01/2024 → 08/01/2024`) as days, in `order`; its words where a part is no day. */
export function asDays(s: string, order: DateOrder = 'mdy'): string {
  const parts = s.split(/\s*→\s*/).filter(Boolean);
  const days = parts.map((p) => day(p, order));
  return days.length && days.every(Boolean) ? days.join(' → ') : words(s);
}

/** A value's dates written with slashes, day or month first: each one's first two numbers. */
const slashed = (values: readonly string[]) =>
  values.flatMap((v) => v.split(/\s*→\s*/)).map((v) => SLASH.exec(words(v))).filter((m) => m !== null).map((m) => [Number(m[1]), Number(m[2])] as const);

/** The order values say: day first where a first number is over 12, month first where a second is (the first that says); null where none says. */
export function toldOrder(values: readonly string[]): DateOrder | null {
  for (const [a, b] of slashed(values)) {
    if (a > 12 && b <= 12) return 'dmy';
    if (b > 12 && a <= 12) return 'mdy';
  }
  return null;
}

/** A value whose day the order changes (`05/01/2024`; not `05/05/2024`, nor `13/01/2024`): an example of what the person is asked. */
export function unclearIn(values: readonly string[]): string | null {
  for (const v of values.flatMap((x) => x.split(/\s*→\s*/))) {
    const m = SLASH.exec(words(v));
    if (m && Number(m[1]) <= 12 && Number(m[2]) <= 12 && Number(m[1]) !== Number(m[2])) return `${m[1]}/${m[2]}/${m[3]}`;
  }
  return null;
}

/**
 * Each property's order (`properties`: each one's values): its own values', else the one the rest of the export's
 * say (where they all say one), else `answer`, the person's. `unclear`: an example of a property's dates whose order is
 * still not known, to ask about; null where none is. Properties whose order changes nothing are not in `orders`.
 */
export function dateOrders<K>(properties: ReadonlyMap<K, readonly string[]>, answer?: DateOrder): { orders: Map<K, DateOrder>; unclear: string | null } {
  const told = new Map<K, DateOrder>();
  for (const [k, values] of properties) {
    const o = toldOrder(values);
    if (o) told.set(k, o);
  }
  const said = new Set(told.values());
  const export_ = said.size === 1 ? [...said][0]! : undefined;
  const orders = new Map<K, DateOrder>();
  let unclear: string | null = null;
  for (const [k, values] of properties) {
    const o = told.get(k) ?? export_ ?? answer;
    if (o) orders.set(k, o);
    else unclear ??= unclearIn(values);
  }
  return { orders, unclear };
}

/** The order of dates in a locale (`en-GB`: day first); month first where it cannot be told. */
export function localeOrder(locale?: string): DateOrder {
  try {
    const parts = new Intl.DateTimeFormat(locale, { year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(2024, 0, 5));
    const d = parts.findIndex((p) => p.type === 'day');
    const m = parts.findIndex((p) => p.type === 'month');
    return d >= 0 && m >= 0 && d < m ? 'dmy' : 'mdy';
  } catch {
    return 'mdy';
  }
}

/** What Import's dialog is asked (its id, which the answer comes back by). */
export const DATES_QUESTION = 'notion-dates';

/** The answer given, where one was. */
export const answered = (answers: Readonly<Record<string, string>> | undefined): DateOrder | undefined => {
  const a = answers?.[DATES_QUESTION];
  return a === 'dmy' || a === 'mdy' ? a : undefined;
};

/** The question, by an example of the dates (`05/01/2024`), the locale's order suggested. */
export function dateQuestion(example: string, locale?: string): ImportQuestion {
  const [a, b, y] = example.split('/').map(Number) as [number, number, number];
  return {
    id: DATES_QUESTION,
    text: S.datesAsk(example),
    choices: [
      { value: 'dmy', label: S.dayFirst(a, b, y) },
      { value: 'mdy', label: S.monthFirst(b, a, y) },
    ],
    suggested: localeOrder(locale),
  };
}
