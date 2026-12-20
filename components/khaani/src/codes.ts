// A project's codes managed (0609): what the codes' page shows of each (its uses, its own and with those under it; its
// concept map, or none, or several; its synonyms), and what it does to concept maps as their codes change: a map named
// as its code where the code is renamed (and the filename following, where it followed the title), one map folded into
// another where two codes are merged (each section's content added to the same section's), and links to a map folded
// away pointed at the one it went into. Pure: the routes (./index.ts) and the page (./CodesPage.vue) use them.
import { pathForTitle, slugify } from '@kuraa-writer/feature-kit/workspace';
import { mapCode, SECTION_TITLE, SECTIONS, type KhaaniDocument, type ProjectCode, type Section } from './method.js';

// ── The codes' rows ─────────────────────────────────────────────────────────

/** A code, as the codes' page has it: the project's (under its code, each with its depth), with its synonyms. */
export interface CodeInTree extends ProjectCode {
  depth: number;
  color?: string;
  synonyms?: string[];
  /** The codes merged into it, each of which may be separated again (0843). */
  merged?: { id: string; label: string }[];
}

/** A code's row on the codes' page. */
export interface CodeRow {
  code: CodeInTree;
  /** Its passages (and points, and documents), coded with it itself. */
  own: number;
  /** Those of it and of every code under it. */
  total: number;
  /** The codes directly under it. */
  children: number;
  /** The concept maps that say they explain it: one, as the method has it; none; or several, to be put right. */
  maps: Pick<KhaaniDocument, 'path' | 'title'>[];
}

/** The project's codes as rows, in the tree's order: each one's uses (its own, with those under it) and its concept maps. */
export function codeRows(codes: readonly CodeInTree[], counts: Readonly<Record<string, number>>, maps: readonly KhaaniDocument[]): CodeRow[] {
  const byParent = new Map<string, CodeInTree[]>();
  for (const c of codes) if (c.broader) byParent.set(c.broader, [...(byParent.get(c.broader) ?? []), c]);
  const totals = new Map<string, number>();
  const total = (c: CodeInTree, seen: Set<string>): number => {
    const known = totals.get(c.id);
    if (known !== undefined) return known;
    let n = counts[c.id] ?? 0;
    for (const k of byParent.get(c.id) ?? []) if (!seen.has(k.id)) n += total(k, new Set([...seen, k.id]));
    totals.set(c.id, n);
    return n;
  };
  const mapsOf = new Map<string, Pick<KhaaniDocument, 'path' | 'title'>[]>();
  for (const m of maps) {
    const c = mapCode(m, codes);
    if (c) mapsOf.set(c.id, [...(mapsOf.get(c.id) ?? []), { path: m.path, title: m.title }]);
  }
  return codes.map((c) => ({ code: c, own: counts[c.id] ?? 0, total: total(c, new Set([c.id])), children: byParent.get(c.id)?.length ?? 0, maps: mapsOf.get(c.id) ?? [] }));
}

/** What the codes' page shows of them. */
export type CodeFilter = 'all' | 'no-map' | 'once' | 'unused' | 'mismatched';
/** In what order: the codebook's tree, or by uses (most first; a code's own, with those under it where it is folded), or by name. */
export type CodeOrder = 'tree' | 'uses' | 'name';

/** Whether a code's concept map is named otherwise than it (the two go in tandem: 0609). */
export const mismatched = (r: CodeRow): boolean => r.maps.length === 1 && r.maps[0]!.title.trim() !== r.code.label.trim();

/** Whether a row is one the filter asks for. */
export function shownBy(r: CodeRow, f: CodeFilter): boolean {
  if (f === 'no-map') return !r.maps.length;
  if (f === 'once') return r.own === 1;
  if (f === 'unused') return r.total === 0;
  if (f === 'mismatched') return mismatched(r) || r.maps.length > 1;
  return true;
}

/**
 * The rows to show: in the tree's order, those under a folded code left out (with their uses in its total); or, by
 * uses or by name, every code the filter asks for, flat. A filter shows in the tree a code it asks for with the codes
 * above it, so it is seen where it is.
 */
