// A document set (docs/decisions/0142-document-sets.md): a folder whose
// documents are seen as one, kept in a file in it, `.kuraa-set.yml`, plain
// YAML that moves with the folder and is read by whoever reads it:
//
//   # Kuraa's document set: …
//   properties:               fields of each document's header, shown as columns
//     - key: done             the header field
//       name: Done            what the column is called (the key, if not said)
//       type: checkbox        checkbox, text, number, date, select or tags
//       default: false        what a document without the field is taken to have
//       finishes: true        a checkbox's: checked, the document is finished (0165)
//       page: true            shown under each document's title, and edited there (0375)
//       hidden: true          not a column of the list, its settings kept (0437)
//     - key: priority
//       type: select
//       options: [low, high]  a select's choices (any value used is offered too)
//     - key: file.modified    a column of each document's own (0166), from its history: file.created,
//                             file.created-by, file.modified, file.modified-by (no header field has a `.`)
//   views:
//     - type: board           the documents as cards, a column for each value of a choice (1116)
//       group: priority       the choice, by its key
//       shown: true           the board shown, not the list (unsaid: the list; one with no choice of that key, the list)
//     - type: calendar        the documents on the days of a month, by one of their dates (1117)
//       date: due             the date, by its key
//       shown: true           the calendar shown (one view at a time: the first said to be; one with no such date, the list)
//     - type: list            the first list, whose filters and sort are the others' too (others are kept as written)
//       body: true            each document's text below its title
//       titleAt: 1            the title's place among the columns: after the first (0, unsaid: first)
//       hideFinished: true    finished documents not shown (unsaid: shown, faint; 0165)
//       open: side-peek       a document clicked opened in a peek over the page, side-peek or center-peek
//                             (0490), or in a new tab (tab) or a new pane beside (beside; 0541)
//                             (unsaid: in place of the set, as a page)
//       openAdded: true       a document added by Return opened at once, where a click opens it (1002; unsaid: the
//                             field kept for the next, Return again to open it, 0902)
//       filter:               only the documents every condition holds for
//         - key: done
//           op: unchecked
//       sort:                 none: the folder's order, as arranged
//         key: priority
//         order: descending
//
// The set says what its documents are taken to have; it never writes them. A
// document's field is written only when someone sets it (an edit in the list),
// and a property taken away from the set leaves every document's field as it
// was: added again, it shows them again. The title is each document's own
// (its header's `title`), always shown, never a property.
//
// What the file says is read as forgivingly as it can be: a property or
// condition that does not make sense is passed over, not refused, so a file
// written by hand, or by a newer Kuraa, still shows what it can.
import { isMap, isSeq, parseDocument, stringify } from 'yaml';
// (A default is read as documents' fields are: ./values imports only types from here.)
import { coerce } from './values.js';
import { S } from './strings.js';
import { INNATE, isInnate, type InnateKey } from './innate.js';

export { INNATE, isInnate, type InnateKey };

export const SET_FILE = '.kuraa-set.yml';

export const PROPERTY_TYPES = ['checkbox', 'text', 'number', 'date', 'select', 'tags'] as const;
export type PropertyType = (typeof PROPERTY_TYPES)[number];

/** A property's value, as the set works with it: a checkbox's boolean, a number, a text, a select's choice or a date (YYYY-MM-DD), tags; null for none. */
export type Value = boolean | number | string | string[] | null;

export interface Property {
  /** The header field: letters, digits, `_` and `-`. */
  key: string;
  /** What its column is called. */
  name: string;
  type: PropertyType;
  /** What a document without the field is taken to have (null: nothing). */
  default: Value;
  /** A select's choices, as the set names them. */
  options: string[];
  /** A checkbox's (0165): checked, its document is finished, drawn faint and hidden where the list says. */
  finishes: boolean;
  /** Shown on the line under each document's title, and edited there (0375); absent, not. A header field's alone. */
  page?: boolean;
  /** Not shown as a column of the list, its settings kept (0437): still filtered and sorted by, and under the title where `page`. */
  hidden?: boolean;
}

/** How a condition compares (by the kind of value: OPS). */
export const OPS = ['checked', 'unchecked', 'is', 'is-not', 'contains', 'not-contains', 'lt', 'le', 'gt', 'ge', 'empty', 'not-empty'] as const;
export type Op = (typeof OPS)[number];

/** A condition the documents shown hold to: a property's key, or `title` or `body` (the document's own). */
export interface Filter {
  key: string;
  op: Op;
  value: Value;
}

