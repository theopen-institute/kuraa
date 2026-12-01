// Searching by a document's properties (0201): conditions typed in the search field beside its words, such as
// `words:>2000`, `tag:harbour`, `status:draft`, `due:<2026-12`, `-label:red`. Each is on what Search keeps of a file as
// it indexes it (its facts: its header's fields, its words, its title and type), and, for a document in a set, on what
// the set takes its fields to be (a property's type, its default where the document has none: @kuraa/sets' contract).
//
// Pure functions: what a query's conditions are, and whether a file's facts hold to them. Nothing here reads files.
import { coerce, valueOf, type FileHistory, type Property, type Value } from '@kuraa/sets/contract';
import type { Json } from '@kuraa/feature-kit/host';
import { fold } from './analyze.js';

/** What Search keeps of a file to search it by its properties, as it indexes it. */
export interface Facts {
  /** Its header's fields (null: its type has no header), each as YAML has it, made plain data. */
  fields: { [key: string]: Json } | null;
  /** Its words, as its type counts them (null: a type without prose). */
  words: number | null;
  /** A document's title (null: none). */
  title: string | null;
  /** Its type's id and what it is called (null: a file of no type). */
  type: string | null;
  typeLabel: string | null;
}

/** How a condition compares: `:` (is, has, contains; a date in that day, month or year), or by order. */
export type Comparison = ':' | '<' | '<=' | '>' | '>=';

export interface Condition {
  /** A property's key as it was typed: a built-in's, or a header field's (`header.<key>` for one named as a built-in). */
  key: string;
  op: Comparison;
  /** What it compares with, as typed ('' while it is being typed: the condition keeps every file). */
  value: string;
  /** A range's end (`words:1000..5000`), the start being `value`. */
  to?: string;
  /** `-key:value`: the files it does not hold for. */
  not: boolean;
}

/** Properties from a file's history (0166, as a set's columns from it): when it was made and last changed, by whom, and everyone who changed it. */
export const HISTORY = ['created', 'modified', 'created-by', 'modified-by', 'by'] as const;
/**
 * Properties every file has, named as Search names them. `tag` is a document's keywords (pandoc's, which Document
 * details and Scrivener's import write, 0094) and its `tags` (as Notion's import and others write them), together.
 */
export const BUILT_IN = ['words', 'title', 'tag', 'in', 'type', 'has', ...HISTORY] as const;
export type BuiltIn = (typeof BUILT_IN)[number];
/** A set's names for the history's columns (0166), taken as Search's. */
const ALIASES: { [key: string]: BuiltIn } = { 'file.created': 'created', 'file.modified': 'modified', 'file.created-by': 'created-by', 'file.modified-by': 'modified-by' };
/** A key as a built-in's (in any case, or as a set names it), else null. */
const builtIn = (key: string): BuiltIn | null => {
  const k = key.toLowerCase();
  return (BUILT_IN as readonly string[]).includes(k) ? (k as BuiltIn) : (ALIASES[k] ?? null);
};
/** Whether conditions need the files' histories: one on a property from it, or on whether a file has one. */
export const needsHistory = (conditions: readonly Condition[]): boolean =>
  conditions.some((c) => (HISTORY as readonly string[]).includes(c.key) || (c.key === 'has' && (HISTORY as readonly string[]).includes(builtIn(c.value) ?? '')));
/** A header field named as a built-in is reached by this before its key. */
export const HEADER_PREFIX = 'header.';
/** The fields read as a document's tags. */
const TAG_FIELDS = ['keywords', 'tags'];

/**
 * A condition in a query: `-`? key `:` comparison? value, the value in quotes (straight or typographic, closed or
 * still being typed) or up to the next space. At the start of the query or after a space.
 */
const CONDITION = /(^|\s)(-?)([\p{L}\p{N}_][\p{L}\p{N}_.-]*):(<=|>=|<|>)?("[^"]*"?|“[^”]*”?|„[^“”]*[“”]?|«[^»]*»?|[^\s]*)/gu;
const UNQUOTE = /^["“„«]|["”“»]$/g;
const RANGE = /^(.+?)\.\.(.+)$/;