export function rowsShown(rows: readonly CodeRow[], o: { filter: CodeFilter; order: CodeOrder; folded: ReadonlySet<string>; text?: string }): CodeRow[] {
  const words = o.text?.trim().toLowerCase() ?? '';
  const asked = (r: CodeRow) => shownBy(r, o.filter) && (!words || [r.code.label, ...(r.code.synonyms ?? []), ...r.maps.map((m) => m.title)].some((s) => s.toLowerCase().includes(words)));
  if (o.order !== 'tree') {
    const flat = rows.filter(asked);
    return o.order === 'uses' ? [...flat].sort((a, b) => b.own - a.own || b.total - a.total || a.code.label.localeCompare(b.code.label)) : [...flat].sort((a, b) => a.code.label.localeCompare(b.code.label));
  }
  const byId = new Map(rows.map((r) => [r.code.id, r]));
  const above = (r: CodeRow): CodeRow[] => {
    const out: CodeRow[] = [];
    const seen = new Set([r.code.id]);
    for (let up = r.code.broader ? byId.get(r.code.broader) : undefined; up && !seen.has(up.code.id); up = up.code.broader ? byId.get(up.code.broader) : undefined) {
      seen.add(up.code.id);
      out.push(up);
    }
    return out;
  };
  const filtering = o.filter !== 'all' || !!words;
  const keep = new Set<string>();
  if (filtering) for (const r of rows) if (asked(r)) for (const x of [r, ...above(r)]) keep.add(x.code.id);
  return rows.filter((r) => (!filtering || keep.has(r.code.id)) && (filtering || !above(r).some((up) => o.folded.has(up.code.id))));
}

// ── The codes arranged (0843) ───────────────────────────────────────────────

/** Where on a row a code dragged to it is dropped: onto it (under it), or at its top or foot edge (beside it). */
export type DropZone = 'into' | 'before' | 'after';

/** The zone a point `y` within a row of `top` and `height` is in: its quarter at each edge beside it, else onto it. */
export function zoneAt(y: number, top: number, height: number, beside: boolean): DropZone {
  if (!beside) return 'into';
  const at = (y - top) / Math.max(1, height);
  return at < 0.25 ? 'before' : at > 0.75 ? 'after' : 'into';
}

/** The code the codes dropped on a row go under: it, onto it; beside it, its parent (`root`, the project's, at its top). */
export const dropParent = (target: Pick<CodeInTree, 'id' | 'broader'>, zone: DropZone, root: string): string => (zone === 'into' ? target.id : (target.broader ?? root));

/** The codes under any of `ids`, all through (not they). */
function below(codes: readonly CodeInTree[], ids: readonly string[]): Set<string> {
  const out = new Set<string>();
  let grew = true;
  while (grew) {
    grew = false;
    for (const c of codes) if (!out.has(c.id) && c.broader && (ids.includes(c.broader) || out.has(c.broader))) {
      out.add(c.id);
      grew = true;
    }
  }
  return out;
}

/** Whether `ids` may all go under `parent`: none of them is it, nor is it under one of them; and one at least moves. */
export function mayGoUnder(codes: readonly CodeInTree[], ids: readonly string[], parent: string): boolean {
  if (!ids.length || ids.includes(parent) || below(codes, ids).has(parent)) return false;
  return ids.some((id) => codes.find((c) => c.id === id)?.broader !== parent);
}

/** The codes `ids` taken as they are moved: those under another of them go with it, so only the highest are moved. */
export function highest(codes: readonly CodeInTree[], ids: readonly string[]): string[] {
  const under = below(codes, ids);
  return codes.filter((c) => ids.includes(c.id) && !under.has(c.id)).map((c) => c.id);
}

/** The code a code goes under when moved in a level (⌘]): the one before it with the same parent, in the tree's order; null for none. */
export function codeBefore(codes: readonly CodeInTree[], id: string): string | null {
  const at = codes.findIndex((c) => c.id === id);
  const me = codes[at];
  if (!me) return null;
  for (let k = at - 1; k >= 0; k--) if (codes[k]!.broader === me.broader) return codes[k]!.id;
  return null;
}

/** Where a code goes when moved out a level (⌘[): beside its parent, under that one's parent; null at the project's top. */
export function codeOut(codes: readonly CodeInTree[], id: string, root: string): string | null {
  const me = codes.find((c) => c.id === id);
  if (!me || !me.broader || me.broader === root) return null;
  return codes.find((c) => c.id === me.broader)?.broader ?? root;
}

