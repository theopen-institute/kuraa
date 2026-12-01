// Searching by a document's properties (0201): conditions typed in the search field beside its words, such as
// `words:>2000`, `tag:harbour`, `status:draft`, `due:<2026-12`, `-label:red`. Each is on what Search keeps of a file as
// it indexes it (its facts: its header's fields, its words, its title and type), and, for a document in a set, on what
// the set takes its fields to be (a property's type, its default where the document has none: @kuraa/sets' contract).
//
// Pure functions: what a query's conditions are, and whether a file's facts hold to them. Nothing here reads files.
import { coerce, valueOf, type Property, type Value } from '@kuraa/sets/contract';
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

/**
 * Properties every file has, named as Search names them. `tag` is a document's keywords (pandoc's, which Document
 * details and Scrivener's import write, 0094) and its `tags` (as Notion's import and others write them), together.
 */
export const BUILT_IN = ['words', 'title', 'tag', 'in', 'type', 'has'] as const;
export type BuiltIn = (typeof BUILT_IN)[number];
const isBuiltIn = (key: string): key is BuiltIn => (BUILT_IN as readonly string[]).includes(key);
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
    if (!isBuiltIn(key.toLowerCase()) && !(key.startsWith(HEADER_PREFIX) && key.length > HEADER_PREFIX.length) && !known(key)) return all;
    const value = raw.replace(UNQUOTE, '').trim();
    const range = !op ? RANGE.exec(value) : null;
    conditions.push({ key: isBuiltIn(key.toLowerCase()) ? key.toLowerCase() : key, op: (op as Comparison | undefined) ?? ':', value: range ? range[1]!.trim() : value, ...(range ? { to: range[2]!.trim() } : {}), not: minus === '-' });
    return `${before} `;
  });
  return { conditions, rest };
}

/** A file whose facts are checked. */
export interface Fact extends Facts {
  path: string;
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
/** A date, or its month or year, as typed. */
const DATE = /^\d{4}(-\d{2}(-\d{2})?)?$/;
const asNumber = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v.replace(/[,_ ]/g, ''))) ? Number(v.replace(/[,_ ]/g, '')) : null);

/** A date's day: a moment's (a time with it) as it is here, else the date as written; null where it is not one. */
function dayOf(v: unknown): string | null {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString().slice(0, 10);
  if (typeof v !== 'string') return null;
  if (v.includes('T') && !Number.isNaN(Date.parse(v))) {
    const d = new Date(v);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  return /^(\d{4}-\d{2}-\d{2})/.exec(v.trim())?.[1] ?? null;
}

/** How a value compares with what was typed, by order: below nought, before it; null where they cannot be compared. */
function order(v: unknown, typed: string): number | null {
  if (DATE.test(typed)) {
    const day = dayOf(v);
    // A month or a year is the whole of it: before November is before its first day, after it after its last.
    if (day !== null) return day.slice(0, typed.length).localeCompare(typed);
  }
  const a = asNumber(v);
  const b = asNumber(typed);
  if (a !== null && b !== null) return a - b;
  return null;
}

/** Whether one value (not a list) is what `key:value` asks for. */
function matches(v: unknown, typed: string, whole: boolean): boolean {
  if (typeof v === 'boolean') return TRUE.test(typed) ? v : FALSE.test(typed) ? !v : false;
  if (typeof v === 'number') return asNumber(typed) === v;
  if (DATE.test(typed)) {
    const day = dayOf(v);
    if (day !== null) return day.startsWith(typed);
  }
  if (typeof v !== 'string') return false;
  // A list's item is the whole of it; a text holds what was typed.
  return whole ? lower(v.trim()) === lower(typed) : lower(v).includes(lower(typed));
}

/** Whether a value holds to a condition, its `-` aside. */
function holdsFor(v: unknown, c: Condition): boolean {
  if (c.to !== undefined) {
    const from = order(v, c.value);
    const to = order(v, c.to);
    return from !== null && to !== null && from >= 0 && to <= 0;
  }
  if (c.op !== ':') {
    const o = order(v, c.value);
    if (o === null) return false;
    return c.op === '<' ? o < 0 : c.op === '<=' ? o <= 0 : c.op === '>' ? o > 0 : o >= 0;
  }
  if (Array.isArray(v)) return v.some((x) => matches(x, c.value, true));
  return matches(v, c.value, false);
}

/**
 * Whether a file holds to a condition. `set`: the properties of the set it is in, if it is a document of one. A
 * condition still waiting for its value keeps every file, so what is found does not empty as a key is typed.
 */
export function holds(f: Fact, c: Condition, set: readonly Property[] | null): boolean {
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
      yes = c.op === ':' && !isEmpty(valueFor(f, isBuiltIn(c.value.toLowerCase()) ? c.value.toLowerCase() : c.value, set));
      break;
    default: {
      const v = valueFor(f, c.key, set);
      yes = !isEmpty(v) && holdsFor(v, c);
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
    out.push({ key: c.key, value: plain(v as Value) });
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