/**
 * The conditions in a query, and the query without them (each taken out, a space in its place, so the words left are
 * searched for as before). `known`: whether a key is a property here (a header field some file has, or a set's); a
 * `key:value` whose key is not one is left as words, so `10:30` and `note: x` are searched for as typed.
 */
export function takeConditions(q: string, known: (key: string) => boolean): { conditions: Condition[]; rest: string } {
  const conditions: Condition[] = [];
  const rest = q.replace(CONDITION, (all: string, before: string, minus: string, key: string, op: string | undefined, raw: string) => {
    const named = builtIn(key);
    if (!named && !(key.startsWith(HEADER_PREFIX) && key.length > HEADER_PREFIX.length) && !known(key)) return all;
    const value = raw.replace(UNQUOTE, '').trim();
    const range = !op ? RANGE.exec(value) : null;
    conditions.push({ key: named ?? key, op: (op as Comparison | undefined) ?? ':', value: range ? range[1]!.trim() : value, ...(range ? { to: range[2]!.trim() } : {}), not: minus === '-' });
    return `${before} `;
  });
  return { conditions, rest };
}

/** A file whose facts are checked; with its history where a condition is on it. */
export interface Fact extends Facts {
  path: string;
  history?: FileHistory | null;
}

const lower = (s: string) => fold(s.normalize('NFKC').toLowerCase());
const folderOf = (path: string) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '');
const extensionOf = (path: string) => (/\.([^./]+)$/.exec(path)?.[1] ?? '');
const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1).replace(/\.[^.]*$/, '');
const isEmpty = (v: unknown) => v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length);

/** A header field of a file, by its key, or, failing that, by its key in another case. */
function fieldOf(fields: Facts['fields'], key: string): Json | undefined {
  if (!fields) return undefined;
  if (Object.prototype.hasOwnProperty.call(fields, key)) return fields[key];
  const k = key.toLowerCase();
  const found = Object.keys(fields).find((x) => x.toLowerCase() === k);
  return found === undefined ? undefined : fields[found];
}

/** A file's value for a key: a built-in's, else its header field's as its set takes it (its type, its default) or as YAML has it. */
export function valueFor(f: Fact, key: string, set: readonly Property[] | null): unknown {
  switch (key) {
    case 'words':
      return f.words;
    case 'title':
      return f.title ?? nameOf(f.path);
    case 'tag': {
      const all = TAG_FIELDS.flatMap((k) => (coerce(propertyValue(f, k, set), 'tags') as string[] | null) ?? []);
      return [...new Set(all)];
    }
    case 'created':
      return f.history?.created?.date ?? null;
    case 'modified':
      return f.history?.modified?.date ?? null;
    case 'created-by':
      return f.history?.created?.by.join(', ') ?? null;
    case 'modified-by':
      return f.history?.modified?.by.join(', ') ?? null;
    case 'by':
      return f.history?.people?.join(', ') ?? null;
  }
  const field = key.startsWith(HEADER_PREFIX) ? key.slice(HEADER_PREFIX.length) : key;
  return propertyValue(f, field, set);
}

function propertyValue(f: Fact, key: string, set: readonly Property[] | null): unknown {
  const p = set?.find((x) => x.key === key) ?? set?.find((x) => x.key.toLowerCase() === key.toLowerCase());
  if (p && f.fields) return valueOf({ fields: f.fields }, p).value;
  return fieldOf(f.fields, key);
}

const TRUE = /^(true|yes|on|checked|x)$/i;
const FALSE = /^(false|no|off|unchecked)$/i;
const asNumber = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v.replace(/[,_ ]/g, ''))) ? Number(v.replace(/[,_ ]/g, '')) : null);

