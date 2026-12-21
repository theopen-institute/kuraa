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
//     - type: list            the first list is the one shown (others are kept as written)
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
}

/**
 * Where a set's documents open when clicked: as a page, or in a peek over the page at its right or middle (0490); or in
 * a new tab or a new pane beside (0541), as ⌘- and ⌥-click open one.
 */
export const OPEN_AS = ['page', 'side-peek', 'center-peek', 'tab', 'beside'] as const;
export type OpenAs = (typeof OPEN_AS)[number];

/**
 * How much room the window has for where a document opens (0679): `wide`, panes side by side; `one-pane`, one pane seen
 * at a time (a new pane is a tab among the pane's); `phone`, a peek the window's width (one at its right and one in its
 * middle look alike).
 */
export type OpenRoom = 'wide' | 'one-pane' | 'phone';
/** A choice of where a document opens, and the others it stands for in this room (they open alike here). */
export interface OpenChoice {
  as: OpenAs;
  also: readonly OpenAs[];
}
/**
 * The choices Open in offers in a room (0679): only those that differ there. A set's choice is the workspace's, for
 * every window: one not offered here is shown as the one it opens like, and kept until another is chosen.
 */
export function openChoices(room: OpenRoom): OpenChoice[] {
  if (room === 'wide') return OPEN_AS.map((as) => ({ as, also: [] }));
  const page: OpenChoice = { as: 'page', also: [] };
  const tab: OpenChoice = { as: 'tab', also: ['beside'] };
  if (room === 'one-pane') return [page, { as: 'side-peek', also: [] }, { as: 'center-peek', also: [] }, tab];
  return [page, { as: 'side-peek', also: ['center-peek'] }, tab];
}
/** The choice offered in a room that a set's choice is shown as. */
export const openChoiceOf = (room: OpenRoom, open: OpenAs): OpenChoice =>
  openChoices(room).find((c) => c.as === open || c.also.includes(open)) ?? { as: open, also: [] };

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
  if (isInnate(key)) return { ...innateProperty(key), ...hidden };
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

function readList(v: unknown): ListView {
  const o = obj(v);
  const s = obj(o.sort);
  const sortKey = typeof s.key === 'string' && columnKey(s.key.trim()) ? s.key.trim() : null;
  return {
    body: o.body !== false,
    titleAt: titleAtOf(o.titleAt),
    hideFinished: o.hideFinished === true,
    open: OPEN_AS.includes(o.open as OpenAs) ? (o.open as OpenAs) : 'page',
    ...(o.openAdded === true ? { openAdded: true } : {}),
    filters: Array.isArray(o.filter) ? o.filter.map(readFilter).filter((f): f is Filter => !!f) : [],
    sort: sortKey ? { key: sortKey, descending: s.order === 'descending' } : null,
  };
}

/** A folder's set as its file says; what it does not say well is passed over. */
export function readSet(folder: string, text: string): DocumentSet {
  let v: unknown;
  try {
    v = parseDocument(text).toJS();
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
  return { folder, properties, list: list === undefined ? emptyList() : readList(list) };
}

/** A property as the file has it: only what is not as it would be taken to be. */
function propertyBody(p: Property): Record<string, unknown> {
  // An innate column: its key alone (and whether it is hidden), the rest Kuraa's.
  if (isInnate(p.key)) return p.hidden ? { key: p.key, hidden: true } : { key: p.key };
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
  if (l.sort) body.sort = { key: l.sort.key, order: l.sort.descending ? 'descending' : 'ascending' };
  return body;
}

const HEADER = '# Kuraa’s document set: this folder’s documents seen as one. Its properties are fields of\n# each document’s header (a default where a document has none); its views, how they are shown.\n';

/**
 * A folder's set file.
 *
 * Given the file as it is (`was`), only what changed is changed in it, as Compile's file is (0136): keys Kuraa does
 * not know, and comments outside what changed, are kept; of the views, only the first list is the set's to change,
 * every other as written, and what that list says that Kuraa does not know is kept in it.
 */
export function writeSet(s: DocumentSet, was?: string | null): string {
  const properties = s.properties.map(propertyBody);
  const list = listBody(s.list);
  const fresh = () => HEADER + stringify({ properties, views: [list] });
  if (!was) return fresh();
  const doc = parseDocument(was);
  if (doc.errors.length || !isMap(doc.contents)) return fresh();
  const before = readSet(s.folder, was);
  if (JSON.stringify(before.properties.map(propertyBody)) !== JSON.stringify(properties)) doc.set('properties', doc.createNode(properties));
  if (JSON.stringify(listBody(before.list)) !== JSON.stringify(list)) {
    const views = doc.get('views');
    const items = isSeq(views) ? (views.toJSON() as unknown[]) : [];
    const at = items.findIndex((x) => obj(x).type === 'list' || obj(x).type === undefined);
    // What the list says besides ours (a name, say) stays in it.
    const known = ['type', 'body', 'titleAt', 'hideFinished', 'open', 'openAdded', 'filter', 'sort'];
    const kept = at < 0 ? {} : Object.fromEntries(Object.entries(obj(items[at])).filter(([k]) => !known.includes(k)));
    const next = { ...list, ...kept };
    if (at < 0) items.unshift(next);
    else items[at] = next;
    doc.set('views', doc.createNode(items));
  }
  return doc.toString({ lineWidth: 0 });
}
