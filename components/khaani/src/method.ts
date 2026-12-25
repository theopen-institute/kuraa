// Kuraa Khaani's method (docs/decisions/0570-kuraa-khaani.md): its six kinds of writing, a project's file, what a
// concept map's three sections say, and the next steps a project's documents leave. Pure: what the host part reads it
// gives here, and what this gives back it serves (./index.ts); the page shows it (./Dashboard.vue).
//
//   a project       a folder with `.kuraa-khaani.yml` in it, plain YAML:
//                     # Kuraa Khaani project
//                     code: urn:uuid:…          its code in the workspace's codebook (step 2): its codes are those under it
//                     library:                  the reference library its reading responses read from (0600: a Zotero group)
//                       source: zotero
//                       id: groups/456
//                       name: Seminar readings
//                     kindsFrom:                where a document's kind was said before (an import's field), copied from
//                       field: type
//                       values: { Observation: observation, Field memo: field-memo }
//                     folders:                  where documents of each kind are kept, in the project's folder (0599: moved there)
//                       observation: Observations
//   its documents   those anywhere in the folder whose header names a kind:
//                     khaani-type: field-memo
//                     from: [doc:k7f3q2]        what it was written from, by id (0182)
//                     argument: …               a theory memo's: the concept map's claim it takes up
//                     source: …                 a reading response's: what it reads (a path, a URL, a Zotero link, a key)
//                     code: urn:uuid:…          a concept map's: the code it explains (its id; its name, as step 1 wrote it, read too)
import { isMap, parseDocument, stringify } from 'yaml';
import { dateIn, matchesOf, type Shape, type ShapeResult } from '@kuraa-writer/shapes/contract';

export const PROJECT_FILE = '.kuraa-khaani.yml';
/**
 * The header field naming a document's kind (0597): `khaani-type`, so Khaani's other fields can be `khaani-…` beside it.
 */
export const KIND_FIELD = 'khaani-type';
/** The header field a new observation is dated by: the day it was made, on the writer's computer. */
export const DATE_FIELD = 'khaani-date';
/** The header field an observation says where it was made in (0598). */
export const LOCATION_FIELD = 'khaani-location';

export const KINDS = ['observation', 'field-memo', 'reading-response', 'literature-memo', 'concept-map', 'theory-memo'] as const;
export type Kind = (typeof KINDS)[number];
export const isKind = (v: unknown): v is Kind => typeof v === 'string' && (KINDS as readonly string[]).includes(v);

/** Each kind: what it is called, where its documents go unless the project says, what it is written from, and what the method says it is. */
export const KIND: Record<Kind, { one: string; many: string; folder: string; from: Kind | null; about: string }> = {
  observation: { one: 'Observation', many: 'Observations', folder: 'Observations', from: null, about: 'What you observed, as prose or R Markdown.' },
  'field-memo': { one: 'Field memo', many: 'Field memos', folder: 'Field memos', from: 'observation', about: 'A second draft of observations, telling a story.' },
  'reading-response': { one: 'Reading response', many: 'Reading responses', folder: 'Reading responses', from: null, about: 'Notes taken while reading, linked to what was read.' },
  'literature-memo': { one: 'Literature memo', many: 'Literature memos', folder: 'Literature memos', from: 'reading-response', about: 'Free-form writing in engagement with reading responses, discussing what was read.' },
  'concept-map': { one: 'Concept map', many: 'Concept maps', folder: 'Concept maps', from: null, about: 'Explains a code: its observations, arguments and next steps.' },
  'theory-memo': { one: 'Theory memo', many: 'Theory memos', folder: 'Theory memos', from: 'concept-map', about: 'Free-form writing that takes up an argument of a concept map.' },
};

/**
 * Each kind's colour in a graph (0572 §1d): its line's hue (the dashboard's, styles.css), deep for the kind written
 * first-hand, lighter for what is written from it, so a line's two read as one and apart.
 */
export const KIND_COLOUR: Record<Kind, string> = {
  observation: '#0f766e',
  'field-memo': '#2bb3a3',
  'reading-response': '#7c3aed',
  'literature-memo': '#a98bf5',
  'concept-map': '#c2410c',
  'theory-memo': '#f28a4b',
};

/** The method's three lines of work, each a kind and what is written from it. */
export const LINES: { id: 'field' | 'reading' | 'concepts'; label: string; kinds: [Kind, Kind]; about: string }[] = [
  { id: 'field', label: 'Field', kinds: ['observation', 'field-memo'], about: 'Observations, and the field memos written from them.' },
  { id: 'reading', label: 'Reading', kinds: ['reading-response', 'literature-memo'], about: 'Reading responses, and the literature memos that discuss them.' },
  { id: 'concepts', label: 'Concepts', kinds: ['concept-map', 'theory-memo'], about: 'Codes, their concept maps, and theory memos.' },
];
export type Line = (typeof LINES)[number];
export type LineId = Line['id'];
export const isLine = (v: unknown): v is LineId => LINES.some((l) => l.id === v);
/** The line a kind is in. */
export const lineOf = (k: Kind): Line => LINES.find((l) => l.kinds.includes(k))!;