const pad = (n: number) => String(n).padStart(2, '0');
/** A day as written, here (not in UTC): YYYY-MM-DD. */
const dayString = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const daysBefore = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - n);

/** A date's day: a moment's (a time with it) as it is here, else the date as written; null where it is not one. */
function dayOf(v: unknown): string | null {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString().slice(0, 10);
  if (typeof v !== 'string') return null;
  if (v.includes('T') && !Number.isNaN(Date.parse(v))) return dayString(new Date(v));
  return /^(\d{4}-\d{2}-\d{2})/.exec(v.trim())?.[1] ?? null;
}

const AGO = /^(\d{1,4})\s*([dwmy])$/i;
/**
 * The days a typed date stands for, its first and last, here: a day (2026-11-20), a month (2026-11) or a year
 * (2026); today, yesterday; this or last week (from Monday), month or year; or up to today from some days, weeks,
 * months or years ago (7d, 2w, 3m, 1y). Null where it is none of these.
 */
export function period(typed: string, today: Date = new Date()): [string, string] | null {
  const t = typed.trim().toLowerCase();
  let m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(t);
  if (m) {
    const y = Number(m[1]);
    if (m[3]) return [t, t];
    if (m[2]) return [`${m[1]}-${m[2]}-01`, `${m[1]}-${m[2]}-${pad(new Date(y, Number(m[2]), 0).getDate())}`];
    return [`${m[1]}-01-01`, `${m[1]}-12-31`];
  }
  const day = dayString(today);
  const monday = daysBefore(today, (today.getDay() + 6) % 7);
  switch (t) {
    case 'today':
      return [day, day];
    case 'yesterday': {
      const y = dayString(daysBefore(today, 1));
      return [y, y];
    }
    case 'this-week':
      return [dayString(monday), dayString(daysBefore(monday, -6))];
    case 'last-week':
      return [dayString(daysBefore(monday, 7)), dayString(daysBefore(monday, 1))];
    case 'this-month':
      return period(day.slice(0, 7));
    case 'last-month':
      return period(dayString(new Date(today.getFullYear(), today.getMonth() - 1, 1)).slice(0, 7));
    case 'this-year':
      return period(day.slice(0, 4));
    case 'last-year':
      return period(String(today.getFullYear() - 1));
  }
  m = AGO.exec(t);
  if (!m) return null;
  const n = Number(m[1]);
  const unit = m[2]!;
  const from =
    unit === 'd' ? daysBefore(today, n) : unit === 'w' ? daysBefore(today, 7 * n) : unit === 'm' ? new Date(today.getFullYear(), today.getMonth() - n, today.getDate()) : new Date(today.getFullYear() - n, today.getMonth(), today.getDate());
  return [dayString(from), day];
}

/**
 * How a value compares with what was typed, by order (`<`, `<=`, `>`, `>=`), or null where they cannot be
 * compared. A date's period is taken whole: before November is before its first day, after it after its last.
 */
function compare(v: unknown, op: Exclude<Comparison, ':'>, typed: string, today: Date): boolean | null {
  const p = period(typed, today);
  const day = p ? dayOf(v) : null;
  if (p && day !== null) return op === '<' ? day < p[0] : op === '<=' ? day <= p[1] : op === '>' ? day > p[1] : day >= p[0];
  const a = asNumber(v);
  const b = asNumber(typed);
  if (a === null || b === null) return null;
  return op === '<' ? a < b : op === '<=' ? a <= b : op === '>' ? a > b : a >= b;
}

/** Whether one value (not a list) is what `key:value` asks for. */
function matches(v: unknown, typed: string, whole: boolean, today: Date): boolean {
  if (typeof v === 'boolean') return TRUE.test(typed) ? v : FALSE.test(typed) ? !v : false;
  if (typeof v === 'number') return asNumber(typed) === v;
  const p = period(typed, today);
  const day = p ? dayOf(v) : null;
  if (p && day !== null) return p[0] <= day && day <= p[1];
  if (typeof v !== 'string') return false;
  // A list's item is the whole of it; a text holds what was typed.
  return whole ? lower(v.trim()) === lower(typed) : lower(v).includes(lower(typed));
}

