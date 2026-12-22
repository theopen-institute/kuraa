// Shapes (docs/decisions/0586-shapes.md): what a kind of document must hold, said as data over what its parts mean
// (`DocumentSemantics`), never over a format's syntax. A shape is read from what its author wrote (`readShape`: a YAML
// file's value, checked here by hand as a theme is, its JSON Schema made beside the others, 0344), said to apply to a
// document (`appliesTo`), and checked against a document's tree (`checkShape`): what each of its parts matched, and what
// does not fit, in words for people. Nothing here changes a document: a document that does not fit its shape opens,
// edits, syncs and exports as any other. Shapes' own, in its contract (`@kuraa-writer/shapes/contract`), read there by
// the components that define shapes; format-kit's until 1000 (M5).
//
//   id: khaani.concept-map            its id: lower case, digits, dots and dashes
//   version: 1                        said in every finding
//   record-version: true              its new documents say it in their header, `shape-version: 1` (optional)
//   name: Concept map                 what people call a document of it
//   applies: { field: khaani-type, is: concept-map }   or { folder: … }, { type: … }; or a list of them (any one)
//   guard: headings                   how firmly the editor keeps it (0586 §7): none, headings, parts (default), content
//   fields:                           its header's fields, by name
//     code: { type: code, required: true }
//     when: { type: date, time: optional }   a day, a time of day after it where one is written
//   body: section(observations) any*  a content expression over the document's blocks (below)
//   parts:                            named parts, used by name in expressions
//     observations: { heading: { words: [Observations], id: observations }, content: … }
//
// A content expression is ProseMirror's kind of regular expression, over blocks and sections (a heading and what
// follows it up to a heading of its level or higher): names of parts and of what semantics says (`any`, `paragraph`,
// `quote`, `table`, `section`, `code(r)`, `list(…)`, `tasklist(…)`, `item`, `div`), with `?`, `*`, `+`, `{n,m}`, `|`
// and brackets. It is matched as a forgiving parser matches: the alignment with the fewest findings, so one block out
// of place is one finding, not every block after it.
import type { Mark, Node } from 'prosemirror-model';
import type { DocumentSemantics } from '@kuraa-writer/format-kit';

// ── The language ────────────────────────────────────────────────────────────

/** A field's type: a set's column types (0142), a link to documents of some shapes (0182), and a code of the codebook. */
export type ShapeFieldType =
  | { kind: 'text'; lines: 'one' | 'many'; length: { min?: number; max?: number } }
  | { kind: 'number'; min?: number; max?: number; step?: number }
  /** A day; with `time` (written `time: optional`), a time of day may follow it: `2026-12-09 14:30`. */
  | { kind: 'date'; time?: boolean }
  | { kind: 'checkbox' }
  | { kind: 'select'; values: string[] }
  | { kind: 'tags' }
  | { kind: 'code' }
  | { kind: 'doclink'; shapes: string[]; many: boolean };

/** A field: in the header (by its name) or in the body (a part that is a field, by its id). */
export interface ShapeField {
  id: string;
  type: ShapeFieldType;
  required: boolean;
  /** How many values at least and at most (a `doclinks` or `tags` field). */
  count: { min?: number; max?: number };
  /** Shown on the line under the title (0375, step 2). */
  under: boolean;
  /** What it is called, for people; its id where it says none. */
  label: string;
}

/** A heading as a part names it: its level (null: any), its id (first), else its words in any of the ways given. */
export interface ShapeHeading {
  level: number | null;
  id: string | null;
  words: string[];
}

/**
 * A named part of a shape. A section or an item may say what it is called, for people (`label: Claim`; `called`):
 * what a control adding one says (*＋ Claim*), else its heading's words, else its name.
 */
export type ShapePart =
  | { name: string; kind: 'section'; heading: ShapeHeading; content: ShapeExpr | null; called?: string | null }
  | { name: string; kind: 'item'; starts: { doclink: string[] } | null; content: ShapeExpr | null; called?: string | null }
  | { name: string; kind: 'div'; id: string | null; class: string | null; content: ShapeExpr | null }
  | { name: string; kind: 'fixed'; text: string }
  | { name: string; kind: 'field'; field: ShapeField; label: string | null };

/** What an expression's single steps match. */
export type ShapeElement =
  | { t: 'part'; name: string }
  | { t: 'any' }
  | { t: 'paragraph' }
  | { t: 'quote' }
  | { t: 'table' }
  | { t: 'section' }
  | { t: 'item' }
  | { t: 'div' }
  | { t: 'code'; language: string | null }
  | { t: 'list'; task: boolean; items: ShapeExpr | null };

/** A content expression, read. */
export type ShapeExpr =
  | { t: 'el'; el: ShapeElement }
  | { t: 'seq'; items: ShapeExpr[] }
  | { t: 'alt'; items: ShapeExpr[] }
  | { t: 'rep'; e: ShapeExpr; min: number; max: number };

/** Which documents a shape applies to: a header field's value, a folder (and those in it), or a type's id. */
export type ShapeApplies = { field: string; is: string } | { folder: string } | { type: string };

/** How firmly the editor may keep a shape, from least to most. @since shapes.definitions 1.2 */
export const SHAPE_GUARDS = ['none', 'headings', 'parts', 'content'] as const;
export type ShapeGuard = (typeof SHAPE_GUARDS)[number];

export interface Shape {
  id: string;
  version: number;
  name: string;
  applies: ShapeApplies[];
  guard: ShapeGuard;
  /** The shape it starts from (0586 §3), as written; read in step 4. */
  extends: string | null;
  fields: ShapeField[];
  body: ShapeExpr;
  parts: Record<string, ShapePart>;
  /**
   * Whether a new document of it records the version it was written to, in its header (`shape-version`, 0586 §9):
   * `record-version: true`. Off unless said: a document never needs the field, and one without it is checked against
   * the shape as it is now.
   */
  recordVersion?: boolean;
}

/**
 * The header field a document records the version of its shape in, where it does (0586 §9): a number, the version of
 * the shape it was written to; or, for a document of several shapes, a list of them by id (`{ khaani.concept-map: 2 }`).
 * @since shapes.definitions 1.2
 */
export const SHAPE_VERSION_FIELD = 'shape-version';

/** The version of a shape a document's header says it was written to: null where it says none, NaN where it says something else. @since shapes.definitions 1.2 */
export function versionWritten(fields: Record<string, unknown>, shapeId: string): number | null {
  let v = fields[SHAPE_VERSION_FIELD];
  if (v === undefined || v === null || v === '') return null;
  if (isObject(v)) {
    v = v[shapeId];
    if (v === undefined || v === null || v === '') return null;
  }
  const n = typeof v === 'number' ? v : typeof v === 'string' && /^\s*\d+\s*$/.test(v) ? Number(v) : NaN;
  return Number.isInteger(n) && n >= 1 ? n : NaN;
}

/** The header fields a new document of a shape begins with: its version, where it records one. @since shapes.definitions 1.2 */
export function starterFields(shape: Shape): Record<string, unknown> {
  return shape.recordVersion ? { [SHAPE_VERSION_FIELD]: shape.version } : {};
}

/** A shape's id: lower case letters, digits, dots and dashes, starting with a letter or digit. @since shapes.definitions 1.2 */
export const SHAPE_ID = /^[a-z0-9][a-z0-9.-]{0,99}$/;
/** A part's name. */
const PART_NAME = /^[A-Za-z][\w-]{0,63}$/;
/** What an expression names that is not a part. */
const BUILTINS = new Set(['any', 'paragraph', 'quote', 'table', 'section', 'heading', 'item', 'div', 'code', 'list', 'tasklist', 'doclink']);
const FIELD_KINDS = new Set(['text', 'number', 'date', 'checkbox', 'select', 'tags', 'code']);

// ── Expressions, read ───────────────────────────────────────────────────────

type Token = { t: 'name'; v: string } | { t: 'rep'; min: number; max: number } | { t: 'p'; v: string };