// ── The project's file ──────────────────────────────────────────────────────

export interface Project {
  folder: string;
  /** Its code in the workspace's codebook: the codes under it are the project's (step 2); null for none yet. */
  code: string | null;
  /** Where a document's kind is copied from: a header field, and the kind each of its values says; null for none. */
  kindsFrom: KindsFrom | null;
  /** The reference library its reading responses read from (0600: a Zotero group): items found and linked from it alone; null for every library of the writer's. */
  library: ProjectLibrary | null;
  /** Where documents of each kind are kept (0599: moved there, and new ones made there), a folder inside the project's ('' the project's own). */
  folders: Record<Kind, string>;
}

/**
 * A reference library, as a project names it (0600): its source (`zotero`) and its id there (`groups/456`), the same
 * for everyone the library is shared with, and its name, as it was when chosen, for those whose key does not reach it.
 */
export interface ProjectLibrary { source: string; id: string; name: string }

const folderOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
export const projectFileOf = (folder: string) => (folder ? `${folder}/${PROJECT_FILE}` : PROJECT_FILE);
/** The project a file is the file of ('' the top level), or null for any other file. */
export const projectFolder = (path: string): string | null => (path === PROJECT_FILE || path.endsWith(`/${PROJECT_FILE}`) ? folderOf(path) : null);

/** A folder named inside a project: no `..`, no leading or trailing `/`; null for one that will not do. */
function innerFolder(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const f = v.trim().replace(/^\/+|\/+$/g, '');
  return f.split('/').some((s) => s === '..' || s === '.' || s.startsWith('.kuraa')) ? null : f;
}

// ── Its favorites (1033) ────────────────────────────────────────────────────

/**
 * A project's favorites, the same for everyone in the workspace: a file beside the project's, a document a line, by its
 * path in the project's folder. A file of its own, not lines of the project's (a merge of two changes made at once can
 * leave both between marks, by which the project's could not be read at all), and never the documents': marking one
 * changes nothing of it, nor when it last changed.
 */
export const FAVORITES_FILE = '.kuraa-khaani-favorites';
export const favoritesFileOf = (folder: string) => (folder ? `${folder}/${FAVORITES_FILE}` : FAVORITES_FILE);
/** The project a favorites file is of ('' the top level), or null for any other file. */
export const favoritesFolder = (path: string): string | null => (path === FAVORITES_FILE || path.endsWith(`/${FAVORITES_FILE}`) ? folderOf(path) : null);

/**
 * The favorites a file names, as paths in the project's folder. Two changes made at once and kept between a merge's marks
 * are both read: what either side names is a favorite (what both began from, between `|||||||` and `=======`, is not
 * read, so one both took away stays away).
 */
export function readFavorites(text: string | null): Set<string> {
  const out = new Set<string>();
  let base = false;
  for (const raw of (text ?? '').split(/\r?\n/)) {
    if (/^(<{7}|>{7})( |$)/.test(raw)) base = false;
    else if (/^\|{7}( |$)/.test(raw)) base = true;
    else if (/^={7}$/.test(raw)) base = false;
    else if (!base && raw) out.add(raw);
  }
  return out;
}

/** A favorites file's text (in order, so that two devices write the same), or null for none: no file. */
export const writeFavorites = (favorites: Iterable<string>): string | null => {
  const list = [...new Set(favorites)].sort();
  return list.length ? `${list.join('\n')}\n` : null;
};

/**
 * Favorites as they are once a document or a folder of the workspace is renamed or moved: each that was it, or inside
 * it, where it is now; none for one taken out of the project. The same set where nothing of it moved.
 */
export function favoritesMoved(favorites: ReadonlySet<string>, folder: string, from: string, to: string): ReadonlySet<string> {
  const prefix = folder ? `${folder}/` : '';
  let moved = false;
  const out = new Set<string>();
  for (const f of favorites) {
    const at = prefix + f;
    if (at !== from && !at.startsWith(`${from}/`)) {
      out.add(f);
      continue;
    }
    moved = true;
    const now = to + at.slice(from.length);
    if (now.startsWith(prefix)) out.add(now.slice(prefix.length));
  }
  return moved ? out : favorites;
}