/** Whether a value holds to a condition, its `-` aside. */
function holdsFor(v: unknown, c: Condition, today: Date): boolean {
  if (c.to !== undefined) return !!compare(v, '>=', c.value, today) && !!compare(v, '<=', c.to, today);
  if (c.op !== ':') return !!compare(v, c.op, c.value, today);
  if (Array.isArray(v)) return v.some((x) => matches(x, c.value, true, today));
  return matches(v, c.value, false, today);
}

/**
 * Whether a file holds to a condition. `set`: the properties of the set it is in, if it is a document of one. A
 * condition still waiting for its value keeps every file, so what is found does not empty as a key is typed.
 */
export function holds(f: Fact, c: Condition, set: readonly Property[] | null, today: Date = new Date()): boolean {
  if (!c.value && c.op === ':' && c.to === undefined) return true;
  let yes: boolean;
  switch (c.key) {
    case 'in': {
      const folder = lower(folderOf(f.path));
      const want = lower(c.value.replace(/^\/+|\/+$/g, ''));
      yes = c.op === ':' && (folder === want || folder.startsWith(`${want}/`) || folder.split('/').includes(want));
      break;
    }
    case 'type': {
      // Its extension, or a word of its type's id or name from its start: `md`, `markdown`, `pandoc`.
      const want = lower(c.value).replace(/^\./, '');
      const words = [f.type, f.typeLabel].flatMap((x) => (x ? lower(x).split(/[^\p{L}\p{N}]+/u) : []));
      yes = c.op === ':' && (lower(extensionOf(f.path)) === want || lower(f.type ?? '') === want || words.some((w) => w.startsWith(want)));
      break;
    }
    case 'has':
      yes = c.op === ':' && !isEmpty(valueFor(f, builtIn(c.value) ?? c.value, set));
      break;
    default: {
      const v = valueFor(f, c.key, set);
      yes = !isEmpty(v) && holdsFor(v, c, today);
    }
  }
  return c.not ? !yes : yes;
}

/** The properties a file's conditions are on, with its values for them, as the results show them beside it. */
export function shownValues(f: Fact, conditions: readonly Condition[], set: readonly Property[] | null): { key: string; value: string }[] {
  const out: { key: string; value: string }[] = [];
  const seen = new Set<string>();
  for (const c of conditions) {
    if (c.not || ['in', 'type', 'title', 'has'].includes(c.key) || seen.has(c.key)) continue;
    seen.add(c.key);
    const v = valueFor(f, c.key, set);
    if (isEmpty(v)) continue;
    // A moment from the history as its day, here.
    out.push({ key: c.key, value: c.key === 'created' || c.key === 'modified' ? (dayOf(v) ?? plain(v as Value)) : plain(v as Value) });
  }
  return out;
}

const plain = (v: Value): string => (Array.isArray(v) ? v.join(', ') : typeof v === 'number' ? v.toLocaleString('en') : String(v));

/**
 * A header's fields as plain data, to keep: a date as its day, lists of plain values as they are; what is neither (a
 * nested map) left out, as no condition is on it.
 */
export function plainFields(fields: { [key: string]: unknown }): { [key: string]: Json } {
  const out: { [key: string]: Json } = {};
  const one = (v: unknown): Json | undefined =>
    v instanceof Date ? (Number.isNaN(v.getTime()) ? undefined : v.toISOString().slice(0, 10)) : v === null || ['string', 'number', 'boolean'].includes(typeof v) ? (v as Json) : undefined;
  for (const [k, v] of Object.entries(fields)) {
    if (Array.isArray(v)) out[k] = v.map(one).filter((x): x is Json => x !== undefined);
    else {
      const x = one(v);
      if (x !== undefined) out[k] = x;
    }
  }
  return out;
}
