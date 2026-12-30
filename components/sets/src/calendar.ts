// A document set as a calendar (1117): each document on the day one of its dates says. Plain functions over records, as
// ./board's are; the days, weeks and months themselves are feature-kit's, as every calendar's.
import { addDays } from '@kuraa-writer/feature-kit';
import { isInnate } from './innate.js';
import type { DocumentSet, Property } from './set.js';
import { valueOf, type SetItem } from './values.js';

/** The properties a set's documents can be placed by: its dates, not those from the documents' histories, which nobody sets. */
export const datesOf = (set: DocumentSet): Property[] => set.properties.filter((p) => p.type === 'date' && !isInnate(p.key));

/** The date a set's calendar is by; null where it is shown as its list, or that property is a date no more. */
export const calendarOf = (set: DocumentSet): Property | null => datesOf(set).find((p) => p.key === set.calendar) ?? null;

/** The day a document is on: its date's, as written, or its default's where it has none of its own; null where that is no day. */
export function dayIn(item: SetItem, by: Property): string | null {
  const { value } = valueOf(item, by);
  // A day there is: not the 31st of June, which has none to be on.
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && addDays(value, 0) === value ? value : null;
}

/** The time of day written after a document's own date, HH:MM; null for a day alone. */
export function timeIn(item: SetItem, by: Property): string | null {
  const raw = item.fields[by.key];
  return typeof raw === 'string' ? /^\d{4}-\d{2}-\d{2}[ T](\d{2}:\d{2})/.exec(raw.trim())?.[1] ?? null : null;
}

/**
 * Documents by day, and those without one, each in the order given; but while that is the folder's (`byTime`), not a
 * sort's, a day's with a time of day come after the others, by it.
 */
export function byDay(items: readonly SetItem[], by: Property, byTime: boolean): { days: Map<string, SetItem[]>; undated: SetItem[] } {
  const days = new Map<string, SetItem[]>();
  const undated: SetItem[] = [];
  for (const item of items) {
    const day = dayIn(item, by);
    if (day === null) undated.push(item);
    else days.set(day, [...(days.get(day) ?? []), item]);
  }
  if (byTime) for (const list of days.values()) list.sort((a, b) => (timeIn(a, by) ?? '').localeCompare(timeIn(b, by) ?? ''));
  return { days, undated };
}