/** Documents with the favorites first, each part in the order given. */
export const favoritesFirst = <D extends { favorite?: boolean }>(documents: readonly D[]): D[] => [...documents.filter((d) => d.favorite), ...documents.filter((d) => !d.favorite)];

// ── The project's file, read and written ────────────────────────────────────

/** What a project's file says, read as forgivingly as it can be: what will not do is passed over. */
export function readProject(folder: string, text: string): Project {
  const folders = Object.fromEntries(KINDS.map((k) => [k, KIND[k].folder])) as Record<Kind, string>;
  let code: string | null = null;
  let kindsFrom: KindsFrom | null = null;
  let library: ProjectLibrary | null = null;
  try {
    const doc = parseDocument(text);
    const c = doc.get('code');
    if (typeof c === 'string' && c.trim()) code = c.trim();
    const from = doc.toJS()?.kindsFrom as unknown;
    if (from && typeof from === 'object' && typeof (from as { field?: unknown }).field === 'string') {
      const values: Record<string, Kind> = {};
      const said = (from as { values?: unknown }).values;
      if (said && typeof said === 'object') for (const [v, k] of Object.entries(said)) if (isKind(k)) values[v] = k;
      kindsFrom = { field: (from as { field: string }).field, values };
    }
    const lib = doc.toJS()?.library as unknown;
    if (lib && typeof lib === 'object') {
      const { source, id, name } = lib as Record<string, unknown>;
      if (typeof source === 'string' && source.trim() && typeof id === 'string' && id.trim()) library = { source: source.trim(), id: id.trim(), name: typeof name === 'string' && name.trim() ? name.trim() : id.trim() };
    }
    const said = doc.get('folders');
    if (isMap(said)) {
      for (const k of KINDS) {
        const f = innerFolder(said.get(k));
        if (f !== null) folders[k] = f;
      }
    }
  } catch {
    // A file that does not parse: the defaults.
  }
  return { folder, code, kindsFrom, library, folders };
}

/** A project's file with where kinds are copied from set, all else it says kept as written. */
export function withKindsFrom(text: string, from: KindsFrom): string {
  const doc = parseDocument(text);
  if (doc.errors.length) throw new Error('The project’s file can’t be read. Mend it first.');
  doc.set('kindsFrom', doc.createNode({ field: from.field, values: from.values }));
  return doc.toString();
}

/** A project's file with its code set (null: taken away), all else it says kept as written. */
export function withProjectCode(text: string, code: string | null): string {
  const doc = parseDocument(text);
  if (doc.errors.length) throw new Error('The project’s file can’t be read. Mend it first.');
  if (code) doc.set('code', code);
  else doc.delete('code');
  return doc.toString();
}

/** A project's file with its reference library set (null: taken away, every library of the writer's), all else it says kept as written. */
export function withProjectLibrary(text: string, library: ProjectLibrary | null): string {
  const doc = parseDocument(text);
  if (doc.errors.length) throw new Error('The project’s file can’t be read. Mend it first.');
  if (library) doc.set('library', doc.createNode({ source: library.source, id: library.id, name: library.name }));
  else doc.delete('library');
  return doc.toString();
}

/** A project's file with the folder a kind's documents are kept in set (0599: one renamed), all else it says kept as written. */
export function withKindFolder(text: string, kind: Kind, folder: string): string {
  const doc = parseDocument(text);
  if (doc.errors.length) throw new Error('The project’s file can’t be read. Mend it first.');
  doc.setIn(['folders', kind], folder);
  return doc.toString();
}

// ── A kind's folder (0599) ──────────────────────────────────────────────────

/** The folder a project keeps a kind's documents in, as a path of the workspace ('' the top level). */
export const kindFolderOf = (project: Project, kind: Kind): string => [project.folder, project.folders[kind]].filter(Boolean).join('/');

/** Whether a path is in a folder, or a folder inside it ('' holds everything): as a Mac or Windows names files, case aside. */
const within = (path: string, folder: string) => !folder || path.toLowerCase().startsWith(`${folder.toLowerCase()}/`);

/**
 * Where a project's document of a kind is to go (0599): its kind's folder, or null where it is in its place already. In
 * its place is in its kind's folder or a folder inside it (kept as the writer arranged them), and not deeper in another
 * kind's folder: a field memo under *Observations/Field memos* is moved, as one under *Observations* is.
 */
export function placeFor(project: Project, path: string, kind: Kind): string | null {
  const own = kindFolderOf(project, kind).toLowerCase();
  const deepest = KINDS.map((k) => kindFolderOf(project, k)).filter((f) => within(path, f)).sort((a, b) => b.length - a.length)[0];
  return deepest !== undefined && deepest.toLowerCase() === own ? null : kindFolderOf(project, kind);
}

