// A document set's values (0142): a header field read as its property's type,
// the property's default where a document has none, and which documents a
// list's conditions keep and in what order. Plain functions over records, the
// same on the host and in the page, knowing nothing of where the records come
// from (a folder of documents today).
import type { Filter, Op, Property, PropertyType, Sort, Value } from './set.js';
import { isInnate } from './innate.js';

/** A moment in a document's history (0166): when (ISO 8601, UTC) and who was credited with it, by name. */
export interface Stamp {
  date: string;
  by: string[];
}

/** A document's history as the list shows it: its first change (made) and its last; null where it has none (never committed). */
export interface FileHistory {
  created: Stamp | null;
  modified: Stamp | null;
  /** Everyone credited with any change of it, newest first: where it was asked for (Search's `by:`, 0203). */
  people?: string[];
}

/** A document of a set, as the list shows it: its own title and text, and its header's fields as YAML has them. */
export interface SetItem {
  path: string;
  /** Its header's `title`, if it has one. */
  title: string | null;
  /** Its header's fields, every one (a property's, or not). */
  fields: { [key: string]: unknown };
  /** What a reader reads of it, the start of it. */
  body: string;
  /** How many images there are in that start, where there are any: said in words, not shown. */
  images?: number;
  /** Its history (0166), where the set shows a column from it. */
  history?: FileHistory;
  /** Not a document but a file shown as it is (1108: a picture, a PDF): its title the one it was given, else its name; the fields it was given (0766, 1115), and none of the set's defaults. */
  file?: true;
}

const DATE = /^(\d{4}-\d{2}-\d{2})/;
const TRUE = /^(true|yes|on|x|y|1)$/i;
const FALSE = /^(false|no|off|n|0|)$/i;

/** A field's value (as YAML has it) as a property of this type takes it; null where it is not one. */
export function coerce(raw: unknown, type: PropertyType): Value {
  if (raw === undefined || raw === null) return null;
  switch (type) {
    case 'checkbox':
      if (typeof raw === 'boolean') return raw;
      if (typeof raw === 'number') return raw !== 0;
      if (typeof raw === 'string') return TRUE.test(raw.trim()) ? true : FALSE.test(raw.trim()) ? false : null;
      return null;
    case 'number': {
      if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
      if (typeof raw === 'string' && raw.trim() && Number.isFinite(Number(raw.replace(/[,_ ]/g, '')))) return Number(raw.replace(/[,_ ]/g, ''));
      return null;
    }
    case 'date': {
      if (raw instanceof Date) return Number.isNaN(raw.getTime()) ? null : raw.toISOString().slice(0, 10);
      const s = String(raw).trim();
      return DATE.exec(s)?.[1] ?? (s || null);
    }
    case 'tags': {
      const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(',') : [raw];
      const out = [...new Set(list.filter((x) => x !== null && typeof x !== 'object').map((x) => String(x).trim()).filter(Boolean))];
      return out.length ? out : null;
    }
    default: {
      if (Array.isArray(raw)) return raw.map(String).join(', ') || null;
      if (typeof raw === 'object') return null;
      const s = String(raw);
      return s === '' ? null : s;
    }
  }
}

/** A property's value for a document: its field's, else the property's default (`imputed`: taken, not written). */
export function valueOf(item: Pick<SetItem, 'fields' | 'history' | 'file'>, p: Property): { value: Value; imputed: boolean } {
  if (item.file && isInnate(p.key)) return { value: null, imputed: false };
  if (isInnate(p.key)) {
    const stamp = p.key.startsWith('file.created') ? item.history?.created : item.history?.modified;
    const value = !stamp ? null : p.key.endsWith('-by') ? stamp.by.join(', ') || null : stamp.date;
    return { value, imputed: false };
  }
  if (Object.prototype.hasOwnProperty.call(item.fields, p.key) && item.fields[p.key] !== null && item.fields[p.key] !== undefined) {
    return { value: coerce(item.fields[p.key], p.type), imputed: false };
  }
  // A file that is not a document has the fields it was given (1115), and takes none by default.
  return item.file ? { value: null, imputed: false } : { value: p.default, imputed: true };
}