function tokens(src: string): Token[] {
  const out: Token[] = [];
  const re = /\s*(?:([A-Za-z_][\w.-]*)|\{\s*(\d+)\s*(?:(,)\s*(\d*)\s*)?\}|([()|?*+]))/y;
  let at = 0;
  while (at < src.length) {
    if (/^\s*$/.test(src.slice(at))) break;
    re.lastIndex = at;
    const m = re.exec(src);
    if (!m) throw new Error(`cannot read “${src.slice(at).trim().slice(0, 20)}”`);
    at = re.lastIndex;
    if (m[1] !== undefined) out.push({ t: 'name', v: m[1] });
    else if (m[2] !== undefined) {
      const min = Number(m[2]);
      const max = m[3] === undefined ? min : m[4] ? Number(m[4]) : Infinity;
      if (max < min) throw new Error(`{${min},${max}} asks for fewer at most than at least`);
      out.push({ t: 'rep', min, max });
    } else out.push({ t: 'p', v: m[5]! });
  }
  return out;
}

/** A content expression read; throws, in words for people, where it cannot be. @since shapes.definitions 1.2 */
export function readExpr(src: string): ShapeExpr {
  const ts = tokens(src);
  let i = 0;
  const peek = () => ts[i];
  const isP = (v: string) => peek()?.t === 'p' && (peek() as { v: string }).v === v;
  const expect = (v: string) => {
    if (!isP(v)) throw new Error(`“${v}” expected`);
    i++;
  };
  const alt = (): ShapeExpr => {
    const items = [seq()];
    while (isP('|')) {
      i++;
      items.push(seq());
    }
    return items.length === 1 ? items[0]! : { t: 'alt', items };
  };
  const seq = (): ShapeExpr => {
    const items: ShapeExpr[] = [];
    while (peek() && !isP('|') && !isP(')')) items.push(term());
    if (!items.length) throw new Error('nothing where something was expected');
    return items.length === 1 ? items[0]! : { t: 'seq', items };
  };
  const term = (): ShapeExpr => {
    let e = atom();
    for (;;) {
      const q = peek();
      if (q?.t === 'p' && (q.v === '?' || q.v === '*' || q.v === '+')) {
        i++;
        e = { t: 'rep', e, min: q.v === '+' ? 1 : 0, max: q.v === '?' ? 1 : Infinity };
      } else if (q?.t === 'rep') {
        i++;
        e = { t: 'rep', e, min: q.min, max: q.max };
      } else return e;
    }
  };
  const atom = (): ShapeExpr => {
    const tk = peek();
    if (!tk) throw new Error('the expression ends too soon');
    if (tk.t === 'p' && tk.v === '(') {
      i++;
      const e = alt();
      expect(')');
      return e;
    }
    if (tk.t !== 'name') throw new Error(`“${tk.t === 'p' ? tk.v : '{…}'}” cannot start a part`);
    i++;
    const name = tk.v;
    const call = isP('(');
    const arg = (): ShapeExpr => {
      expect('(');
      const e = alt();
      expect(')');
      return e;
    };
    const words = (): string[] => {
      expect('(');
      const out: string[] = [];
      for (;;) {
        const w = peek();
        if (w?.t !== 'name') throw new Error(`a name expected in ${name}(…)`);
        out.push(w.v);
        i++;
        if (isP('|')) i++;
        else break;
      }
      expect(')');
      return out;
    };
    switch (name) {
      case 'any': case 'paragraph': case 'quote': case 'table': case 'item': case 'div':
        return { t: 'el', el: { t: name } };
      case 'section': case 'heading': {
        if (!call) return { t: 'el', el: { t: 'section' } };
        const [part, ...more] = words();
        if (more.length) throw new Error(`${name}(…) names one part`);
        return { t: 'el', el: { t: 'part', name: part! } };
      }
      case 'code':
        return { t: 'el', el: { t: 'code', language: call ? words()[0]!.toLowerCase() : null } };
      case 'list': case 'tasklist':
        return { t: 'el', el: { t: 'list', task: name === 'tasklist', items: call ? arg() : null } };
      case 'doclink':
        throw new Error('doclink(…) is for an item’s start or a field’s type, not a block');
      default:
        if (call) throw new Error(`${name} is not something that takes (…)`);
        return { t: 'el', el: { t: 'part', name } };
    }
  };
  const e = alt();
  if (i < ts.length) throw new Error(`“${(ts[i] as { v?: string }).v ?? '{…}'}” not expected here`);
  return e;
}

/** The names of parts an expression uses, not counting those inside a list's (…). */
function partsNamed(e: ShapeExpr, deep: boolean, into = new Set<string>()): Set<string> {
  if (e.t === 'el') {
    if (e.el.t === 'part') into.add(e.el.name);
    else if (e.el.t === 'list' && e.el.items && deep) partsNamed(e.el.items, deep, into);
  } else if (e.t === 'rep') partsNamed(e.e, deep, into);
  else for (const x of e.items) partsNamed(x, deep, into);
  return into;
}

// ── A shape, read ───────────────────────────────────────────────────────────

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
const nonNegative = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined);

/** A field's type as written: `text`, `number`, …, `doclink(a | b)`, `doclinks(a | b)`. */
function readFieldType(src: unknown, def: Record<string, unknown>, problem: (s: string) => void): ShapeFieldType | null {
  const s = str(src);
  if (!s) return problem('says no type'), null;
  const link = /^(doclinks?)\s*(?:\(\s*([^)]*)\))?$/.exec(s);
  if (link) {
    const shapes = (link[2] ?? '').split('|').map((x) => x.trim()).filter(Boolean);
    for (const id of shapes) if (!SHAPE_ID.test(id)) problem(`names “${id}”, which is not a shape’s id`);
    return { kind: 'doclink', shapes, many: link[1] === 'doclinks' };
  }
  if (!FIELD_KINDS.has(s)) return problem(`has a type “${s}” Kuraa does not know (text, number, date, checkbox, select, tags, code, doclink(…), doclinks(…))`), null;
  switch (s) {
    case 'text': {
      const lines = def.lines === 'many' ? 'many' : 'one';
      if (def.lines !== undefined && def.lines !== 'one' && def.lines !== 'many') problem('says lines other than one or many');
      const length = isObject(def.length) ? { min: nonNegative(def.length.min), max: nonNegative(def.length.max) } : {};
      return { kind: 'text', lines, length };
    }
    case 'number':
      return { kind: 'number', min: typeof def.min === 'number' ? def.min : undefined, max: typeof def.max === 'number' ? def.max : undefined, step: typeof def.step === 'number' && def.step > 0 ? def.step : undefined };
    case 'select': {
      const values = Array.isArray(def.values) ? def.values.map((v) => String(v)) : [];
      if (!values.length) problem('is a select with no values');
      return { kind: 'select', values };
    }
    case 'date':
      if (def.time !== undefined && def.time !== 'optional' && def.time !== true && def.time !== false) problem('says time other than optional');
      return def.time === 'optional' || def.time === true ? { kind: 'date', time: true } : { kind: 'date' };
    default:
      return { kind: s as 'checkbox' | 'tags' | 'code' };
  }
}

function readField(id: string, def: unknown, problem: (s: string) => void): ShapeField | null {
  const d = isObject(def) ? def : typeof def === 'string' ? { type: def } : null;
  if (!d) return problem(`field “${id}” is not a type or a list of what it is`), null;
  const say = (s: string) => problem(`field “${id}” ${s}`);
  const type = readFieldType(d.type, d, say);
  if (!type) return null;
  const counted = type.kind === 'doclink' || type.kind === 'tags';
  const count = counted ? { min: nonNegative(d.min), max: nonNegative(d.max) } : {};
  return { id, type, required: d.required === true || (count.min ?? 0) > 0, count, under: d.under === true, label: str(d.label) ?? id };
}

function readHeading(v: unknown, problem: (s: string) => void): ShapeHeading {
  if (typeof v === 'number') return { level: v >= 1 && v <= 6 ? Math.round(v) : (problem('has a heading level other than 1 to 6'), null), id: null, words: [] };
  if (typeof v === 'string') return { level: null, id: null, words: [v] };
  const d = isObject(v) ? v : {};
  const words = (Array.isArray(d.words) ? d.words : d.words === undefined ? [] : [d.words]).map((w) => String(w).trim()).filter(Boolean);
  const level = typeof d.level === 'number' && d.level >= 1 && d.level <= 6 ? Math.round(d.level) : null;
  return { level, id: str(d.id), words };
}