/**
 * The kind folders of a project as they are once a folder of the workspace is renamed or moved (0599): each that was it,
 * or inside it, where it is now, inside the project's folder. One taken out of the project is left as it was said (its
 * documents left the project with it). Only those that changed.
 */
export function kindFoldersMoved(project: Project, from: string, to: string): Partial<Record<Kind, string>> {
  const out: Partial<Record<Kind, string>> = {};
  for (const k of KINDS) {
    const at = kindFolderOf(project, k);
    if (!at || at === project.folder || (at !== from && !at.startsWith(`${from}/`))) continue;
    const now = to + at.slice(from.length);
    if (project.folder && !now.startsWith(`${project.folder}/`)) continue;
    out[k] = project.folder ? now.slice(project.folder.length + 1) : now;
  }
  return out;
}

/** A new project's file. */
export const newProjectFile = (): string => `# Kuraa Khaani project (docs/decisions/0570): where documents of each kind are kept.\n${stringify({ folders: Object.fromEntries(KINDS.map((k) => [k, KIND[k].folder])) })}`;

// ── A concept map ───────────────────────────────────────────────────────────

export const SECTIONS = ['observations', 'arguments', 'next-steps'] as const;
export type Section = (typeof SECTIONS)[number];
export const SECTION_TITLE: Record<Section, string> = { observations: 'Observations', arguments: 'Arguments', 'next-steps': 'Next steps' };

export interface ConceptMap {
  /** Under Observations: each category (a `###` heading; null before any) and how many locations (list items) it has. */
  observations: { category: string | null; count: number }[];
  /** Under Arguments: each claim (a list item's words). */
  arguments: string[];
  /** Under Next steps: each plan, and whether it is done (a task list's `[x]`). */
  nextSteps: { text: string; done: boolean }[];
  /** The sections it has no heading for. */
  missing: Section[];
  /**
   * The sections its shape asks for: all three, but where the workspace's shape in place of Khaani's leaves one out
   * (0586 step 4). Absent: all three.
   */
  asked?: Section[];
}

