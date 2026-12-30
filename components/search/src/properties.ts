// Searching by a document's properties (0203): conditions typed in the search field beside its words, such as
// `words:>2000`, `tag:harbour`, `status:draft`, `due:<2026-12`, `-label:red`. Each is on what Search keeps of a file as
// it indexes it (its facts: its header's fields, its words, its title and type), and, for a document in a set, on what
// the set takes its fields to be (a property's type, its default where the document has none: @kuraa-writer/sets' contract).
//
// Pure functions: what a query's conditions are, and whether a file's facts hold to them. Nothing here reads files.
import { coerce, dayOf, valueOf, type FileHistory, type Property, type PropertyType, type Value } from '@kuraa-writer/sets/contract';
import type { Json } from '@kuraa-writer/host-kit';
import { KURAA_FIELD_PREFIX } from '@kuraa-writer/feature-kit/workspace';
import { fold } from './analyze.js';
import { builtIn, HEADER_PREFIX, HISTORY, type Comparison, type Condition, type PropertyKind } from './keys.js';
import { tokens, unquoted, valueEnd } from './quotes.js';

export { BUILT_IN, HEADER_PREFIX, HISTORY, type BuiltIn, type Comparison, type Condition, type PropertyKind } from './keys.js';

/** What Search keeps of a file to search it by its properties, as it indexes it. */
export interface Facts {
  /** Its fields (null: a file with none that is not a document), each as YAML has it, made plain data. */
  fields: { [key: string]: Json } | null;
  /** Not a document (a PDF, a picture): its fields are kept in it or beside it (0766, 1115), and it takes none of a set's defaults. */
  file?: true;
  /** Its words, as its type counts them (null: a type without prose). */
  words: number | null;
  /** A document's title (null: none). */
  title: string | null;
  /** Its type's id and what it is called (null: a file of no type). */
  type: string | null;
  typeLabel: string | null;
}

/** Whether conditions need the files' histories: one on a property from it, or on whether a file has one. */
export const needsHistory = (conditions: readonly Condition[]): boolean =>
  conditions.some((c) => (HISTORY as readonly string[]).includes(c.key) || (c.key === 'has' && (HISTORY as readonly string[]).includes(builtIn(c.value) ?? '')));
/** The fields read as a document's tags. */
const TAG_FIELDS = ['keywords', 'tags'];

/**
 * A condition in a query, at the start of one of its parts (quotes.ts: between spaces, a part in quotes whole): `-`? key
 * `:` comparison? value, the value in quotes (straight or typographic, closed or still being typed) or up to the next
 * space.
 */
const CONDITION = /^(-?)([\p{L}\p{N}_][\p{L}\p{N}_.-]*):(<=|>=|<|>)?/u;
const RANGE = /^(.+?)\.\.(.+)$/;

/**
 * The conditions in a query, and the query without them (each taken out, a space in its place, so the words left are
 * searched for as before). `known`: whether a key is a property here (a header field some file has, or a set's); a
 * `key:value` whose key is not one is left as words, so `10:30` and `note: x` are searched for as typed.
 */
export function takeConditions(q: string, known: (key: string) => boolean, added: (key: string) => AddedKey | null = () => null): { conditions: Condition[]; rest: string } {
  const conditions: Condition[] = [];
  let rest = '';
  let from = 0;
  for (const t of tokens(q)) {
    const m = CONDITION.exec(t.text);
    if (!m) continue;
    const [taken, minus, key, op] = m as unknown as [string, string, string, string | undefined];
    const at = t.start + taken.length;
    const end = valueEnd(q, at);
    const named = builtIn(key);
    // Another component's (0218), before a header field of the same name (reached as header.<key>).
    const by = named ? null : added(key);
    if (!named && !by && !(key.startsWith(HEADER_PREFIX) && key.length > HEADER_PREFIX.length) && !known(key)) continue;
    const value = unquoted(q.slice(at, end)).trim();
    const range = !op ? RANGE.exec(value) : null;
    // `has:` another component's property: asked of it.
    const asked = named === 'has' ? added(value) : null;
    const source = by?.from ?? asked?.from;
    conditions.push({
      key: named ?? by?.key ?? key,
      op: (op as Comparison | undefined) ?? ':',
      value: asked ? asked.key : range ? range[1]!.trim() : value,
      ...(range && !asked ? { to: range[2]!.trim() } : {}),
      not: minus === '-',
      ...(source ? { from: source } : {}),
    });
    rest += `${q.slice(from, t.start)} `;
    from = end;
  }
  rest += q.slice(from);
  return { conditions, rest };
}

