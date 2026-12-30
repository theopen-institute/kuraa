// A document set as a board (1116): a column for each value of one of its choices, a card in it for each document that
// has that value. Plain functions over records, as ./values has them.
import type { DocumentSet, Property } from './set.js';
import { usedValues, valueOf, type SetItem } from './values.js';

/** The properties a set's documents can be grouped by: its choices. */
export const groupers = (set: DocumentSet): Property[] => set.properties.filter((p) => p.type === 'select');

/** The property a set's board is grouped by; null where it is shown as its list, or that property is a choice no more. */
export const boardOf = (set: DocumentSet): Property | null => groupers(set).find((p) => p.key === set.board) ?? null;

/** A column of a board: its value (null: the documents that have none), and its documents in the set's order. */
export interface BoardColumn {
  value: string | null;
  items: SetItem[];
}

/** The column a document is in: its value's, its default's where it has none of its own. */
export function columnOf(item: SetItem, by: Property): string | null {
  const { value } = valueOf(item, by);
  return typeof value === 'string' ? value : null;
}

/**
 * Whether a document can be put in a column: any value's; the one without a value only where the choice has no default,
 * as a document whose value is taken away has the default's.
 */
export const takesDocuments = (by: Property, value: string | null): boolean => value !== null || by.default === null;

/**
 * A board's columns: the choice's options in their order, then the other values in use, then one for the documents
 * without a value, where there are some (or no other column). `all` says which values are in use, `shown` which
 * documents are in the columns, so that a filter empties a column but never takes it away.
 */
export function boardColumns(by: Property, all: readonly SetItem[], shown: readonly SetItem[]): BoardColumn[] {
  const values = new Set<string | null>(usedValues(all, by.key, by.type, by.options));
  if (typeof by.default === 'string' && all.some((i) => columnOf(i, by) === by.default)) values.add(by.default);
  if (!values.size || shown.some((i) => columnOf(i, by) === null)) values.add(null);
  return [...values].map((value) => ({ value, items: shown.filter((i) => columnOf(i, by) === value) }));
}