/** Where codes grouped under a new one put it (0843): under the parent they all share, else at the project's top. */
export function sharedParent(codes: readonly CodeInTree[], ids: readonly string[], root: string): string {
  const parents = new Set(ids.map((id) => codes.find((c) => c.id === id)?.broader ?? root));
  return parents.size === 1 ? [...parents][0]! : root;
}

/** The codes from one to another in the order shown, both with them (a range chosen by ⇧). */
export function rangeOf(order: readonly string[], from: string, to: string): string[] {
  const a = order.indexOf(from);
  const b = order.indexOf(to);
  if (a < 0 || b < 0) return [to];
  return order.slice(Math.min(a, b), Math.max(a, b) + 1);
}

/**
 * The codes of `ids` that may be merged into `into` (0843): all but it, and none it is under (a code is never merged
 * into one under it). Null where one of them it is under, so the merge is refused as a whole.
 */
export function mergeable(codes: readonly CodeInTree[], ids: readonly string[], into: string): string[] | null {
  const from = ids.filter((id) => id !== into);
  if (!from.length || below(codes, from).has(into)) return null;
  return from;
}

// ── A concept map named as its code ─────────────────────────────────────────

const nameOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);
const folderOf = (p: string) => p.slice(0, p.lastIndexOf('/') + 1);
const stemOf = (p: string) => nameOf(p).replace(/\.[^.]+$/, '');
const extensionOf = (p: string) => (/\.[^./]+$/.exec(nameOf(p))?.[0] ?? '');

/**
 * Where a document is once its title is another (0609: a concept map renamed with its code): its filename follows the
 * title where it followed the old one (the title's slug, perhaps with a number: as New file names one, 0270; or the
 * title itself, as imports from Notion name them), else it stays. Unique among `taken` in its folder.
 */