/** A key another component adds (0218), as it names it, and that component. */
export interface AddedKey {
  key: string;
  from: string;
}

/** A file whose facts are checked; with its history where a condition is on it. */
export interface Fact extends Facts {
  path: string;
  history?: FileHistory | null;
  /** Its values for the properties other components add (0218), where a condition is on one. */
  added?: { [key: string]: Json } | null;
}

/** A file's value for a property another component adds (0218); undefined where it has none. */
const addedValue = (f: Fact, key: string): unknown => f.added?.[key];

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
  if (p && f.fields) return valueOf({ fields: f.fields, ...(f.file ? { file: true } : {}) }, p).value;
  return fieldOf(f.fields, key);
}

const TRUE = /^(true|yes|on|checked|x)$/i;
const FALSE = /^(false|no|off|unchecked)$/i;
const asNumber = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v.replace(/[,_ ]/g, ''))) ? Number(v.replace(/[,_ ]/g, '')) : null);

const pad = (n: number) => String(n).padStart(2, '0');
/** A day as written, here (not in UTC): YYYY-MM-DD. */
const dayString = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const daysBefore = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - n);
/** The same day some months before, or that month's last where it has no such day (31 March, a month before: 28 February). */
const monthsBefore = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth() - n, Math.min(d.getDate(), new Date(d.getFullYear(), d.getMonth() - n + 1, 0).getDate()));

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
  const from = unit === 'd' ? daysBefore(today, n) : unit === 'w' ? daysBefore(today, 7 * n) : monthsBefore(today, unit === 'm' ? n : 12 * n);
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
      yes = c.op === ':' && !isEmpty(c.from ? addedValue(f, c.value) : valueFor(f, builtIn(c.value) ?? c.value, set));
      break;
    default: {
      const v = c.from ? addedValue(f, c.key) : valueFor(f, c.key, set);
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
    const v = c.from ? addedValue(f, c.key) : valueFor(f, c.key, set);
    if (isEmpty(v)) continue;
    // A moment from the history as its day, here.
    out.push({ key: c.key, value: c.key === 'created' || c.key === 'modified' ? (dayOf(v) ?? plain(v as Value)) : plain(v as Value) });
  }
  return out;
}

/** A document's field a condition is on, as a saved search's list changes it (1117). */
export interface EditableField {
  /** The condition's key: its column. */
  key: string;
  /** The header's own name for it. */
  field: string;
  value: Value;
  /** Taken from its set's default, not written in the document. */
  imputed?: true;
  /** What its set says it is; without one, its value says. */
  kind?: PropertyType;
  /** A choice's options. */
  options?: string[];
}

/**
 * The fields a document's conditions are on that can be changed where they are listed (1117), those it has no value for
 * too, and those a condition is on the other way round (`-status:done`, `has:due`). Not what is no field of its header:
 * what Search counts or reads from the history, another component's property, a file's that is no document; nor a tag
 * where both keywords and tags have some, as which one would be meant cannot be told.
 */
export function editableFields(f: Fact, conditions: readonly Condition[], set: readonly Property[] | null): EditableField[] {
  if (!f.fields || f.file) return [];
  const out: EditableField[] = [];
  for (const c of conditions) {
    const key = c.key === 'has' ? c.value : c.key;
    if (!key || c.from || out.some((x) => x.key === key)) continue;
    const field = headerField(f, key, set);
    if (!field) continue;
    const had = fieldOf(f.fields, field) ?? null;
    const declared = set?.find((x) => x.key === field);
    // A date with a time of day is changed as it is written, so that its time is not lost with its day.
    const p = declared?.type === 'date' && typeof had === 'string' && had.trim() !== dayOf(had) ? undefined : declared;
    const { value, imputed } = p ? valueOf({ fields: f.fields }, p) : { value: (Array.isArray(had) ? had.map(String) : had) as Value, imputed: false };
    out.push({ key, field, value, ...(imputed ? { imputed: true } : {}), ...(p ? { kind: p.type } : field !== key && key === 'tag' ? { kind: 'tags' } : {}), ...(p?.options.length ? { options: p.options } : {}) });
  }
  return out;
}