export interface Sort {
  /** A property's key, or `title`. */
  key: string;
  descending: boolean;
  /** Those alike by it, by this (1122). */
  then?: { key: string; descending: boolean };
}

/**
 * Where a set's documents open when clicked: as a page, or in a peek over the page at its right or middle (0490); or in
 * a new tab or a new pane beside (0541), as ⌘- and ⌥-click open one; or in a new window (1016).
 */
export const OPEN_AS = ['page', 'side-peek', 'center-peek', 'tab', 'beside', 'window'] as const;
export type OpenAs = (typeof OPEN_AS)[number];

/** The list (0142): each document a row, its title and properties, its text below where `body` says. */
export interface ListView {
  body: boolean;
  /** How many columns come before the title (0: it comes first; more than there are: last). */
  titleAt: number;
  /** Finished documents (a checkbox that `finishes` checked, 0165) not shown; else shown, faint. */
  hideFinished: boolean;
  /** Where a document clicked opens (0490, 0541): as a page, in place of the set; in a peek over it; a tab; a pane beside. */
  open: OpenAs;
  /** A document added by Return opened at once, where `open` says (1002); else the field kept for the next (0388). */
  openAdded?: boolean;
  filters: Filter[];
  sort: Sort | null;
}

export interface DocumentSet {
  /** The folder ('' the top level), without a trailing `/`. */
  folder: string;
  properties: Property[];
  list: ListView;
  /** Shown as a board (1116), by the key of the choice its columns are the values of; absent, as its list. */
  board?: string;
  /** Shown as a calendar (1117), by the key of the date its documents are placed by; absent, not. Never with `board`. */
  calendar?: string;
}

/** Keys the set keeps for each document's own: never a property. */
export const OWN_KEYS = ['title', 'body'] as const;

/** A header field's key as a set may name it. */
export const KEY = /^[A-Za-z0-9_][A-Za-z0-9_-]{0,59}$/;

/** An innate column, as a property: a date's (when) or a text's (by whom), named as Kuraa names it. */
export const innateProperty = (key: InnateKey): Property => ({ key, name: S.innate[key], type: key.endsWith('-by') ? 'text' : 'date', default: null, options: [], finishes: false });
/** A key a column, a condition or a sort may be on: a header field's, or an innate column's. */
export const columnKey = (key: string): boolean => KEY.test(key) || isInnate(key);

/** A key for a property's name: `Due date` → `due-date` (empty if nothing of it will do). */
export function keyFor(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/, '');
}

/** A name for a field's key, as a column is called: `due-date` → `Due date`. */
export function nameFor(key: string): string {
  const words = key.replace(/[-_]+/g, ' ').trim();
  return words ? words[0]!.toUpperCase() + words.slice(1) : key;
}

export const emptyList = (): ListView => ({ body: true, titleAt: 0, hideFinished: false, open: 'page', filters: [], sort: null });
export const emptySet = (folder: string): DocumentSet => ({ folder, properties: [], list: emptyList() });

const folderOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');

/** The folder a set's file makes a set ('' the top), or null if the path is not one. */
export function setFolder(path: string): string | null {
  if (path === SET_FILE) return '';
  return path.endsWith(`/${SET_FILE}`) ? folderOf(path) : null;
}

/** A folder's set file. */
export const setFileOf = (folder: string): string => (folder ? `${folder}/${SET_FILE}` : SET_FILE);

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const words = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : null);

/** A property as the file says it; null where it cannot be one. */
export function readProperty(v: unknown): Property | null {
  const o = obj(v);
  const key = typeof o.key === 'string' ? o.key.trim() : '';
  const hidden = o.hidden === true ? { hidden: true } : {};
  // An innate column: Kuraa's but for its name, which is the set's to say.
  if (isInnate(key)) return { ...innateProperty(key), ...(words(o.name) ? { name: words(o.name)! } : {}), ...hidden };
  if (!KEY.test(key) || (OWN_KEYS as readonly string[]).includes(key)) return null;
  const type = PROPERTY_TYPES.includes(o.type as PropertyType) ? (o.type as PropertyType) : 'text';
  const options = Array.isArray(o.options) ? [...new Set(o.options.map(words).filter((x): x is string => !!x))] : [];
  return { key, name: words(o.name) ?? key, type, default: 'default' in o ? coerce(o.default, type) : null, options, finishes: type === 'checkbox' && o.finishes === true, ...(o.page === true ? { page: true } : {}), ...hidden };
}

