// The outline's columns and its sort (1118): which are shown, how wide each is (1131), and which of them it is sorted by. One choice for every
// folder, kept in this browser, as the folder view last shown is; the workspace's own fields may be columns too, once
// chosen. Sorted as a set's list is (sets' contract), by the values shown.
import type { Property, SetItem, Sort } from '@kuraa-writer/sets/contract';
import { nextSort, sorted } from '@kuraa-writer/sets/contract';
import { browserStorage } from '@kuraa-writer/feature-kit/storage';
import { S } from './strings.js';

/** The words' column: counted, no field of the header (none has a `.` in its key). */
export const WORDS = 'file.words';
/** The target's field of the header. */
export const TARGET = 'target-words';

/** What is shown until columns are chosen: every one but the workspace's own fields. */
const USUAL = ['label', 'status', 'keywords', WORDS, TARGET];

const KEY = 'kuraa:outline';

export interface Outline {
  /** The columns shown, by key; one of another workspace's fields kept, unseen here. */
  columns: string[];
  sort: Sort | null;
  /** Each column's share of the row, by key (the title's too), once an edge of one was dragged; those hidden since kept. None: the usual ones. */
  widths: { [key: string]: number };
}

const column = (key: string, name: string, type: Property['type']): Property => ({ key, name, type, default: null, options: [], finishes: false });

/** Every column there is to show, in their order, the title before them: the fields by what they are called here (`names`), then the workspace's own. */
export const columnsOf = (names: { [key: string]: string }, own: readonly Property[]): Property[] => [
  column('label', names.label ?? S.columns.label, 'text'),
  column('status', names.status ?? S.columns.status, 'text'),
  column('keywords', S.columns.keywords, 'tags'),
  column(WORDS, S.columns.words, 'number'),
  column(TARGET, S.columns.target, 'number'),
  ...own,
];

/** The narrowest a column is drawn, in px. */
export const NARROWEST = 48;
/** A column's usual share where the others were given theirs: a number's or a box's, and any other's. */
const SHARE = { small: 8, other: 14 };
const isSmall = (c: Property) => c.type === 'number' || c.type === 'checkbox';

/** The row's grid: the title's column, then those shown, each its share where any was dragged; else a number's or a box's in px (the headings' text is smaller than the rows'), the rest shares. */
export function tracksOf(shown: readonly Property[], widths: Outline['widths']): string {
  if (!Object.keys(widths).length) return ['minmax(150px, 3fr)', ...shown.map((c) => (c.key === TARGET ? '90px' : isSmall(c) ? '78px' : 'minmax(0, 2fr)'))].join(' ');
  return [{ share: widths.title ?? 2 * SHARE.other }, ...shown.map((c) => ({ share: widths[c.key] ?? (isSmall(c) ? SHARE.small : SHARE.other) }))].map(({ share }) => `minmax(${NARROWEST}px, ${share}fr)`).join(' ');
}

/** The columns' shares once the edge after the `at`-th is moved by `by` px, from their widths in px as it was taken hold of: the two it is between share theirs differently, none narrower than NARROWEST. */
export function edgeMoved(keys: readonly string[], px: readonly number[], at: number, by: number): Outline['widths'] {
  const all = px.reduce((a, b) => a + b, 0);
  const d = Math.min(Math.max(by, NARROWEST - px[at]!), px[at + 1]! - NARROWEST);
  const next = px.map((w, i) => (i === at ? w + d : i === at + 1 ? w - d : w));
  return Object.fromEntries(keys.map((k, i) => [k, Math.round((next[i]! * 1000) / all) / 10]));
}

/** The outline as it was left in this browser. */
export function readOutline(): Outline {
  try {
    const v = JSON.parse(browserStorage().local.get(KEY) ?? '{}') as { columns?: unknown; sort?: { key?: unknown; descending?: unknown } | null; widths?: unknown } | null;
    return {
      columns: Array.isArray(v?.columns) ? v.columns.filter((k): k is string => typeof k === 'string') : USUAL,
      sort: typeof v?.sort?.key === 'string' ? { key: v.sort.key, descending: v.sort.descending === true } : null,
      widths: Object.fromEntries(Object.entries(v?.widths && typeof v.widths === 'object' ? v.widths : {}).filter((w): w is [string, number] => typeof w[1] === 'number' && w[1] > 0)),
    };
  } catch {
    return { columns: USUAL, sort: null, widths: {} };
  }
}
export const keepOutline = (o: Outline) => browserStorage().local.set(KEY, JSON.stringify(o));

/** A column shown, or hidden: the sort by it goes with it, as nothing would say it. */
export const toggled = (o: Outline, key: string): Outline =>
  o.columns.includes(key) ? { ...o, columns: o.columns.filter((k) => k !== key), sort: o.sort?.key === key ? null : o.sort } : { ...o, columns: [...o.columns, key] };

/** A heading pressed: sorted by it, the other way, then the folder's own order again. */
export const headed = (o: Outline, shown: Sort | null, key: string): Outline => ({ ...o, sort: nextSort(shown, key) });

/**
 * The rows in a sort's order (none: as they came, the folder's). A row without a value comes last, as in a set: a folder
 * has its title and its words, another file its title.
 */
export const inOrder = (rows: readonly SetItem[], sort: Sort | null, columns: readonly Property[]): SetItem[] =>
  sorted(rows, sort, columns, (r) => r.title ?? r.path);