/** The name in a document's header of the field a condition's key is on, or null where it is on none. */
function headerField(f: Fact, key: string, set: readonly Property[] | null): string | null {
  const named = builtIn(key);
  const has = (k: string) => !isEmpty(propertyValue(f, k, set));
  if (named === 'tag') {
    const used = TAG_FIELDS.filter(has);
    if (used.length > 1) return null;
    return used[0] ?? TAG_FIELDS.find((k) => set?.some((p) => p.key === k)) ?? TAG_FIELDS[0]!;
  }
  if (named) return null;
  const field = key.startsWith(HEADER_PREFIX) ? key.slice(HEADER_PREFIX.length) : key;
  if (field.toLowerCase().startsWith(KURAA_FIELD_PREFIX)) return null;
  const same = (k: string) => k.toLowerCase() === field.toLowerCase();
  const own = Object.keys(f.fields ?? {});
  // As its value is read (`propertyValue`): its set's name for it first.
  return set?.find((p) => p.key === field)?.key ?? set?.find((p) => same(p.key))?.key ?? (own.includes(field) ? field : own.find(same)) ?? field;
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


/** A header field the workspace's files have, or a set's property, as the field suggests it (0217). */
export interface PropertyInfo {
  key: string;
  /** What it is called (by Document details, 1118, or its set, its column's name: Importance to Mateo for `importance-to-mateo`), shown in its key's place; absent where nothing names it. */
  name?: string;
  /** How many files have it with a value (a set's default counted for its documents). */
  count: number;
  kind: PropertyKind;
  /** Its values in use, the most used first; none where they are typed, not chosen (numbers, dates, a synopsis). */
  values: { value: string; count: number }[];
}

/** A property another component adds (0218), as the field suggests it: what it is, and whose. */
export interface AddedInfo extends PropertyInfo {
  about: string;
  from: string;
}

/** What the workspace can be narrowed by, beyond the built-ins (0217): its fields, its folders, its files' types; what other components add (0218). */
export interface PropertyList {
  fields: PropertyInfo[];
  /** Absent: none. */
  added?: AddedInfo[];
  folders: string[];
  types: { id: string; label: string; count: number }[];
}

/** The most values offered for a field. */
const MAX_VALUES = 50;
/** A value longer than this is not offered: it is written, not chosen. */
const LONG_VALUE = 60;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** What kind a field's values are: all of one kind, else text. */
function kindOf(values: readonly unknown[]): PropertyKind {
  if (values.every((v) => typeof v === 'boolean')) return 'checkbox';
  if (values.every((v) => typeof v === 'number')) return 'number';
  if (values.every((v) => Array.isArray(v))) return 'tags';
  if (values.every((v) => typeof v === 'string' && DAY.test(v.trim()))) return 'date';
  return 'text';
}
const KIND_OF_TYPE: { [type: string]: PropertyKind } = { checkbox: 'checkbox', number: 'number', date: 'date', tags: 'tags', select: 'text', text: 'text' };

/**
 * The workspace's fields, folders and types, from its files' facts and its sets' properties, for suggestions (0217).
 * A set's property is of the kind its set says, its default counted for the set's documents without the field, a
 * choice's options offered. A field another component names (`names`, by its key in small letters: 1118) goes by that name, a
 * set's column's or not.
 */
export function propertyList(files: readonly Fact[], sets: ReadonlyMap<string, readonly Property[]>, names: ReadonlyMap<string, string> = new Map()): PropertyList {
  type Gathered = { key: string; raw: unknown[]; declared: Property | null; names: Map<string, number>; values: Map<string, { value: string; count: number }> };
  const byKey = new Map<string, Gathered>();
  const entry = (key: string): Gathered => {
    const k = key.toLowerCase();
    let e = byKey.get(k);
    if (!e) byKey.set(k, (e = { key, raw: [], declared: null, names: new Map(), values: new Map() }));
    return e;
  };
  // What sets call a property, each name by how many documents its sets have: the most used is shown.
  const named = (e: Gathered, p: Property, documents: number) => {
    const n = p.name.trim();
    if (n) e.names.set(n, (e.names.get(n) ?? 0) + documents);
  };
  for (const props of sets.values()) {
    for (const p of props) {
      const e = entry(p.key);
      e.declared ??= p;
      named(e, p, 0);
      for (const o of p.options) if (!e.values.has(lower(o))) e.values.set(lower(o), { value: o, count: 0 });
    }
  }
  const folders = new Set<string>();
  const types = new Map<string, { id: string; label: string; count: number }>();
  for (const f of files) {
    const folder = folderOf(f.path);
    if (folder) {
      const parts = folder.split('/');
      for (let i = 1; i <= parts.length; i++) folders.add(parts.slice(0, i).join('/'));
    }
    if (f.type) {
      const t = types.get(f.type) ?? { id: f.type, label: f.typeLabel ?? f.type, count: 0 };
      t.count++;
      types.set(f.type, t);
    }
    if (!f.fields) continue;
    const set = sets.get(folder) ?? null;
    for (const p of set ?? []) named(entry(p.key), p, 1);
    for (const key of new Set([...Object.keys(f.fields), ...(set ?? []).map((p) => p.key)])) {
      // Kuraa's own (0207: an id, who linked it): searched by, never suggested.
      if (key === 'title' || key.toLowerCase().startsWith(KURAA_FIELD_PREFIX)) continue;
      const v = propertyValue(f, key, set);
      if (isEmpty(v)) continue;
      const e = entry(key);
      e.raw.push(v);
      countValue(e.values, v);
    }
  }
  const fields = [...byKey.values()].map((e): PropertyInfo => {
    const kind = e.declared ? KIND_OF_TYPE[e.declared.type]! : kindOf(e.raw);
    const name = names.get(e.key.toLowerCase()) ?? [...e.names].reduce<[string, number] | null>((best, n) => (!best || n[1] > best[1] ? n : best), null)?.[0];
    return { key: e.key, ...(name ? { name } : {}), count: e.raw.length, kind, values: offered(kind, e.values) };
  });
  fields.sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
  return { fields, folders: [...folders].sort(), types: [...types.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)) };
}