function readPart(name: string, def: unknown, problem: (s: string) => void): ShapePart | null {
  const say = (s: string) => problem(`part “${name}” ${s}`);
  if (!PART_NAME.test(name)) return say('is not a name (a letter, then letters, digits, - or _)'), null;
  if (BUILTINS.has(name)) return say(`has the name of something Kuraa reads itself (${name})`), null;
  if (!isObject(def)) return say('says nothing it is'), null;
  const content = (): ShapeExpr | null => {
    if (def.content === undefined) return null;
    try {
      return readExpr(String(def.content));
    } catch (e) {
      say(`content: ${(e as Error).message}`);
      return null;
    }
  };
  const called = def.label === undefined ? null : str(def.label);
  if (def.label !== undefined && !called) say('label: not words');
  if (def.label !== undefined && def.heading === undefined && def.item === undefined) say('label: only a section or an item says one (a field says its own)');
  if (def.heading !== undefined) return { name, kind: 'section', heading: readHeading(def.heading, say), content: content(), called };
  if (def.item !== undefined) {
    const it = isObject(def.item) ? def.item : {};
    let starts: { doclink: string[] } | null = null;
    if (it.starts !== undefined) {
      const m = /^doclink\s*\(\s*([^)]*)\)$/.exec(String(it.starts).trim());
      if (!m) say('starts with something other than doclink(…)');
      else starts = { doclink: m[1]!.split('|').map((x) => x.trim()).filter(Boolean) };
    }
    return { name, kind: 'item', starts, content: content(), called };
  }
  if (def.div !== undefined) {
    const d = isObject(def.div) ? def.div : typeof def.div === 'string' ? { class: def.div } : {};
    return { name, kind: 'div', id: str(d.id), class: str(d.class), content: content() };
  }
  if (def.field !== undefined) {
    const f = isObject(def.field) ? def.field : {};
    const id = str(f.id) ?? name;
    const field = readField(id, f, say);
    return field ? { name, kind: 'field', field, label: str(def['fixed-label']) } : null;
  }
  if (def.fixed === true) {
    const text = str(def.text);
    if (!text) return say('is fixed and says no text'), null;
    return { name, kind: 'fixed', text };
  }
  return say('is none of heading, item, div, field or fixed'), null;
}

function readApplies(v: unknown, problem: (s: string) => void): ShapeApplies[] {
  const list = Array.isArray(v) ? v : v === undefined ? [] : [v];
  const out: ShapeApplies[] = [];
  for (const a of list) {
    if (isObject(a) && str(a.field) && a.is !== undefined) out.push({ field: str(a.field)!, is: String(a.is) });
    else if (isObject(a) && typeof a.folder === 'string') out.push({ folder: a.folder.replace(/^\/+|\/+$/g, '') });
    else if (isObject(a) && str(a.type)) out.push({ type: str(a.type)! });
    else problem('applies to something other than a field’s value, a folder or a type');
  }
  return out;
}

const SHAPE_KEYS = new Set(['$schema', 'id', 'version', 'name', 'applies', 'guard', 'extends', 'fields', 'body', 'parts', 'record-version']);

/**
 * A shape from what its author wrote (a YAML file's value), and what in it will not do. A shape with problems is still
 * given where its id, body and parts could be read, what would not do passed over; null where they could not.
 * @since shapes.definitions 1.2
 */
export function readShape(value: unknown): { shape: Shape | null; problems: string[] } {
  const problems: string[] = [];
  const problem = (s: string) => problems.push(s);
  if (!isObject(value)) return { shape: null, problems: ['A shape is a list of what it is (id, name, body, parts…)'] };
  for (const k of Object.keys(value)) if (!SHAPE_KEYS.has(k)) problem(`“${k}” is not something a shape says`);
  const id = str(value.id);
  if (!id || !SHAPE_ID.test(id)) return { shape: null, problems: [...problems, 'A shape needs an id: lower case letters, digits, dots and dashes'] };
  const version = typeof value.version === 'number' && Number.isInteger(value.version) && value.version >= 1 ? value.version : (value.version !== undefined && problem('Its version is not a whole number from 1'), 1);
  const rv = value['record-version'];
  const recordVersion = rv === true || (rv !== undefined && rv !== false && problem('Its record-version is neither true nor false'), false);
  const guard = SHAPE_GUARDS.includes(value.guard as ShapeGuard) ? (value.guard as ShapeGuard) : (value.guard !== undefined && problem(`Its guard is none of ${SHAPE_GUARDS.join(', ')}`), 'parts');
  const fields: ShapeField[] = [];
  if (value.fields !== undefined && !isObject(value.fields)) problem('Its fields are not a list of fields by name');
  for (const [k, def] of Object.entries(isObject(value.fields) ? value.fields : {})) {
    const f = readField(k, def, problem);
    if (f) fields.push(f);
  }
  const parts: Record<string, ShapePart> = {};
  if (value.parts !== undefined && !isObject(value.parts)) problem('Its parts are not a list of parts by name');
  for (const [k, def] of Object.entries(isObject(value.parts) ? value.parts : {})) {
    const p = readPart(k, def, problem);
    if (p) parts[k] = p;
  }
  let body: ShapeExpr;
  try {
    body = readExpr(value.body === undefined ? 'any*' : String(value.body));
  } catch (e) {
    problem(`Its body: ${(e as Error).message}`);
    body = readExpr('any*');
  }
  // Every part named is one, and a part used nowhere is said.
  const used = partsNamed(body, true);
  for (const p of Object.values(parts)) if ('content' in p && p.content) partsNamed(p.content, true, used);
  for (const n of used) if (!parts[n]) problem(`“${n}” is used and is no part`);
  for (const n of Object.keys(parts)) if (!used.has(n)) problem(`Part “${n}” is used nowhere`);
  // A long answer's words before it (`fixed-label` on a field of `lines: many`, written in a div of its own) are a
  // paragraph before the div: read as a fixed part of their own, `<name>:label`, just before it wherever it is named.
  const labelled = new Set<string>();
  for (const p of Object.values(parts)) {
    if (p.kind !== 'field' || p.label === null || p.field.type.kind !== 'text' || p.field.type.lines !== 'many') continue;
    labelled.add(p.name);
    parts[`${p.name}:label`] = { name: `${p.name}:label`, kind: 'fixed', text: p.label };
    parts[p.name] = { ...p, label: null };
  }
  if (labelled.size) {
    const relabel = (e: ShapeExpr): ShapeExpr => {
      if (e.t === 'rep') return { ...e, e: relabel(e.e) };
      if (e.t !== 'el') return { ...e, items: e.items.map(relabel) };
      if (e.el.t === 'list' && e.el.items) return { t: 'el', el: { ...e.el, items: relabel(e.el.items) } };
      if (e.el.t === 'part' && labelled.has(e.el.name)) return { t: 'seq', items: [{ t: 'el', el: { t: 'part', name: `${e.el.name}:label` } }, e] };
      return e;
    };
    body = relabel(body);
    for (const [k, p] of Object.entries(parts)) if ('content' in p && p.content) parts[k] = { ...p, content: relabel(p.content) };
  }
  return {
    shape: { id, version, name: str(value.name) ?? id, applies: readApplies(value.applies, problem), guard, extends: str(value.extends), fields, body, parts, ...(recordVersion ? { recordVersion } : {}) },
    problems,
  };
}

/** Whether a shape applies to a document: its path, its header's fields, and its type's id. @since shapes.definitions 1.2 */
export function appliesTo(shape: Shape, doc: { path: string; fields: Record<string, unknown>; type?: string }): boolean {
  return shape.applies.some((a) => {
    if ('field' in a) {
      const v = doc.fields[a.field];
      return Array.isArray(v) ? v.some((x) => String(x) === a.is) : v !== undefined && v !== null && String(v) === a.is;
    }
    if ('folder' in a) return a.folder === '' || doc.path.startsWith(`${a.folder}/`);
    return doc.type === a.type;
  });
}