/** Whether a document is finished (0165): a checkbox that `finishes` is checked for it, written or by default. */
export function isFinished(item: Pick<SetItem, 'fields' | 'file'>, properties: readonly Property[]): boolean {
  return properties.some((p) => p.type === 'checkbox' && p.finishes && valueOf(item, p).value === true);
}

/**
 * A date's field given another day (1117): what is written after its day (a time: `2026-12-10 14:30`) kept after the new
 * one, so that a document moved to another day, or its day picked in a field that shows the day alone, keeps its time.
 */
export function onDay(raw: unknown, day: string): string {
  const said = typeof raw === 'string' ? raw.trim() : '';
  return DATE.test(said) ? day + said.slice(10) : day;
}

/** A value as it is written in a field that has `raw` now: a date's day as `onDay` gives it, any other as it is. */
export const asWritten = (raw: unknown, type: PropertyType, value: Value): Value =>
  type === 'date' && typeof value === 'string' && DATE.exec(value)?.[1] === value ? onDay(raw, value) : value;

/** What a person typed into a property's field, as its value (null: nothing). */
export function parseInput(text: string, type: PropertyType): Value {
  const t = text.trim();
  if (!t) return null;
  if (type === 'number') {
    const n = Number(t.replace(/[,_ ]/g, ''));
    return Number.isFinite(n) ? n : null;
  }
  return coerce(t, type);
}

/** A value as a field shows it. */
export function shown(v: Value): string {
  if (v === null) return '';
  if (Array.isArray(v)) return v.join(', ');
  return String(v);
}

/** A choice's options and the values documents have for it (or tags), each once: what to offer as it is typed. */
export function usedValues(items: readonly Pick<SetItem, 'fields'>[], key: string, type: PropertyType, options: readonly string[] = []): string[] {
  const out = new Set(options);
  for (const i of items) {
    const v = coerce(i.fields[key], type);
    for (const x of Array.isArray(v) ? v : v === null ? [] : [String(v)]) if (x) out.add(x);
  }
  return [...out];
}

/** What kind of value a field has, guessed from the documents that have it: for adding it to a set as a property. */
export function guessType(values: unknown[]): PropertyType {
  const present = values.filter((v) => v !== null && v !== undefined);
  if (!present.length) return 'text';
  if (present.every((v) => typeof v === 'boolean')) return 'checkbox';
  if (present.every((v) => typeof v === 'number')) return 'number';
  if (present.every((v) => Array.isArray(v))) return 'tags';
  if (present.every((v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.trim()))) return 'date';
  return 'text';
}

/** The kinds of value a condition can be on: a property's type, or the document's own title and text. */
export type FilterKind = PropertyType | 'title' | 'body';

/** The ways a condition compares, for each kind of value, in the order they are offered. */
export function opsFor(kind: FilterKind): Op[] {
  switch (kind) {
    case 'checkbox':
      return ['checked', 'unchecked'];
    case 'number':
      return ['is', 'is-not', 'lt', 'le', 'gt', 'ge', 'empty', 'not-empty'];
    case 'date':
      return ['is', 'lt', 'gt', 'le', 'ge', 'empty', 'not-empty'];
    case 'select':
      return ['is', 'is-not', 'empty', 'not-empty'];
    case 'tags':
      return ['contains', 'not-contains', 'empty', 'not-empty'];
    default:
      return ['contains', 'not-contains', 'is', 'is-not', 'empty', 'not-empty'];
  }
}

/** Whether a condition compares with a value of its own (not `checked`, `empty`…). */
export const needsValue = (op: Op): boolean => !['checked', 'unchecked', 'empty', 'not-empty'].includes(op);

/**
 * A date's day: a moment's (a time with it, as an innate column's, 0166) as it is here, else the date as written (one
 * YAML made a Date, as it was written: in UTC); null where it is not one. A set's filters and Search's conditions (0203)
 * read days alike.
 */