/** A file's value counted among a property's values in use (each item of a list; nothing that is no text, number or date, or is long). */
function countValue(values: Map<string, { value: string; count: number }>, v: unknown): void {
  for (const x of Array.isArray(v) ? v : [v]) {
    if (x === null || typeof x === 'object' || typeof x === 'boolean') continue;
    const s = String(x).trim();
    if (!s || s.length > LONG_VALUE) continue;
    const had = values.get(lower(s));
    if (had) had.count++;
    else values.set(lower(s), { value: s, count: 1 });
  }
}

/** A property's values to offer, the most used first: none where they are typed, not chosen. */
function offered(kind: PropertyKind, values: ReadonlyMap<string, { value: string; count: number }>): { value: string; count: number }[] {
  const sorted = [...values.values()].sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
  // Typed, not chosen: numbers, dates and checkboxes; and text whose every value is its own (a synopsis, an id).
  const typed = kind !== 'text' && kind !== 'tags' ? true : kind === 'text' && sorted.length > 3 && sorted.every((v) => v.count <= 1);
  return typed ? [] : sorted.slice(0, MAX_VALUES);
}

/** The properties other components add (0218), with how many files have each and the values in use, from what they said of every file. */
export function addedList(properties: readonly (AddedKey & { kind: PropertyKind; about: string })[], values: ReadonlyMap<string, { [key: string]: Json }>): AddedInfo[] {
  return properties.map((p) => {
    const counted = new Map<string, { value: string; count: number }>();
    let count = 0;
    for (const v of values.values()) {
      const x = v[p.key];
      if (isEmpty(x)) continue;
      count++;
      countValue(counted, x);
    }
    return { key: p.key, about: p.about, from: p.from, kind: p.kind, count, values: offered(p.kind, counted) };
  });
}