// ── A document, read as shapes see it ───────────────────────────────────────

/** A block, or a section: a heading and the blocks and sections that follow it up to a heading of its level or higher. */
type Item =
  | { t: 'block'; node: Node; from: number; to: number }
  | { t: 'section'; level: number; node: Node; words: string; id: string | null; from: number; to: number; children: Item[] };

/** A node's children (`base` the position its content starts at) as blocks and sections. */
function itemsOf(parent: Node, base: number, sem: DocumentSemantics, skip?: (node: Node) => boolean): Item[] {
  const root: Item[] = [];
  const open: Extract<Item, { t: 'section' }>[] = [];
  parent.forEach((node, offset) => {
    if (skip?.(node)) return;
    const from = base + offset;
    const to = from + node.nodeSize;
    const level = sem.heading?.(node) ?? null;
    if (level !== null) while (open.length && open[open.length - 1]!.level >= level) open.pop();
    const item: Item = level !== null
      ? { t: 'section', level, node, words: node.textContent.trim(), id: sem.headingId?.(node) ?? null, from, to, children: [] }
      : { t: 'block', node, from, to };
    (open.length ? open[open.length - 1]!.children : root).push(item);
    for (const s of open) s.to = to;
    if (item.t === 'section') open.push(item);
  });
  return root;
}

const normal = (s: string) => s.replace(/\s+/g, ' ').trim();
const loose = (s: string) => normal(s).toLowerCase().replace(/[:.]+$/, '').replace(/[-_]+/g, ' ');

// ── Checking ────────────────────────────────────────────────────────────────

/** What a part of a document matched. */
export interface ShapeMatch {
  /** The part's name, or what semantics calls it (`list`, `paragraph`, `any`…). */
  part: string;
  from: number;
  to: number;
  /** Its words: a heading's, an item's first paragraph's, a field's value as written. */
  words: string;
  /** An item's box (true ticked, false not, null none). */
  checked?: boolean | null;
  /** The documents it links to, as written (`doc:k7f3q2`): an item that starts with a link. */
  links?: string[];
  /** What matched inside it. */
  children: ShapeMatch[];
}

export type ShapeFindingCode =
  | 'field-missing'
  | 'field-value'
  | 'link-missing'
  | 'link-shape'
  | 'part-missing'
  | 'part-unexpected'
  | 'part-out-of-order'
  | 'part-changed'
  | 'item-start'
  | 'shape-version';

/** A repair the editor can offer for a finding (0586 §5, step 3). */
export type ShapeRepair =
  | { t: 'add-section'; part: string; heading: string; level: number; at: number }
  | { t: 'set-field'; field: string }
  | { t: 'restore-text'; part: string; text: string; from: number; to: number }
  /** The document's header to say the shape's version as it is now (`shape-version`), once what changed is seen to. */
  | { t: 'set-version'; version: number };

export interface ShapeFinding {
  code: ShapeFindingCode;
  /** The part it is about (null: the document's body), or the header field. */
  part: string | null;
  field?: string;
  /** Where in the document (a position), and up to where; a header field's: 0. */
  from: number;
  to: number;
  /** What it is, in words for people. */
  says: string;
  repair?: ShapeRepair;
}

export interface ShapeResult {
  shape: string;
  version: number;
  /** The version the document's header says it was written to (`shape-version`): null where it says none. */
  written: number | null;
  matches: ShapeMatch[];
  /** Each field's value as read: the header's by name, the body's by id. */
  values: Record<string, unknown>;
  findings: ShapeFinding[];
}

export interface ShapeCheckInput {
  /** The document's tree, as its type parses it. */
  doc: Node;
  semantics: DocumentSemantics;
  /** Whether a top-level block is the header (the type's `header.block.is`), passed over. */
  isHeader?(node: Node): boolean;
  /** Its header's fields. */
  fields: Record<string, unknown>;
  /** The shapes of the document a link names (`doc:k7f3q2`, or a path written by hand): null where none is found. Without it, links are not followed. */
  lookup?(target: string): { shapes: string[] } | null;
  /** What a shape is called, by its id (a link's wrong kind said so): the shapes known. */
  shapeName?(id: string): string | undefined;
}

/** What a field's value is not, in words, or null where it will do (a value given; empty is the caller's). */
function valueProblem(f: ShapeField, v: unknown): string | null {
  const t = f.type;
  const one = Array.isArray(v) ? (v.length === 1 ? v[0] : v) : v;
  switch (t.kind) {
    case 'text': {
      if (typeof one !== 'string' && typeof one !== 'number') return `${f.label} is not text`;
      const s = String(one);
      if (t.lines === 'one' && /\n/.test(s.trim())) return `${f.label} takes one line`;
      const n = [...s.trim()].length;
      if (t.length.max !== undefined && n > t.length.max) return t.length.max === 1 ? `${f.label} takes one character` : `${f.label} takes at most ${t.length.max} characters`;
      if (t.length.min !== undefined && n < t.length.min) return `${f.label} takes at least ${t.length.min} characters`;
      return null;
    }
    case 'number': {
      const n = typeof one === 'number' ? one : typeof one === 'string' && one.trim() !== '' ? Number(one.trim().replace(',', '.')) : NaN;
      if (!Number.isFinite(n)) return `${f.label} is not a number`;
      if (t.min !== undefined && n < t.min) return `${f.label} is less than ${t.min}`;
      if (t.max !== undefined && n > t.max) return `${f.label} is more than ${t.max}`;
      if (t.step !== undefined && Math.abs(n / t.step - Math.round(n / t.step)) > 1e-9) return `${f.label} goes in steps of ${t.step}`;
      return null;
    }
    case 'date': {
      const s = one instanceof Date ? one.toISOString().slice(0, 10) : String(one).trim();
      const day = /^\d{4}-\d{2}-\d{2}/.test(s) && !Number.isNaN(Date.parse(s.slice(0, 10)));
      if (!t.time) return day ? null : `${f.label} is not a date (2026-12-09)`;
      // A time of day after it, where the field takes one: ` 14:30` or `T14:30`, its seconds too.
      const time = /^.{10}(?:[ T]([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?)?$/.test(s);
      return day && time ? null : `${f.label} is not a date (2026-12-09), or a date and a time (2026-12-09 14:30)`;
    }
    case 'checkbox':
      return typeof one === 'boolean' || (typeof one === 'string' && /^(x|X|✓|true|false| ?)$/.test(one.trim())) ? null : `${f.label} is not ticked or unticked`;
    case 'select':
      return t.values.includes(String(one)) ? null : `${f.label} is none of ${t.values.join(', ')}`;
    case 'tags':
    case 'code':
    case 'doclink':
      return null;
  }
}

const isEmpty = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && !v.filter((x) => x !== null && String(x).trim()).length);
const valuesOf = (v: unknown): string[] => (Array.isArray(v) ? v : isEmpty(v) ? [] : [v]).filter((x) => x !== null && x !== undefined && String(x).trim()).map((x) => String(x).trim());

/** A link's target as written in a field: `doc:k7f3q2`, `[doc:k7f3q2](doc:k7f3q2)`, `<doc:k7f3q2>`, or a path. */
function linkTarget(s: string): string {
  const md = /^\[[^\]]*\]\(([^)\s]+)\)$/.exec(s);
  return (md ? md[1]! : s).replace(/^<|>$/g, '');
}

/** An article for a name: "an Observation", "a Field memo". */
const a = (name: string) => `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`;

class Checker {
  readonly findings: ShapeFinding[] = [];
  readonly values: Record<string, unknown> = {};
  /**
   * The link said once for a list's items (0612): the nearest paragraph before the list starting with a link, else the
   * heading of the section holding it, where that starts with one. An item starting with no link of its own takes it.
   */
  given: string | null = null;
  /** The link the heading of the section being checked starts with. */
  headingLink: string | null = null;
  constructor(readonly shape: Shape, readonly input: ShapeCheckInput) {}