export function dayOf(v: unknown): string | null {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString().slice(0, 10);
  if (typeof v !== 'string') return null;
  if (v.includes('T') && !Number.isNaN(Date.parse(v))) {
    const d = new Date(v);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  return DATE.exec(v.trim())?.[1] ?? null;
}

const isEmpty = (v: Value) => v === null || v === '' || (Array.isArray(v) && !v.length);
const lower = (v: Value) => (Array.isArray(v) ? v.map((x) => x.toLowerCase()) : String(v ?? '').toLowerCase());

/** What a condition is on, for one document: its kind and value; null where the set has no such property. */
export function subject(item: SetItem, key: string, properties: readonly Property[], titleOf: (item: SetItem) => string): { kind: FilterKind; value: Value } | null {
  if (key === 'title') return { kind: 'title', value: titleOf(item) };
  if (key === 'body') return { kind: 'body', value: item.body };
  const p = properties.find((x) => x.key === key);
  return p ? { kind: p.type, value: valueOf(item, p).value } : null;
}

/**
 * Whether a document holds to a condition. A condition on a property the set no longer has, one that cannot be
 * made on its kind of value, or one waiting for its value, keeps every document: the list never empties because a
 * condition is half made.
 */
export function holds(item: SetItem, f: Filter, properties: readonly Property[], titleOf: (item: SetItem) => string): boolean {
  const s = subject(item, f.key, properties, titleOf);
  if (!s || !opsFor(s.kind).includes(f.op)) return true;
  const v = s.value;
  if (f.op === 'checked') return v === true;
  if (f.op === 'unchecked') return v !== true;
  if (f.op === 'empty') return isEmpty(v);
  if (f.op === 'not-empty') return !isEmpty(v);
  if (f.value === null || f.value === '' || (Array.isArray(f.value) && !f.value.length)) return true;
  const want = Array.isArray(f.value) ? f.value.join(', ') : f.value;
  if (s.kind === 'number') {
    const a = typeof v === 'number' ? v : null;
    const b = typeof want === 'number' ? want : Number(want);
    if (!Number.isFinite(b)) return true;
    if (f.op === 'is') return a === b;
    if (f.op === 'is-not') return a !== b;
    if (a === null) return false;
    return f.op === 'lt' ? a < b : f.op === 'le' ? a <= b : f.op === 'gt' ? a > b : f.op === 'ge' ? a >= b : true;
  }
  if (s.kind === 'date') {
    const a = typeof v === 'string' ? dayOf(v) : null;
    const b = DATE.exec(String(want))?.[1];
    if (!b) return true;
    if (f.op === 'is') return a === b;
    if (a === null) return false;
    return f.op === 'lt' ? a < b : f.op === 'le' ? a <= b : f.op === 'gt' ? a > b : f.op === 'ge' ? a >= b : true;
  }
  const w = String(want).toLowerCase().trim();
  if (s.kind === 'tags') {
    const tags = lower(v) as string[] | string;
    const has = Array.isArray(tags) ? tags.includes(w) : false;
    return f.op === 'contains' ? has : f.op === 'not-contains' ? !has : true;
  }
  const text = lower(v) as string;
  if (f.op === 'contains') return text.includes(w);
  if (f.op === 'not-contains') return !text.includes(w);
  if (f.op === 'is') return text.trim() === w;
  if (f.op === 'is-not') return text.trim() !== w;
  return true;
}

/** The documents every condition holds for. */
export function filtered(items: readonly SetItem[], filters: readonly Filter[], properties: readonly Property[], titleOf: (item: SetItem) => string): SetItem[] {
  return items.filter((i) => filters.every((f) => holds(i, f, properties, titleOf)));
}

/**
 * The fields a new document of a set is given so that it is shown where it was added (0278): for each condition on
 * one of the set's properties that names a value it holds for (`checked`, `unchecked`, `is`, `contains`, `le`, `ge`),
 * that value, where the document would not already hold to it by default (a default is never written). A condition
 * that names no one value (`is-not`, `lt`, `empty`…), or is on the title or the text, or on a column from history,
 * is left as it is: the document may not be shown until someone sets what it asks for.
 */
export function fieldsFor(filters: readonly Filter[], properties: readonly Property[], title = ''): Record<string, Value> {
  const fields: Record<string, Value> = {};
  const item = (): SetItem => ({ path: '', title, fields, body: '' });
  const titleOf = () => title;
  for (const f of filters) {
    const p = properties.find((x) => x.key === f.key);
    if (!p || isInnate(p.key) || holds(item(), f, properties, titleOf)) continue;
    let value: Value = null;
    if (f.op === 'checked' || f.op === 'unchecked') value = f.op === 'checked';
    else if (f.op === 'is' || f.op === 'le' || f.op === 'ge') value = coerce(f.value, p.type);
    else if (f.op === 'contains') {
      const want = coerce(f.value, p.type);
      // A tag added to those it has (its default's too, which writing the field would otherwise take away).
      const had = valueOf(item(), p).value;
      value = p.type === 'tags' && Array.isArray(want) ? [...new Set([...(Array.isArray(had) ? had : []), ...want])] : want;
    }
    if (isEmpty(value)) continue;
    const held = filters.filter((g) => g !== f && holds(item(), g, properties, titleOf));
    const was = fields[p.key];
    fields[p.key] = value;
    // Only what makes it hold and undoes none that held: of two conditions at odds, the first is kept.
    if (!holds(item(), f, properties, titleOf) || !held.every((g) => holds(item(), g, properties, titleOf))) {
      if (was === undefined) delete fields[p.key];
      else fields[p.key] = was;
    }
  }
  return fields;
}

/**
 * The fields a new document of a set is given: what the conditions set, and the value of the column of the board it is
 * added in (1116), over what they set of that field; none written where the document has that value by default.
 */
export function newFields(filters: readonly Filter[], properties: readonly Property[], title: string, column?: { key: string; value: Value }): Record<string, Value> {
  const fields = fieldsFor(filters, properties, title);
  const p = column && properties.find((x) => x.key === column.key);
  if (!p || isInnate(p.key)) return fields;
  const value = coerce(column.value, p.type);
  if (JSON.stringify(value) === JSON.stringify(p.default)) delete fields[p.key];
  else fields[p.key] = value;
  return fields;
}

/** The sort a column's heading pressed asks for: by it, then the other way (what comes after it kept), then none (the folder's order again). */
export const nextSort = (sort: Sort | null, key: string): Sort | null => (sort?.key !== key ? { key, descending: false } : sort.descending ? null : { ...sort, descending: true });

/** A sort by this field, the way the last went; what came after it kept, but where it is this one (1122). */
export const sortedBy = (sort: Sort | null, key: string): Sort => ({ key, descending: sort?.descending ?? false, ...(sort?.then && sort.then.key !== key ? { then: sort.then } : {}) });

/** A sort without the fields there are no longer: by what came after, where the first is gone (1122). */
export function sortWithin(sort: Sort | null, has: (key: string) => boolean): Sort | null {
  if (!sort) return null;
  const then = sort.then && has(sort.then.key) ? sort.then : null;
  if (!has(sort.key)) return then;
  return { key: sort.key, descending: sort.descending, ...(then ? { then } : {}) };
}

/**
 * In a sort's order (those without a value last, whichever way; a box not checked is unchecked), those alike by it in its
 * `then`'s (1122), else as they came (the folder's order).
 */
export function sorted(items: readonly SetItem[], sort: Sort | null, properties: readonly Property[], titleOf: (item: SetItem) => string): SetItem[] {
  if (!sort) return [...items];
  const rank = (v: Value): number | string | null => {
    if (isEmpty(v)) return null;
    if (typeof v === 'boolean') return v ? 1 : 0;
    if (typeof v === 'number') return v;
    return Array.isArray(v) ? v.join(', ') : v;
  };
  const by = [sort, ...(sort.then ? [sort.then] : [])];
  const keyed = items.map((item, at) => ({
    item,
    at,
    ranks: by.map(({ key }) => {
      const s = subject(item, key, properties, titleOf);
      // A box not checked is unchecked, never without a value (as `unchecked` holds for it): else, with no default, the
      // checked always came first whichever way.
      return rank(s?.kind === 'checkbox' ? s.value === true : (s?.value ?? null));
    }),
  }));
  keyed.sort((a, b) => {
    for (const [i, { descending }] of by.entries()) {
      const x = a.ranks[i]!;
      const y = b.ranks[i]!;
      if (x === null && y === null) continue;
      if (x === null || y === null) return x === null ? 1 : -1;
      const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: 'base' });
      if (c) return descending ? -c : c;
    }
    return a.at - b.at;
  });
  return keyed.map((k) => k.item);
}