/** A list item's words, its marks taken away (emphasis, code, links' addresses). */
export function plain(s: string): string {
  return s
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<doc:[^>]+>/g, '')
    .replace(/[*_`~]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** A finding of a document's shape (0586), as the dashboard is given it: what it is, in words, and what it is about. */
export interface ShapeFindingSaid {
  code: string;
  says: string;
  /** The part it is about (null: the body), and the header field. */
  part: string | null;
  field?: string;
}

/**
 * What a concept map says in its three sections, from what its shape matched (0586: Khaani's `khaani.concept-map`,
 * ./shapes.ts): each category and its locations, each claim, each plan and whether it is done, and the sections it has
 * no heading for. A location is an item of a list under Observations (in a category: under a heading inside it).
 */
export function conceptMapFrom(result: Pick<ShapeResult, 'matches'>, shape?: Pick<Shape, 'parts'>): ConceptMap {
  const map: ConceptMap = { observations: [], arguments: [], nextSteps: [], missing: [] };
  const section = (s: Section) => result.matches.find((m) => m.part === s);
  const obs = section('observations');
  if (obs) {
    // Locations before any category, then each category's.
    const direct = obs.children.filter((c) => c.part === 'list').flatMap((l) => l.children.filter((i) => i.part === 'location'));
    if (direct.length) map.observations.push({ category: null, count: direct.length });
    for (const c of obs.children.filter((x) => x.part === 'category')) map.observations.push({ category: plain(c.words), count: matchesOf(c.children, 'location').length });
  }
  map.arguments = matchesOf(section('arguments')?.children ?? [], 'claim').map((m) => plain(m.words)).filter(Boolean);
  map.nextSteps = matchesOf(section('next-steps')?.children ?? [], 'plan').filter((m) => plain(m.words)).map((m) => ({ text: plain(m.words), done: m.checked === true }));
  const asked = SECTIONS.filter((s) => !shape || s in shape.parts);
  map.missing = asked.filter((s) => !section(s));
  if (asked.length < SECTIONS.length) map.asked = asked;
  return map;
}

/** Two claims the same, whatever their spacing, case and marks. */
export const sameClaim = (a: string, b: string) => plain(a).toLowerCase() === plain(b).toLowerCase();

// ── A new document ──────────────────────────────────────────────────────────

/**
 * What a new document's body begins with besides what its shape requires (0586 §8: a concept map's three sections are
 * its shape's, ./shapes.ts `starterBody`): a theory memo's argument quoted.
 */
export function bodyFor(kind: Kind, o: { argument?: string } = {}): string {
  if (kind === 'theory-memo' && o.argument) return `> ${plain(o.argument)}\n\n`;
  return '';
}

/** What a document written from another is called at first, its title from what it was written from. */
export function titleFrom(kind: Kind, from: string | null, argument?: string): string {
  const short = (s: string) => (s.length > 60 ? `${s.slice(0, 57).trimEnd()}…` : s);
  if (kind === 'theory-memo' && argument) return short(plain(argument));
  if (!from) return `New ${KIND[kind].one.toLowerCase()}`;
  if (kind === 'field-memo') return `${from}, retold`;
  if (kind === 'literature-memo') return `On ${from}`;
  return `${KIND[kind].one}: ${from}`;
}

// ── A project's documents and next steps ────────────────────────────────────

/** A document of a project, as the dashboard shows it. */
export interface KhaaniDocument {
  path: string;
  title: string;
  kind: Kind;
  /** The id it carries (0182), or null. */
  id: string | null;
  /** What it was written from, by path (those found in the project). */
  from: string[];
  /** How many of what its `from` names are not found in the project. */
  fromMissing: number;
  /** What has been written from it, by path. */
  written: string[];
  /** A theory memo's argument. */
  argument: string | null;
  /** A reading response's source. */
  source: string | null;
  /** A concept map's code. */
  code: string | null;
  /** A concept map's sections. */
  map: ConceptMap | null;
  /** What does not fit its kind's shape (0586: ./shapes.ts), in words for people. */
  findings?: ShapeFindingSaid[];
  /** When it last changed (ISO 8601, UTC): its last commit, or now where it is changed and not committed yet; null where the history does not say. */
  changed?: string | null;
  /**
   * The day it is dated: an observation's `khaani-date` (a time of day after it where one is written), null where it has
   * none (0602: never another field's, which is offered instead); another kind's, the latest day its header names.
   */
  dated?: string | null;
  /** An observation not dated: the dates its other fields say (0602: an import's `created-time`), by field; else null. */
  datesSaid?: Record<string, string> | null;
  /** Its words, as its type counts them. */
  words?: number;
  /** An observation's place (`khaani-location`), or null. */
  location?: string | null;
  /** One of the project's favorites (1033). */
  favorite?: boolean;
}

/** The latest day a header's fields name (`2024-01-05`, a range's end, a moment's day), or null. */
export function datedIn(fields: Record<string, unknown>): string | null {
  let best: string | null = null;
  const see = (v: unknown) => {
    if (typeof v === 'string') {
      for (const m of v.matchAll(/\b(\d{4}-\d{2}-\d{2})\b/g)) if (best === null || m[1]! > best) best = m[1]!;
    } else if (v instanceof Date && !Number.isNaN(v.getTime())) {
      see(v.toISOString());
    } else if (Array.isArray(v)) {
      v.forEach(see);
    }
  };
  for (const v of Object.values(fields)) see(v);
  return best;
}

// ── Dates taken from another field (an import's, 0602) ──────────────────────

/** Fields no date is taken from: the document's own, and Kuraa's. */
const NOT_DATES = new Set(['title', KIND_FIELD, DATE_FIELD, 'kuraa-document-id', 'document-id', 'shape-version']);

/** The day a document of a kind is dated by (see {@link KhaaniDocument.dated}). */
export function datedBy(kind: Kind, fields: Record<string, unknown>): string | null {
  return kind === 'observation' ? dateIn(fields[DATE_FIELD], true) : datedIn(fields);
}

/** An observation's dates said in its other fields, each as `khaani-date` takes one; null where it is dated, or none is said. */
export function datesSaid(fields: Record<string, unknown>): Record<string, string> | null {
  if (fields[DATE_FIELD] !== undefined && fields[DATE_FIELD] !== null && String(fields[DATE_FIELD]).trim() !== '') return null;
  const out: Record<string, string> = {};
  for (const [field, v] of Object.entries(fields)) {
    if (NOT_DATES.has(field) || field.startsWith('kuraa-')) continue;
    const d = dateIn(v, true);
    if (d) out[field] = d;
  }
  return Object.keys(out).length ? out : null;
}

/**
 * The fields observations not dated could take their date from, each with how many say one: the likeliest first (the
 * most; among as many, one saying when it was made, as Notion's `created-time`, then one called a date, then by name).
 */
export function dateFields(documents: readonly Pick<KhaaniDocument, 'datesSaid'>[]): { field: string; documents: number }[] {
  const by = new Map<string, number>();
  for (const d of documents) for (const field of Object.keys(d.datesSaid ?? {})) by.set(field, (by.get(field) ?? 0) + 1);
  const rank = (f: string) => (/creat/i.test(f) ? 0 : /date|day|when/i.test(f) ? 1 : /edit|modif|updat/i.test(f) ? 3 : 2);
  return [...by].map(([field, documents]) => ({ field, documents })).sort((a, b) => b.documents - a.documents || rank(a.field) - rank(b.field) || a.field.localeCompare(b.field));
}

/** Documents, latest first: last changed, then the day their header names, then by title. */
export function latestFirst<D extends Pick<KhaaniDocument, 'title' | 'changed' | 'dated'>>(documents: readonly D[]): D[] {
  const desc = (a?: string | null, b?: string | null) => (a === b ? 0 : !a ? 1 : !b ? -1 : a < b ? 1 : -1);
  return [...documents].sort((a, b) => desc(a.changed, b.changed) || desc(a.dated, b.dated) || a.title.localeCompare(b.title));
}

/** A next step: what it is, the document it is about, and what does it. */
export interface Step {
  id: string;
  /** What it is, for people. */
  text: string;
  /** The document it is about. */
  about: string;
  /** What does it: a document of a kind made from this one (an argument taken up), or the document opened. */
  action: { make: Kind; from?: string; argument?: string; code?: string; title: string } | { open: string } | { code: string } | { copy: string } | { dates: string };
  /** What the button says. */
  label: string;
}

/** The documents' links resolved (`from` by id, `written` the other way), and the next steps they leave. */
export function workflow(documents: KhaaniDocument[]): { documents: KhaaniDocument[]; steps: Step[] } {
  const byPath = new Map(documents.map((d) => [d.path, d]));
  for (const d of documents) d.written = [];
  for (const d of documents) for (const f of d.from) byPath.get(f)?.written.push(d.path);
  const steps: Step[] = [];
  const writtenOf = (d: KhaaniDocument, kind: Kind) => d.written.map((p) => byPath.get(p)!).filter((w) => w.kind === kind);
  const make = (d: KhaaniDocument, kind: Kind, label: string, text: string, argument?: string) =>
    steps.push({ id: `${kind}:${d.path}${argument ? `:${argument}` : ''}`, text, about: d.path, label, action: { make: kind, from: d.path, title: titleFrom(kind, d.title, argument), ...(argument ? { argument } : {}) } });
  const open = (d: KhaaniDocument, id: string, label: string, text: string) => steps.push({ id: `${id}:${d.path}`, text, about: d.path, label, action: { open: d.path } });
  // In the method's order: the field's steps, then reading's, then concepts'; by title within a kind.
  const ordered = [...documents].sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || a.title.localeCompare(b.title));
  for (const d of ordered) {
    if (d.kind === 'observation' &&!writtenOf(d, 'field-memo').length) make(d, 'field-memo', 'Write a field memo', `No field memo is written from ${d.title} yet`);
    if (d.kind === 'reading-response') {
      if (!d.source) open(d, 'source', 'Say what it reads', `${d.title} does not say what it reads (source)`);
      if (!writtenOf(d, 'literature-memo').length) make(d, 'literature-memo', 'Write a literature memo', `No literature memo discusses ${d.title} yet`);
    }
    if (d.kind === 'concept-map' && d.map) {
      const m = d.map;
      for (const s of m.asked ?? SECTIONS) {
        const empty = m.missing.includes(s) || (s === 'observations' ? !m.observations.some((o) => o.count) : s === 'arguments' ? !m.arguments.length : !m.nextSteps.length);
        if (empty) open(d, `section-${s}`, `Fill in ${SECTION_TITLE[s]}`, `${d.title}: ${SECTION_TITLE[s]} ${m.missing.includes(s) ? 'is missing' : 'is empty'}`);
      }
      const memos = writtenOf(d, 'theory-memo');
      for (const a of m.arguments) {
        if (!memos.some((t) => t.argument && sameClaim(t.argument, a))) make(d, 'theory-memo', 'Write a theory memo', `${d.title}: “${a}” is not taken up in a theory memo yet`, a);
      }
      for (const n of m.nextSteps) if (!n.done) open(d, `plan-${n.text}`, 'Open the map', `${d.title}: ${n.text}`);
    }
    // What does not fit its kind's shape (0586), but what the steps above already say: a section missing, a map's code
    // (the project's codes' steps), a reading response's source.
    for (const f of d.findings ?? []) {
      if (f.field === 'code' || f.field === 'source' || (f.code === 'part-missing' && (SECTIONS as readonly string[]).includes(f.part ?? ''))) continue;
      open(d, `shape-${f.says}`, 'Open it', `${d.title}: ${f.says}`);
    }
  }
  return { documents, steps };
}

// ── The project's codes (step 2) ────────────────────────────────────────────

/** A code, as the codebook service gives it (Coding's contract, `CodebookCode`). */
export interface ProjectCode {
  id: string;
  label: string;
  broader?: string;
}

/** The code a concept map explains, among the project's: by its id, else by its name (as step 1 wrote it); null for none of them. */
export function mapCode<C extends ProjectCode>(map: Pick<KhaaniDocument, 'code'>, codes: readonly C[]): C | null {
  if (!map.code) return null;
  const said = map.code.trim();
  return codes.find((c) => c.id === said) ?? codes.find((c) => c.label.toLowerCase() === said.toLowerCase()) ?? null;
}

/**
 * The next steps the project's codes leave (step 2): a code with passages coded and no concept map explaining it
 * (*Write a concept map*); a concept map that names none of the project's codes (*Say which code it explains*).
 */
export function codeSteps(documents: readonly KhaaniDocument[], codes: readonly ProjectCode[], counts: Readonly<Record<string, number>>): Step[] {
  const maps = documents.filter((d) => d.kind === 'concept-map');
  const steps: Step[] = [];
  for (const c of codes) {
    const n = counts[c.id] ?? 0;
    if (n && !maps.some((m) => mapCode(m, codes)?.id === c.id)) {
      steps.push({ id: `concept-map:${c.id}`, text: `“${c.label}” codes ${n} ${n === 1 ? 'passage' : 'passages'} and has no concept map yet`, about: c.id, label: 'Write a concept map', action: { make: 'concept-map', code: c.id, title: c.label } });
    }
  }
  for (const m of maps) {
    if (!mapCode(m, codes)) steps.push({ id: `map-code:${m.path}`, text: m.code ? `${m.title} explains “${m.code}”, which is not one of this project’s codes` : `${m.title} does not say which code it explains`, about: m.path, label: 'Choose its code', action: { code: m.path } });
  }
  return steps;
}

// ── A line's and a kind's own pages ─────────────────────────────────────────

/** The kind a next step is of: its document's, else the kind it makes, a code's a concept map's; null for one of the whole project (kinds copied or moved, dates taken). */
export function stepKind(step: Step, kindOf: (path: string) => Kind | undefined): Kind | null {
  const k = kindOf(step.about);
  if (k) return k;
  if ('make' in step.action) return step.action.make;
  return 'copy' in step.action || 'dates' in step.action ? null : 'concept-map';
}

/** The next steps that are some kinds' work: about a document of one of them, or making one. */
export function stepsOf(steps: readonly Step[], kindOf: (path: string) => Kind | undefined, kinds: readonly Kind[]): Step[] {
  return steps.filter((s) => {
    const k = stepKind(s, kindOf);
    return (k !== null && kinds.includes(k)) || ('make' in s.action && kinds.includes(s.action.make));
  });
}

/** How many next steps are shown: a nudge, not a list of all there is to do (the owner: "just show five things for now"). */
export const NUDGES = 5;

/**
 * A few next steps, taken in turn from each kind's (the method's order), so one kind's many (every observation with no
 * field memo yet: not all become one) do not hide the others'.
 */
export function nudges(steps: readonly Step[], kindOf: (path: string) => Kind | undefined, n = NUDGES): Step[] {
  const groups = new Map<string, Step[]>();
  for (const s of steps) {
    const k = stepKind(s, kindOf) ?? '';
    groups.set(k, [...(groups.get(k) ?? []), s]);
  }
  const order = [...groups.keys()].sort((a, b) => (a === '' ? -1 : b === '' ? 1 : KINDS.indexOf(a as Kind) - KINDS.indexOf(b as Kind)));
  const out: Step[] = [];
  for (let i = 0; out.length < n && order.some((k) => groups.get(k)!.length > i); i++) {
    for (const k of order) {
      const s = groups.get(k)![i];
      if (s && out.length < n) out.push(s);
    }
  }
  return out;
}

/** The step making a document of a kind from another (an argument of it taken up, where one is said), if one waits. */
export function makeStep(steps: readonly Step[], from: string, kind: Kind, argument?: string): Step | null {
  return steps.find((s) => 'make' in s.action && s.action.make === kind && s.action.from === from
    && (argument === undefined || (s.action.argument !== undefined && sameClaim(s.action.argument, argument)))) ?? null;
}

const byTitle = (a: KhaaniDocument, b: KhaaniDocument) => a.title.localeCompare(b.title);

/**
 * A line's documents paired: each of its first kind with those of its second written from it (an observation and its
 * field memos); those of its second written from none of its first, apart.
 */
export function pairsOf(documents: readonly KhaaniDocument[], line: Line): { pairs: { doc: KhaaniDocument; written: KhaaniDocument[] }[]; loose: KhaaniDocument[] } {
  const [first, second] = line.kinds;
  const byPath = new Map(documents.map((d) => [d.path, d]));
  const pairs = documents.filter((d) => d.kind === first).sort(byTitle).map((doc) => ({
    doc,
    written: doc.written.map((p) => byPath.get(p)).filter((w): w is KhaaniDocument => !!w && w.kind === second).sort(byTitle),
  }));
  const loose = documents.filter((d) => d.kind === second && !d.from.some((f) => byPath.get(f)?.kind === first)).sort(byTitle);
  return { pairs, loose };
}

/** A concept map's arguments, each with the theory memos taking it up; its theory memos taking up none of them, apart. */
export function argumentsOf(map: KhaaniDocument, documents: readonly KhaaniDocument[]): { claims: { claim: string; memos: KhaaniDocument[] }[]; other: KhaaniDocument[] } {
  const memos = documents.filter((d) => d.kind === 'theory-memo' && d.from.includes(map.path)).sort(byTitle);
  const claims = (map.map?.arguments ?? []).map((claim) => ({ claim, memos: memos.filter((m) => !!m.argument && sameClaim(m.argument, claim)) }));
  return { claims, other: memos.filter((m) => !claims.some((c) => c.memos.includes(m))) };
}

// ── Kinds copied from another field (an import's) ───────────────────────────

/** Where kinds are copied from: a header field, and the kind each of its values says (values not named say none). */
export interface KindsFrom {
  field: string;
  values: Record<string, Kind>;
}

/** Fields no kind is copied from: the document's own, and Kuraa's. */
const NOT_KINDS = new Set(['title', KIND_FIELD, DATE_FIELD, 'from', 'argument', 'source', 'code', 'synopsis', 'kuraa-document-id', 'document-id']);

/** A header field's values as text: one value, or a list's (an import's multi-select); none for anything else. */
export function fieldValues(v: unknown): string[] {
  const one = (x: unknown) => (typeof x === 'string' ? x.trim() : typeof x === 'number' || typeof x === 'boolean' ? String(x) : '');
  return (Array.isArray(v) ? v.map(one) : [one(v)]).filter((x) => x && x.length <= 80);
}

/** The fields documents could take their kind from: each with the values they have, and how many documents have each. */
export function kindFields(documents: readonly { fields: Record<string, string[]> }[]): { field: string; documents: number; values: { value: string; documents: number }[] }[] {
  const by = new Map<string, Map<string, number>>();
  const docs = new Map<string, number>();
  for (const d of documents) {
    for (const [field, values] of Object.entries(d.fields)) {
      if (NOT_KINDS.has(field) || field.startsWith('kuraa-') || !values.length) continue;
      docs.set(field, (docs.get(field) ?? 0) + 1);
      const m = by.get(field) ?? new Map<string, number>();
      for (const v of new Set(values)) m.set(v, (m.get(v) ?? 0) + 1);
      by.set(field, m);
    }
  }
  return [...by]
    // A field whose values are as many as its documents (a date, a name) says no kind: one with a few values may.
    .filter(([field, m]) => m.size <= Math.max(12, Math.ceil((docs.get(field) ?? 0) / 2)))
    .map(([field, m]) => ({ field, documents: docs.get(field) ?? 0, values: [...m].map(([value, documents]) => ({ value, documents })).sort((a, b) => b.documents - a.documents || a.value.localeCompare(b.value)) }))
    // Those whose values look most like kinds first.
    .sort((a, b) => b.values.filter((v) => guessKind(v.value)).length - a.values.filter((v) => guessKind(v.value)).length || b.documents - a.documents || a.field.localeCompare(b.field));
}

/** The kind a value names, as people write it ("Field memo", "Observation data", "Lit memo", "concept-map"); null for none. */
export function guessKind(value: string): Kind | null {
  const v = value.toLowerCase().replace(/[^a-z]+/g, ' ').trim();
  if (!v) return null;
  if (/\bfield\b.*\bmemo/.test(v)) return 'field-memo';
  if (/\b(lit|literature)\b.*\bmemo/.test(v)) return 'literature-memo';
  if (/\btheory\b.*\bmemo|\btheor/.test(v)) return 'theory-memo';
  if (/\bconcept/.test(v)) return 'concept-map';
  if (/\breading\b|\bresponse/.test(v)) return 'reading-response';
  if (/\bobserv|\bfield ?notes?\b|\bfieldnotes?\b/.test(v)) return 'observation';
  return null;
}

/** The kind a document's field says, by the values named: the first of its values that names one; null for none. */
export function kindFrom(fields: Record<string, string[]>, from: KindsFrom): Kind | null {
  for (const v of fields[from.field] ?? []) {
    const k = from.values[v];
    if (k) return k;
  }
  return null;
}