/** A condition as the file says it; null where it cannot be one. */
export function readFilter(v: unknown): Filter | null {
  const o = obj(v);
  const key = typeof o.key === 'string' ? o.key.trim() : '';
  if (!columnKey(key) || !OPS.includes(o.op as Op)) return null;
  const value = o.value;
  return {
    key,
    op: o.op as Op,
    value: value === undefined || value === null ? null : Array.isArray(value) ? value.map(String) : typeof value === 'object' ? null : (value as boolean | number | string),
  };
}

/** A title's place as said: a whole number, not below 0 (else 0, first). */
export const titleAtOf = (v: unknown): number => (typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : 0);

/** A sort's key and which way, as the file says them; null where it says none. */
function sortKeyOf(v: unknown): { key: string; descending: boolean } | null {
  const s = obj(v);
  const key = typeof s.key === 'string' ? s.key.trim() : '';
  return columnKey(key) ? { key, descending: s.order === 'descending' } : null;
}
function readSort(v: unknown): Sort | null {
  const sort = sortKeyOf(v);
  const then = sort && sortKeyOf(obj(v).then);
  return sort && then && then.key !== sort.key ? { ...sort, then } : sort;
}
const sortBody = (s: { key: string; descending: boolean }) => ({ key: s.key, order: s.descending ? 'descending' : 'ascending' });

function readList(v: unknown): ListView {
  const o = obj(v);
  return {
    body: o.body !== false,
    titleAt: titleAtOf(o.titleAt),
    hideFinished: o.hideFinished === true,
    open: OPEN_AS.includes(o.open as OpenAs) ? (o.open as OpenAs) : 'page',
    ...(o.openAdded === true ? { openAdded: true } : {}),
    filters: Array.isArray(o.filter) ? o.filter.map(readFilter).filter((f): f is Filter => !!f) : [],
    sort: readSort(o.sort),
  };
}

/** The views shown in the list's place, each with the property it is by: a board's choice (1116), a calendar's date (1117). */
const SHOWN_BY = { board: 'group', calendar: 'date' } as const;
type ShownView = keyof typeof SHOWN_BY;
export const viewType = (v: unknown): ShownView | null => {
  const { type } = obj(v);
  return type === 'board' || type === 'calendar' ? type : null;
};
/** Whether a view is one of those, and shown. */
const isShown = (v: unknown): boolean => viewType(v) !== null && obj(v).shown === true;
/** What a set is shown as in the list's place; null for its list. */
const shownAs = (s: DocumentSet): { type: ShownView; by: string } | null =>
  s.board !== undefined ? { type: 'board', by: s.board } : s.calendar !== undefined ? { type: 'calendar', by: s.calendar } : null;

/** A place in a file two devices changed at once, both versions kept between git's marks (the kernel's mergeLines): the first of them caught. */
const BOTH_KEPT = /^<{7}(?: .*)?\n((?:(?!\|{7}|={7}).*\n)*)(?:\|{7}.*\n(?:(?!={7}).*\n)*)?={7}\n(?:(?!>{7}).*\n)*>{7}.*(?:\n|$)/gm;
/**
 * A set's file with one version of each place two devices changed at once, the first (1026): the marks are no YAML, so
 * what they were in, a list's sort say, was passed over, and the file written afresh at its next change. The first on
 * every device, as every device makes the merge alike; the next change of the set leaves no marks. None are made since merge version 14 (1087, ./merge.ts).
 */
export const settled = (text: string): string => text.replace(BOTH_KEPT, '$1');

/** A folder's set as its file says; what it does not say well is passed over. */
export function readSet(folder: string, text: string): DocumentSet {
  let v: unknown;
  try {
    v = parseDocument(settled(text)).toJS();
  } catch {
    v = null;
  }
  const o = obj(v);
  const seen = new Set<string>();
  const properties = (Array.isArray(o.properties) ? o.properties.map(readProperty) : []).filter((p): p is Property => {
    if (!p || seen.has(p.key)) return false;
    seen.add(p.key);
    return true;
  });
  const views = Array.isArray(o.views) ? o.views : [];
  const list = views.find((x) => obj(x).type === 'list' || obj(x).type === undefined);
  const view = views.find(isShown);
  const type = viewType(view);
  const by = type && obj(view)[SHOWN_BY[type]];
  return { folder, properties, list: list === undefined ? emptyList() : readList(list), ...(type && typeof by === 'string' && KEY.test(by) ? { [type]: by } : {}) };
}