  get sem() {
    return this.input.semantics;
  }

  say(f: ShapeFinding) {
    this.findings.push(f);
  }

  nameOf(id: string) {
    return this.input.shapeName?.(id) ?? id;
  }

  partSays(name: string): string {
    return shapePartName(this.shape, name);
  }

  /** A link's target followed: not found, or of none of the shapes wanted, said so. */
  followLink(target: string, wanted: string[], where: { part: string | null; field?: string; from: number; to: number }, what: string) {
    if (!wanted.length || !this.input.lookup) return;
    const found = this.input.lookup(target);
    if (!found) {
      this.say({ code: 'link-missing', ...where, says: `${what} links to a document that is not found` });
      return;
    }
    if (!found.shapes.some((s) => wanted.includes(s))) {
      this.say({ code: 'link-shape', ...where, says: `${what} links to a document that is not ${wanted.map((w) => a(this.nameOf(w))).join(' or ')}` });
    }
  }

  checkField(f: ShapeField, v: unknown, where: { part: string | null; field?: string; from: number; to: number }) {
    if (isEmpty(v)) {
      if (f.required) this.say({ code: 'field-missing', ...where, says: `${f.label} is missing`, ...(where.field ? { repair: { t: 'set-field', field: f.id } as ShapeRepair } : {}) });
      return;
    }
    const counted = f.type.kind === 'doclink' || f.type.kind === 'tags' ? valuesOf(v) : null;
    if (counted) {
      if (f.type.kind === 'doclink' && !f.type.many && counted.length > 1) this.say({ code: 'field-value', ...where, says: `${f.label} takes one link` });
      if (f.count.min !== undefined && counted.length < f.count.min) this.say({ code: 'field-value', ...where, says: `${f.label} takes at least ${f.count.min}` });
      if (f.count.max !== undefined && counted.length > f.count.max) this.say({ code: 'field-value', ...where, says: `${f.label} takes at most ${f.count.max}` });
      if (f.type.kind === 'doclink') for (const s of counted) this.followLink(linkTarget(s), f.type.shapes, where, f.label);
      return;
    }
    const p = valueProblem(f, v);
    if (p) this.say({ code: 'field-value', ...where, says: p });
  }

  // ── Elements: does an item match, and what is inside it ───────────────────

  /** Sections a container's expression names, which `any` and `section` then leave to them. */
  claimed(e: ShapeExpr): ((item: Item) => boolean) {
    const sections = [...partsNamed(e, false)].map((n) => this.shape.parts[n]).filter((p): p is Extract<ShapePart, { kind: 'section' }> => p?.kind === 'section');
    return (item) => item.t === 'section' && sections.some((p) => this.headingIs(p.heading, item));
  }

  headingIs(h: ShapeHeading, s: Extract<Item, { t: 'section' }>): boolean {
    if (h.level !== null && s.level !== h.level) return false;
    if (h.id && s.id === h.id) return true;
    if (!h.words.length) return !h.id;
    const w = loose(s.words);
    return h.words.some((x) => loose(x) === w);
  }

  /** The first paragraph's link to a document an item starts with, by what semantics says. */
  startLink(item: Node): string | null {
    let first: Node | null = null;
    item.forEach((n) => {
      if (!first && !this.sem.list?.(n)) first = n;
    });
    if (!first || !this.sem.paragraph?.(first)) return null;
    return this.linkAtStart(first);
  }

  /**
   * The link a list's items are under (0612): the nearest paragraph before it, in the same section, that starts with a
   * link; the paragraphs and lists between it and the list (its comments) passed over, a section ending the search.
   */
  linkBefore(before: Item[]): string | null {
    for (let i = before.length - 1; i >= 0; i--) {
      const b = before[i]!;
      if (b.t === 'section') return null;
      if (!this.sem.paragraph?.(b.node)) continue;
      const link = this.linkAtStart(b.node);
      if (link) return link;
    }
    return null;
  }