export function pathRetitled(path: string, was: string, title: string, taken: readonly string[]): string {
  const stem = stemOf(path);
  const ext = extensionOf(path);
  const folder = folderOf(path);
  const slug = slugify(was);
  const named =
    stem === slug ||
    new RegExp(`^${slug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-\\d+$`).test(stem) ||
    // TRANSITION(0946, until 0.38): named for its title before 0946, which pathForTitle given its path knows.
    pathForTitle(was, ext, folder, [], path) === path;
  if (named) return pathForTitle(title, ext, folder, [...taken], path);
  if (stem.toLowerCase() === was.trim().toLowerCase()) {
    // Named as its title: named as the new one, as safely as a filename may be.
    const safe = title.normalize('NFC').replace(/[<>:"\\|?*/\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^[.\s]+|[.\s]+$/g, '');
    if (!safe) return path;
    const used = new Set(taken.filter((p) => p !== path && folderOf(p).toLowerCase() === folder.toLowerCase()).map((p) => stemOf(p).toLowerCase()));
    let s = safe;
    for (let n = 2; used.has(s.toLowerCase()); n++) s = `${safe} ${n}`;
    return `${folder}${s}${ext}`;
  }
  return path;
}

// ── One concept map folded into another ─────────────────────────────────────

/** A Markdown document's header (front matter, with its fences and the line after) and its body. */
export function splitHeader(text: string): { header: string; body: string } {
  const m = /^---\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/.exec(text);
  return m ? { header: m[0], body: text.slice(m[0].length) } : { header: '', body: text };
}

const HEADING = /^(#{1,6})[ \t]+(.*?)[ \t]*#*[ \t]*$/;
const sectionOf = (words: string): Section | null => SECTIONS.find((s) => SECTION_TITLE[s].toLowerCase() === words.replace(/[*_`]+/g, '').trim().toLowerCase()) ?? null;

interface Part {
  /** Its heading's line, and its level. */
  at: number;
  level: number;
  /** Where it ends: the next heading as large or larger, or the end. */
  end: number;
}

/** A body's lines (fenced code passed over), and where each of the three sections is. */
function sectionsOf(lines: readonly string[]): Map<Section, Part> {
  const out = new Map<Section, Part>();
  const heads: { at: number; level: number; section: Section | null }[] = [];
  let fence: string | null = null;
  lines.forEach((l, i) => {
    const f = /^\s{0,3}(`{3,}|~{3,})/.exec(l);
    if (f) {
      if (!fence) fence = f[1]![0]!;
      else if (f[1]![0] === fence) fence = null;
      return;
    }
    if (fence) return;
    const h = HEADING.exec(l);
    if (h) heads.push({ at: i, level: h[1]!.length, section: sectionOf(h[2]!) });
  });
  heads.forEach((h, k) => {
    if (!h.section || out.has(h.section)) return;
    const next = heads.slice(k + 1).find((x) => x.level <= h.level);
    out.set(h.section, { at: h.at, level: h.level, end: next ? next.at : lines.length });
  });
  return out;
}

const trimBlank = (lines: string[]): string[] => {
  let a = 0;
  let b = lines.length;
  while (a < b && !lines[a]!.trim()) a++;
  while (b > a && !lines[b - 1]!.trim()) b--;
  return lines.slice(a, b);
};
const isItem = (l: string | undefined) => !!l && /^\s*(?:[-*+]|\d+[.)])\s/.test(l);

/**
 * A concept map with another folded into it (0609: their codes merged as synonyms): each of the other's three sections'
 * content added at the end of the same section here (made, where this has none), its Observations' locations outside
 * any category put under one named as the other map; whatever else it says, under a heading of its own at the end. Its
 * header is left (this one's kept). The same text where the other says nothing.
 */
export function foldMap(into: string, from: string, fromTitle: string): string {
  const { header, body } = splitHeader(into);
  const lines = body.replace(/\r\n/g, '\n').split('\n');
  const theirs = splitHeader(from).body.replace(/\r\n/g, '\n').split('\n');
  const ours = sectionsOf(lines);
  const theirSections = sectionsOf(theirs);
  // Their content of each section, and what lies outside the three (a leading title, other headings), apart.
  const taken = new Set<number>();
  const content = new Map<Section, string[]>();
  for (const [s, p] of theirSections) {
    for (let i = p.at; i < p.end; i++) taken.add(i);
    let c = trimBlank(theirs.slice(p.at + 1, p.end));
    // Items before any category of theirs (locations, claims, plans): under a category named as their map, so they are
    // not taken for our last category's. Always for Observations (where each location says where it was found); for
    // Arguments and Next steps where ours has categories (0607), their items else joining ours.
    const mine = ours.get(s);
    const oursHasCategories = !!mine && lines.slice(mine.at + 1, mine.end).some((l) => HEADING.test(l));
    if (c.length && (s === 'observations' || oursHasCategories)) {
      const firstHead = c.findIndex((l) => HEADING.test(l));
      if (firstHead !== 0 && trimBlank(firstHead < 0 ? c : c.slice(0, firstHead)).length) c = [`${'#'.repeat(Math.min(6, (mine?.level ?? p.level) + 1))} ${fromTitle}`, '', ...c];
    }
    if (c.length) content.set(s, c);
  }
  const rest = trimBlank(theirs.filter((l, i) => !taken.has(i) && !(HEADING.exec(l)?.[2]?.trim() === fromTitle.trim() && HEADING.exec(l)?.[1] === '#')));

  // Added from the last section back, so the places of those before stay as they are.
  const order = [...SECTIONS].filter((s) => content.has(s) && ours.has(s)).sort((a, b) => ours.get(b)!.end - ours.get(a)!.end);
  for (const s of order) {
    const p = ours.get(s)!;
    let end = p.end;
    while (end > p.at + 1 && !lines[end - 1]!.trim()) end--;
    const add = content.get(s)!;
    const joined = isItem(lines[end - 1]) && isItem(add[0]) ? add : ['', ...add];
    lines.splice(end, 0, ...joined, ...(end < lines.length && lines[end]?.trim() ? [''] : []));
  }
  const tail = trimBlank(lines);
  const missing = [...SECTIONS].filter((s) => content.has(s) && !ours.has(s));
  const level = Math.max(1, Math.min(...[...ours.values(), ...theirSections.values()].map((p) => p.level), 2));
  for (const s of missing) tail.push('', `${'#'.repeat(level)} ${SECTION_TITLE[s]}`, '', ...content.get(s)!);
  if (rest.length) tail.push('', `${'#'.repeat(level)} From “${fromTitle}”`, '', ...rest);
  if (!content.size && !rest.length) return into;
  return `${header}${tail.join('\n')}\n`;
}

/**
 * A document's links to one document, by its id (`doc:id`, `<doc:id>`, with a heading after `#` or not), pointed at
 * another's; the same text where it has none.
 */
export function linksPointed(text: string, from: string, to: string): string {
  const id = from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text.replace(new RegExp(`(\\]\\(|<)doc:${id}(?=[)#>\\s])`, 'g'), `$1doc:${to}`);
}