/** A property as the file has it: only what is not as it would be taken to be. */
function propertyBody(p: Property): Record<string, unknown> {
  // An innate column: its key (its name where the set calls it otherwise, and whether it is hidden), the rest Kuraa's.
  if (isInnate(p.key)) return { key: p.key, ...(p.name !== innateProperty(p.key).name ? { name: p.name } : {}), ...(p.hidden ? { hidden: true } : {}) };
  const body: Record<string, unknown> = { key: p.key };
  if (p.name !== p.key) body.name = p.name;
  body.type = p.type;
  if (p.default !== null && !(Array.isArray(p.default) && !p.default.length)) body.default = p.default;
  if (p.type === 'select' && p.options.length) body.options = p.options;
  if (p.type === 'checkbox' && p.finishes) body.finishes = true;
  if (p.page) body.page = true;
  if (p.hidden) body.hidden = true;
  return body;
}

function listBody(l: ListView): Record<string, unknown> {
  const body: Record<string, unknown> = { type: 'list' };
  if (!l.body) body.body = false;
  if (l.titleAt > 0) body.titleAt = l.titleAt;
  if (l.hideFinished) body.hideFinished = true;
  if (l.open !== 'page') body.open = l.open;
  if (l.openAdded) body.openAdded = true;
  if (l.filters.length) body.filter = l.filters.map((f) => (f.value === null || f.value === '' ? { key: f.key, op: f.op } : { key: f.key, op: f.op, value: f.value }));
  if (l.sort) body.sort = { ...sortBody(l.sort), ...(l.sort.then ? { then: sortBody(l.sort.then) } : {}) };
  return body;
}

const HEADER = '# Kuraa’s document set: this folder’s documents seen as one. Its properties are fields of\n# each document’s header (a default where a document has none); its views, how they are shown.\n';

/**
 * A folder's set file.
 *
 * Given the file as it is (`was`), only what changed is changed in it, as Compile's file is (0136): keys Kuraa does
 * not know, and comments outside what changed, are kept; of the views, only the first list, the board and the
 * calendar are the set's to change, every other as written, and what those say that Kuraa does not know is kept in them.
 * The board or the calendar goes before the list, whose last lines (its filters, its sort) are what is changed most: two
 * devices, one choosing the board as the other sorts the list, change lines that do not touch, and both are kept (1116).
 */
export function writeSet(s: DocumentSet, was?: string | null): string {
  const properties = s.properties.map(propertyBody);
  const list = listBody(s.list);
  const as = shownAs(s);
  const view = as && { type: as.type, [SHOWN_BY[as.type]]: as.by, shown: true };
  const fresh = () => HEADER + stringify({ properties, views: view ? [view, list] : [list] });
  if (!was) return fresh();
  const doc = parseDocument(settled(was));
  if (doc.errors.length || !isMap(doc.contents)) return fresh();
  const before = readSet(s.folder, was);
  if (JSON.stringify(before.properties.map(propertyBody)) !== JSON.stringify(properties)) doc.set('properties', doc.createNode(properties));
  const views = doc.get('views');
  const items = isSeq(views) ? (views.toJSON() as unknown[]) : [];
  if (JSON.stringify(listBody(before.list)) !== JSON.stringify(list)) {
    const at = items.findIndex((x) => obj(x).type === 'list' || obj(x).type === undefined);
    // What the list says besides ours (a name, say) stays in it.
    const known = ['type', 'body', 'titleAt', 'hideFinished', 'open', 'openAdded', 'filter', 'sort'];
    const kept = at < 0 ? {} : Object.fromEntries(Object.entries(obj(items[at])).filter(([k]) => !known.includes(k)));
    const next = { ...list, ...kept };
    if (at < 0) items.unshift(next);
    else items[at] = next;
    doc.set('views', doc.createNode(items));
  }
  if (JSON.stringify(shownAs(before)) !== JSON.stringify(as)) {
    // The one of its kind shown, else one there is; the others stay, not shown.
    const ofKind = (x: unknown) => as !== null && viewType(x) === as.type;
    const shownAt = items.findIndex((x) => ofKind(x) && isShown(x));
    const at = shownAt >= 0 ? shownAt : items.findIndex(ofKind);
    items.forEach((x, i) => {
      if (i !== at && !isShown(x)) return;
      const { shown: _, ...kept } = obj(x);
      items[i] = i === at ? { ...kept, ...view } : kept;
    });
    if (view && at < 0) items.unshift(view);
    doc.set('views', doc.createNode(items));
  }
  return doc.toString({ lineWidth: 0 });
}