  /** The link to a document a paragraph or a heading starts with, by what semantics says. */
  linkAtStart(block: Node): string | null {
    let found: string | null = null;
    let done = false;
    block.forEach((n) => {
      if (done) return;
      if (n.isText && !n.text!.trim() && !n.marks.length) return;
      done = true;
      const d = this.sem.docLink?.(n);
      if (d) found = `doc:${d.id}`;
      else for (const m of n.marks) {
        const href = this.sem.link?.(m);
        if (href && href.startsWith('doc:')) found = href.replace(/#.*$/, '');
      }
    });
    return found;
  }

  /** A paragraph's span field (by its id): its words, from where to where. */
  spanField(node: Node, id: string, base: number): { words: string; from: number; to: number } | null {
    let words = '';
    let from = -1;
    let to = -1;
    node.forEach((n, offset) => {
      // An answer not given: the type's span with no words (`[]{#age .field}`).
      if (this.sem.emptySpan?.(n)?.id === id) {
        if (from < 0) from = base + offset;
        to = base + offset + n.nodeSize;
        return;
      }
      const m = n.marks.find((mk: Mark) => this.sem.span?.(mk)?.id === id);
      if (!m) return;
      if (from < 0) from = base + offset;
      to = base + offset + n.nodeSize;
      words += n.textContent;
    });
    return from < 0 ? null : { words, from, to };
  }

  /** How an item matches an element: as it is ('yes'), nearly, at a finding's cost ('near'), or not ('no'). */
  fits(el: ShapeElement, item: Item, claimed: (item: Item) => boolean): 'yes' | 'near' | 'no' {
    const block = item.t === 'block' ? item.node : null;
    switch (el.t) {
      case 'any': return claimed(item) ? 'no' : 'yes';
      case 'section': return item.t === 'section' && !claimed(item) ? 'yes' : 'no';
      case 'paragraph': return block && this.sem.paragraph?.(block) ? 'yes' : 'no';
      case 'quote': return block && this.sem.quote?.(block) ? 'yes' : 'no';
      case 'table': return block && this.sem.table?.(block) ? 'yes' : 'no';
      case 'item': return block && this.sem.item?.(block) ? 'yes' : 'no';
      case 'div': return block && this.sem.div?.(block) ? 'yes' : 'no';
      case 'code': {
        const c = block ? this.sem.code?.(block) : null;
        return c && (el.language === null || c.language === el.language) ? 'yes' : 'no';
      }
      case 'list': {
        if (!block || !this.sem.list?.(block)) return 'no';
        if (!el.task) return 'yes';
        let tasks = true;
        block.forEach((n) => {
          if (this.sem.item?.(n)?.checked === null) tasks = false;
        });
        return tasks ? 'yes' : 'near';
      }
      case 'part': {
        const p = this.shape.parts[el.name];
        if (!p) return 'no';
        switch (p.kind) {
          case 'section': return item.t === 'section' && this.headingIs(p.heading, item) ? 'yes' : 'no';
          case 'item': return block && this.sem.item?.(block) ? 'yes' : 'no';
          case 'div': {
            const at = block ? this.sem.div?.(block) : null;
            if (!at) return 'no';
            return (p.id === null || at.id === p.id) && (p.class === null || at.classes.includes(p.class)) ? 'yes' : 'no';
          }
          case 'fixed':
            if (!block || !this.sem.paragraph?.(block)) return 'no';
            return normal(block.textContent) === normal(p.text) ? 'yes' : 'near';
          case 'field': {
            if (!block) return 'no';
            if (this.sem.div?.(block)?.id === p.field.id) return 'yes';
            if (!this.sem.paragraph?.(block)) return 'no';
            if (this.spanField(block, p.field.id, item.from + 1)) return p.label === null || normal(block.textContent).startsWith(normal(p.label)) ? 'yes' : 'near';
            return p.label !== null && normal(block.textContent).startsWith(normal(p.label)) ? 'near' : 'no';
          }
        }
      }
    }
  }

  /** An item matched to an element: what is inside it checked, and what it matched. */
  inside(el: ShapeElement, item: Item, before: Item[] = []): ShapeMatch {
    const name = el.t === 'part' ? el.name : el.t;
    const m: ShapeMatch = { part: name, from: item.from, to: item.to, words: item.t === 'section' ? item.words : '', children: [] };
    if (el.t === 'list' && item.t === 'block') {
      const items = itemsOf(item.node, item.from + 1, this.sem);
      const outer = this.given;
      this.given = this.linkBefore(before) ?? this.headingLink;
      try {
        if (el.items) m.children = this.sequence(el.items, items, item.to - 1, name);
        else m.children = items.map((it) => this.itemMatch('item', it));
      } finally {
        this.given = outer;
      }
      if (el.task) {
        item.node.forEach((n, offset) => {
          if (this.sem.item?.(n)?.checked === null) this.say({ code: 'part-unexpected', part: null, from: item.from + 1 + offset, to: item.from + 1 + offset + n.nodeSize, says: 'This item has no box: the list takes tasks' });
        });
      }
      return m;
    }
    if (el.t === 'item' && item.t === 'block') return this.itemMatch('item', item);
    if (el.t !== 'part') return m;
    const p = this.shape.parts[el.name]!;
    switch (p.kind) {
      case 'section':
        if (item.t === 'section' && p.content) {
          const outer = [this.headingLink, this.given] as const;
          this.headingLink = this.linkAtStart(item.node);
          this.given = null;
          try {
            m.children = this.sequence(p.content, item.children, item.to, el.name);
          } finally {
            [this.headingLink, this.given] = outer;
          }
        }
        return m;
      case 'item': {
        const given = this.given;
        const im = this.itemMatch(el.name, item);
        if (item.t === 'block' && p.starts) {
          const own = this.startLink(item.node);
          const where = { part: el.name, from: item.from, to: item.to };
          if (own) this.followLink(own, p.starts.doclink, where, 'This item');
          else if (given) this.followLink(given, p.starts.doclink, where, 'The link this list is under');
          else this.say({ code: 'item-start', ...where, says: `This item does not start with a link to ${p.starts.doclink.map((s) => a(this.nameOf(s))).join(' or ') || 'a document'}, nor is its list under one` });
        }
        if (item.t === 'block' && p.content) im.children = this.sequence(p.content, itemsOf(item.node, item.from + 1, this.sem), item.to - 1, el.name);
        return im;
      }
      case 'div':
        if (item.t === 'block' && p.content) m.children = this.sequence(p.content, itemsOf(item.node, item.from + 1, this.sem), item.to - 1, el.name);
        return m;
      case 'fixed': {
        const words = item.t === 'block' ? item.node.textContent : '';
        m.words = words;
        if (normal(words) !== normal(p.text)) {
          this.say({ code: 'part-changed', part: el.name, from: item.from, to: item.to, says: `These words are not the shape’s: ${this.partSays(el.name)}`, repair: { t: 'restore-text', part: el.name, text: p.text, from: item.from, to: item.to } });
        }
        return m;
      }
      case 'field': {
        if (item.t !== 'block') return m;
        const span = this.sem.div?.(item.node) ? null : this.spanField(item.node, p.field.id, item.from + 1);
        const words = this.sem.div?.(item.node) ? item.node.textContent : (span?.words ?? '');
        m.words = words;
        const value = p.field.type.kind === 'checkbox' ? /^(x|X|✓)$/.test(words.trim()) : words;
        this.values[p.field.id] = value;
        const where = { part: el.name, from: span?.from ?? item.from, to: span?.to ?? item.to };
        if (p.label !== null && !this.sem.div?.(item.node) && !normal(item.node.textContent).startsWith(normal(p.label))) {
          this.say({ code: 'part-changed', part: el.name, from: item.from, to: item.to, says: `The words before ${p.field.label} are not the shape’s: “${p.label}”` });
        }
        if (!span && !this.sem.div?.(item.node)) this.say({ code: 'field-missing', ...where, says: `${p.field.label} has no place for its answer` });
        else this.checkField(p.field, p.field.type.kind === 'checkbox' ? (words.trim() ? words.trim() : ' ') : words, where);
        return m;
      }
    }
  }

  itemMatch(part: string, item: Item): ShapeMatch {
    if (item.t !== 'block') return { part, from: item.from, to: item.to, words: item.words, children: [] };
    let words = '';
    item.node.forEach((n) => {
      if (!words && !this.sem.list?.(n)) words = n.textContent;
    });
    const link = this.startLink(item.node) ?? this.given;
    return { part, from: item.from, to: item.to, words: normal(words), checked: this.sem.item?.(item.node)?.checked ?? null, ...(link ? { links: [link] } : {}), children: [] };
  }

  // ── A sequence: the alignment with fewest findings ────────────────────────

  /**
   * A container's items matched to an expression: the alignment with fewest findings (an item not expected, a part
   * missing, a near match each cost one), what matched checked inside, and the findings said. `end` is where a part
   * missing at the end would go.
   */
  sequence(expr: ShapeExpr, items: Item[], end: number, container: string | null): ShapeMatch[] {
    const nfa = compile(expr);
    const claimed = this.claimed(expr);
    const n = items.length;
    const S = nfa.states;
    const key = (i: number, s: number) => i * S + s;
    const dist = new Array<number>((n + 1) * S).fill(Infinity);
    const prev = new Array<{ from: number; op: 'eps' | 'take' | 'near' | 'miss' | 'skip'; edge?: Edge } | undefined>((n + 1) * S);
    const deque: number[] = [];
    dist[key(0, nfa.start)] = 0;
    deque.push(key(0, nfa.start));
    const relax = (from: number, i: number, s: number, cost: number, op: 'eps' | 'take' | 'near' | 'miss' | 'skip', edge?: Edge) => {
      const k = key(i, s);
      const d = dist[from]! + cost;
      if (d < dist[k]!) {
        dist[k] = d;
        prev[k] = { from, op, ...(edge ? { edge } : {}) };
        if (cost === 0) deque.unshift(k);
        else deque.push(k);
      }
    };
    const done = new Uint8Array((n + 1) * S);
    while (deque.length) {
      const k = deque.shift()!;
      if (done[k]) continue;
      done[k] = 1;
      const i = Math.floor(k / S);
      const s = k % S;
      // Unshifted in reverse, so that the first of equal choices is taken first.
      const out = nfa.edges[s]!;
      if (i < n) relax(k, i + 1, s, 1, 'skip');
      for (let e = out.length - 1; e >= 0; e--) {
        const edge = out[e]!;
        if (!edge.el) {
          relax(k, i, edge.to, 0, 'eps', edge);
          continue;
        }
        relax(k, i, edge.to, 1, 'miss', edge);
        if (i < n) {
          const f = this.fits(edge.el, items[i]!, claimed);
          if (f === 'yes') relax(k, i + 1, edge.to, 0, 'take', edge);
          else if (f === 'near') relax(k, i + 1, edge.to, 1, 'near', edge);
        }
      }
    }
    // Back from the end, the steps in order.
    let at = key(n, nfa.accept);
    const steps: { op: 'eps' | 'take' | 'near' | 'miss' | 'skip'; edge?: Edge; i: number }[] = [];
    while (prev[at]) {
      const p = prev[at]!;
      steps.push({ op: p.op, edge: p.edge, i: Math.floor(p.from / S) });
      at = p.from;
    }
    steps.reverse();
    const matches: ShapeMatch[] = [];
    const missing: { part: string; el: ShapeElement; at: number; i: number }[] = [];
    const unexpected: { item: Item; i: number }[] = [];
    for (const st of steps) {
      if (st.op === 'take' || st.op === 'near') matches.push(this.inside(st.edge!.el!, items[st.i]!, items.slice(0, st.i)));
      else if (st.op === 'skip') unexpected.push({ item: items[st.i]!, i: st.i });
      else if (st.op === 'miss') {
        const el = st.edge!.el!;
        missing.push({ part: el.t === 'part' ? el.name : el.t, el, at: st.i < n ? items[st.i]!.from : end, i: st.i });
      }
    }
    // A part both missing and found out of its place: one finding, where it is.
    for (const miss of missing) {
      const u = miss.el.t === 'part' ? unexpected.findIndex((x) => this.fits(miss.el, x.item, () => false) === 'yes') : -1;
      if (u >= 0) {
        const { item } = unexpected.splice(u, 1)[0]!;
        this.say({ code: 'part-out-of-order', part: miss.part, from: item.from, to: item.to, says: `${this.partSays(miss.part)} is out of its place` });
        matches.push(this.inside(miss.el, item));
        continue;
      }
      this.say(this.missingFinding(miss.el, miss.at, container, items, miss.i));
    }
    for (const { item } of unexpected) {
      const what = item.t === 'section' ? `The section “${item.words}”` : 'This';
      this.say({ code: 'part-unexpected', part: container, from: item.from, to: item.to, says: `${what} is not expected ${container ? `in ${this.partSays(container)}` : `in ${a(this.shape.name)}`} here` });
    }
    return matches.sort((x, y) => x.from - y.from);
  }

  missingFinding(el: ShapeElement, at: number, container: string | null, items: Item[], i: number): ShapeFinding {
    const name = el.t === 'part' ? el.name : el.t;
    const p = el.t === 'part' ? this.shape.parts[el.name] : undefined;
    const base = { code: 'part-missing' as const, part: el.t === 'part' ? el.name : container, from: at, to: at };
    if (p?.kind === 'section') {
      const heading = p.heading.words[0] ?? p.heading.id ?? p.name;
      // A section missing goes at the level of those beside it, else one below its container's.
      const beside = items.find((x) => x.t === 'section') as Extract<Item, { t: 'section' }> | undefined;
      const level = p.heading.level ?? beside?.level ?? 2;
      return { ...base, says: `${heading} is missing`, repair: { t: 'add-section', part: p.name, heading, level, at } };
    }
    if (p?.kind === 'fixed') return { ...base, says: `The words ${this.partSays(name)} are missing`, repair: { t: 'restore-text', part: name, text: p.text, from: at, to: at } };
    if (p?.kind === 'field') return { ...base, code: 'field-missing', says: `${this.partSays(name)} is missing` };
    void i;
    const what: Record<string, string> = { list: 'A list', tasklist: 'A task list', paragraph: 'A paragraph', quote: 'A quotation', table: 'A table', code: 'A block of code', section: 'A section', item: 'An item', div: 'A block', any: 'Something' };
    const label = el.t === 'list' && el.task ? what.tasklist! : (what[name] ?? `${a(name)}`);
    return { ...base, says: `${label} is missing${container ? ` in ${this.partSays(container)}` : ''}` };
  }
}

// ── Expressions as automata ─────────────────────────────────────────────────

interface Edge {
  to: number;
  el: ShapeElement | null;
}

interface Nfa {
  states: number;
  start: number;
  accept: number;
  edges: Edge[][];
}

/** The most a `{n,m}` is unrolled to, so a shape cannot ask for an automaton of millions of states. */
const MOST_REPEATED = 50;

function compile(expr: ShapeExpr): Nfa {
  const edges: Edge[][] = [];
  const state = () => edges.push([]) - 1;
  const edge = (from: number, to: number, el: ShapeElement | null) => edges[from]!.push({ to, el });
  const build = (e: ShapeExpr, from: number): number => {
    switch (e.t) {
      case 'el': {
        const to = state();
        edge(from, to, e.el);
        return to;
      }
      case 'seq':
        return e.items.reduce((at, x) => build(x, at), from);
      case 'alt': {
        const to = state();
        for (const x of e.items) edge(build(x, from), to, null);
        return to;
      }
      case 'rep': {
        let at = from;
        const min = Math.min(e.min, MOST_REPEATED);
        for (let k = 0; k < min; k++) at = build(e.e, at);
        if (e.max === Infinity) {
          const loop = state();
          edge(at, loop, null);
          const back = build(e.e, loop);
          edge(back, loop, null);
          return loop;
        }
        const end = state();
        edge(at, end, null);
        for (let k = min; k < Math.min(e.max, MOST_REPEATED); k++) {
          at = build(e.e, at);
          edge(at, end, null);
        }
        return end;
      }
    }
  };
  const start = state();
  const accept = build(expr, start);
  return { states: edges.length, start, accept, edges };
}

/**
 * A document checked against a shape: what each part matched, each field's value, and what does not fit. Pure: the
 * same document and shape give the same result, in the host and in the page.
 * @since shapes.definitions 1.2
 */
export function checkShape(shape: Shape, input: ShapeCheckInput): ShapeResult {
  const c = new Checker(shape, input);
  for (const f of shape.fields) {
    const v = input.fields[f.id];
    c.values[f.id] = v;
    c.checkField(f, v, { part: null, field: f.id, from: 0, to: 0 });
  }
  // The version it was written to, where its header says one (optional, never asked for): another than the shape's is
  // said, the document checked against the shape as it is now all the same, and its repair brings the number up to it.
  const said = versionWritten(input.fields, shape.id);
  const written = said === null || Number.isNaN(said) ? null : said;
  const where = { part: null, field: SHAPE_VERSION_FIELD, from: 0, to: 0 };
  const repair: ShapeRepair = { t: 'set-version', version: shape.version };
  if (said !== null && Number.isNaN(said)) c.say({ code: 'field-value', ...where, says: `The version of ${shape.name} it says it was written to is not a whole number from 1`, repair });
  else if (written !== null && written < shape.version) c.say({ code: 'shape-version', ...where, says: `Written to version ${written} of ${shape.name}, which is at version ${shape.version} now`, repair });
  else if (written !== null && written > shape.version) c.say({ code: 'shape-version', ...where, says: `Written to version ${written} of ${shape.name}, newer than its version ${shape.version} here`, repair });
  const items = itemsOf(input.doc, 0, input.semantics, input.isHeader);
  const matches = c.sequence(shape.body, items, input.doc.content.size, null);
  return { shape: shape.id, version: shape.version, written, matches, values: c.values, findings: c.findings };
}

/**
 * What a new document of a shape begins with (0586 §8): the blocks its body requires, in order, made in the type's
 * schema by its semantics' makers: each required section's heading with its id (so renaming or translating its words
 * does not lose it), at the level it says (else one below the section it is in, from 2), and what its own content
 * requires; each fixed part's words; each field in the body, empty, with the words before it (a short answer a span in
 * a paragraph, `How old are you? []{#age .field}`; a long one a div, `::: {#story .field}`). What is optional, and what
 * the type has no maker for, is left out. Of a choice, its first way.
 * @since shapes.definitions 1.2
 */
export function starterBlocks(shape: Shape, make: NonNullable<DocumentSemantics['make']>): Node[] {
  const out: Node[] = [];
  const walk = (e: ShapeExpr, level: number, depth: number) => {
    if (depth > 20) return;
    switch (e.t) {
      case 'seq':
        for (const x of e.items) walk(x, level, depth + 1);
        return;
      case 'alt':
        if (e.items[0]) walk(e.items[0], level, depth + 1);
        return;
      case 'rep':
        for (let k = 0; k < Math.min(e.min, 3); k++) walk(e.e, level, depth + 1);
        return;
      case 'el': {
        if (e.el.t !== 'part') return;
        const p = shape.parts[e.el.name];
        if (p?.kind === 'section') {
          const at = p.heading.level ?? level;
          const h = make.heading?.(at, p.heading.words[0] ?? p.name, p.heading.id ?? undefined);
          if (h) out.push(h);
          if (p.content) walk(p.content, Math.min(6, at + 1), depth + 1);
        } else if (p?.kind === 'fixed') {
          const para = make.paragraph?.(p.text);
          if (para) out.push(para);
        } else if (p?.kind === 'field') {
          const attributes = { id: p.field.id, classes: ['field'] };
          if (p.field.type.kind === 'text' && p.field.type.lines === 'many') {
            const div = make.div?.(attributes);
            if (div) out.push(div);
          } else {
            const para = make.paragraph?.(p.label === null ? '' : `${p.label} `);
            const span = make.span?.('', attributes);
            if (para && span) out.push(para.copy(para.content.addToEnd(span)));
          }
        }
      }
    }
  };
  walk(shape.body, 2, 0);
  return out;
}

/** A part's name for people: a section's heading, a field's label, a fixed part's words (cut short), else its name. @since shapes.definitions 1.2 */
export function shapePartName(shape: Shape, name: string): string {
  const p = shape.parts[name];
  if (!p) return name;
  if (p.kind === 'section') return p.heading.words[0] ?? p.called ?? p.heading.id ?? name;
  if (p.kind === 'item') return p.called ?? name;
  if (p.kind === 'field') return p.label ?? p.field.label;
  if (p.kind === 'fixed') return `“${p.text.length > 40 ? `${p.text.slice(0, 37)}…` : p.text}”`;
  return name;
}

/** Whether a shape's guard keeps what a finding says is lost (0586 §7), from least to most. */
function guarded(shape: Shape, f: ShapeFinding): boolean {
  const section = f.part !== null && shape.parts[f.part]?.kind === 'section';
  switch (shape.guard) {
    case 'none': return false;
    case 'headings': return section && (f.code === 'part-missing' || f.code === 'part-out-of-order');
    case 'parts': return f.code === 'part-missing' || f.code === 'part-out-of-order' || f.code === 'part-changed' || f.code === 'field-missing';
    case 'content': return f.code === 'part-missing' || f.code === 'part-out-of-order' || f.code === 'part-changed' || f.code === 'field-missing' || f.code === 'part-unexpected';
  }
}

/**
 * Whether an edit breaks what held (0586 §7): the first finding of the document after it that its shape's guard keeps
 * and that the document before it did not have as many of (a required heading deleted, fixed words changed, a required
 * answer emptied; under `content`, a block a part does not take); null where it breaks nothing. What did not fit before
 * stays editable: only what held is kept.
 * @since shapes.definitions 1.2
 */
export function guardRefuses(shape: Shape, before: ShapeResult, after: ShapeResult): ShapeFinding | null {
  if (shape.guard === 'none') return null;
  const key = (f: ShapeFinding) => `${f.code} ${f.part ?? ''} ${f.field ?? ''}`;
  const had = new Map<string, number>();
  for (const f of before.findings) if (guarded(shape, f)) had.set(key(f), (had.get(key(f)) ?? 0) + 1);
  for (const f of after.findings) {
    if (!guarded(shape, f)) continue;
    const n = had.get(key(f)) ?? 0;
    if (n <= 0) return f;
    had.set(key(f), n - 1);
  }
  return null;
}

/**
 * What a section takes, read from its content expression (0607): the items of its lists (the part they are, and
 * whether the first list it names is a task list), and the sections it takes as named groups of them (a section part
 * whose heading names neither words nor an id: any heading, its words the group's name). What a control adding one
 * offers, for any shape; nothing where its part says no content.
 */
export interface ShapeTakes {
  items: { part: string; task: boolean } | null;
  groups: string[];
}

/** What a section takes (`ShapeTakes`). @since shapes.definitions 1.2 */
export function partTakes(shape: Shape, name: string): ShapeTakes {
  const p = shape.parts[name];
  const out: ShapeTakes = { items: null, groups: [] };
  if (p?.kind !== 'section' || !p.content) return out;
  const walk = (e: ShapeExpr) => {
    if (e.t === 'rep') return walk(e.e);
    if (e.t !== 'el') return e.items.forEach(walk);
    const el = e.el;
    if (el.t === 'list' && el.items && !out.items) {
      const item = [...partsNamed(el.items, false)].find((n) => shape.parts[n]?.kind === 'item');
      if (item) out.items = { part: item, task: el.task };
    } else if (el.t === 'part') {
      const g = shape.parts[el.name];
      if (g?.kind === 'section' && !g.heading.words.length && !g.heading.id && !out.groups.includes(el.name)) out.groups.push(el.name);
    }
  };
  walk(p.content);
  return out;
}

/** Every match of a part, however deep. @since shapes.definitions 1.2 */
export function matchesOf(matches: readonly ShapeMatch[], part: string): ShapeMatch[] {
  const out: ShapeMatch[] = [];
  const walk = (ms: readonly ShapeMatch[]) => {
    for (const m of ms) {
      if (m.part === part) out.push(m);
      walk(m.children);
    }
  };
  walk(matches);
  return out;
}

// ── Dates said otherwise ────────────────────────────────────────────────────

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const pad2 = (n: number) => String(n).padStart(2, '0');
/** A day that is one: its month 1–12, its day in that month. */
const realDay = (y: number, m: number, d: number) => m >= 1 && m <= 12 && d >= 1 && d <= new Date(Date.UTC(y, m, 0)).getUTCDate();

/**
 * A value that says a date, as a date field writes one (0602): `2026-12-09`, or `2026-12-09 14:30` where `time` and it
 * says a time of day. Read: ISO's (`2025-12-13`, `2025-12-13T10:20:00.000Z`, a moment with a zone said in this
 * computer's time), a range's first (`2024-01-05 → 2024-01-08`), `2025/12/13`, and a month by name (`December 13,
 * 2025 3:45 PM`, `13 Dec 2025`), with Notion's `@` before it. The whole value must be the date: words around one are
 * not read for it. Null where it says none; a list, its first that does.
 * @since shapes.definitions 1.2
 */
export function dateIn(value: unknown, time = false): string | null {
  if (Array.isArray(value)) {
    for (const v of value) {
      const d = dateIn(v, time);
      if (d) return d;
    }
    return null;
  }
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    // A day alone (YAML's `2025-12-13`, read as midnight in UTC): that day, wherever this computer is.
    if (!value.getUTCHours() && !value.getUTCMinutes() && !value.getUTCSeconds() && !value.getUTCMilliseconds()) return value.toISOString().slice(0, 10);
    return `${value.getFullYear()}-${pad2(value.getMonth() + 1)}-${pad2(value.getDate())}${time && (value.getHours() || value.getMinutes()) ? ` ${pad2(value.getHours())}:${pad2(value.getMinutes())}` : ''}`;
  }
  if (typeof value !== 'string') return null;
  const s = value.trim().replace(/^@\s*/, '').split(/\s*(?:→|–|—| to )\s*/)[0]!.trim();
  const out = (y: number, m: number, d: number, hh?: number, mm?: number) =>
    realDay(y, m, d) ? `${y}-${pad2(m)}-${pad2(d)}${time && hh !== undefined && mm !== undefined && hh < 24 && mm < 60 ? ` ${pad2(hh)}:${pad2(mm)}` : ''}` : null;
  // ISO's: a moment with its zone said is this computer's time there.
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?)?$/i.exec(s);
  if (iso) {
    const [, y, m, d, hh, mm, zone] = iso;
    if (zone && realDay(+y!, +m!, +d!)) return dateIn(new Date(s.replace(' ', 'T')), time);
    return out(+y!, +m!, +d!, hh === undefined ? undefined : +hh, mm === undefined ? undefined : +mm);
  }
  const slashed = /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/.exec(s);
  if (slashed) return out(+slashed[1]!, +slashed[2]!, +slashed[3]!);
  // A month by name, before or after its day; a time of day after the year (`3:45 PM`, `15:45`).
  const clock = String.raw`(?:,?\s+(?:at\s+)?(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]\.?m\.?)?)?`;
  const named = new RegExp(String.raw`^(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+)?(?:([a-z]{3,})\.?\s+(\d{1,2})(?:st|nd|rd|th)?|(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3,})\.?),?\s+(\d{4})${clock}$`, 'i').exec(s);
  if (!named) return null;
  const monthName = (named[1] ?? named[4])!.toLowerCase();
  const m = MONTHS.indexOf(monthName.slice(0, 3)) + 1;
  if (!m || !('january february march april may june july august september october november december sept'.split(' ').some((full) => full.startsWith(monthName)))) return null;
  let hh = named[6] === undefined ? undefined : +named[6];
  const ampm = named[8]?.[0]?.toLowerCase();
  if (hh !== undefined && ampm) {
    if (hh < 1 || hh > 12) return null;
    hh = (hh % 12) + (ampm === 'p' ? 12 : 0);
  }
  return out(+named[5]!, m, +(named[2] ?? named[3])!, hh, named[7] === undefined ? undefined : +named[7]);
}
