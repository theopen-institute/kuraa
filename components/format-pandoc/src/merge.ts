// Merging two versions of a document, as a document: by blocks, then by words.
//
// The three versions are read as blocks (paragraphs, headings, lists, chunks).
// A block only one side changed takes that change; blocks changed on both sides
// are merged word by word. Where both sides changed the same words differently,
// both versions stay in the document, in a conflict block: a fenced div that
// Pandoc reads like any other, and that the editor shows with a way to choose.
//
//   :::: {.conflict}
//   ::: {.version by="Ada" commit="3f2c1e0"}
//   The samples were collected in early spring.
//   :::
//
//   ::: {.version by="Bo" commit="9a41d7b"}
//   The samples were collected over two weeks in March.
//   :::
//
//   ::: {.original}
//   The samples were collected.
//   :::
//   ::::
//
// The last, where there was one, is what both started from (0247): it is not
// kept with "keep both", but can be chosen like either version.
//
// A block one side deleted and the other changed is kept, changed. A block one
// side moved (the same text gone from one place and come at one other) and the
// other changed is changed where it was moved to (0247). Prose (paragraphs,
// headings, quotes, lists) rewrapped on one side merges word by word with words
// changed on the other: its line breaks count as spaces. The header (YAML) is
// merged by its fields, and cannot hold a div: there, the second version of a
// field both changed is kept before the first as a comment, and what both
// started from as another.
import { isMap, isScalar, parseDocument } from 'yaml';
import { diff3, hunksBy, matchesBy, mergeWords, ORIGINAL, type MergeResult, type MergeSide, type ParsedDocument } from '@kuraa-writer/format-kit';

interface Block {
  /** Its source, with the blank lines after it. */
  text: string;
  /** Its source, without them: what is compared. */
  key: string;
  kind: string;
}

const attr = (v: string) => v.replace(/["\\\n]/g, '');

/** A conflict block holding both versions, and what both started from where there was something. */
export function conflictBlock(a: string, b: string, sides: [MergeSide, MergeSide], original = ''): string {
  const version = (text: string, s: MergeSide) =>
    `::: {.version by="${attr(s.by)}"${s.commit ? ` commit="${attr(s.commit.slice(0, 7))}"` : ''}}\n${text.trimEnd()}\n:::`;
  const before = original.trim() ? `\n\n::: {.${ORIGINAL}}\n${original.trimEnd()}\n:::` : '';
  return `:::: {.conflict}\n${version(a, sides[0])}\n\n${version(b, sides[1])}${before}\n::::`;
}

/** Whether a fenced div's attributes (`{.conflict}`) mark a conflict block, one of its versions, or what they started from. */
export const isConflictAttrs = (attrs: string) => /(^|[\s{])\.conflict(?=[\s}]|$)/.test(attrs);
export const isVersionAttrs = (attrs: string) => /(^|[\s{])\.version(?=[\s}]|$)/.test(attrs);
export const isOriginalAttrs = (attrs: string) => /(^|[\s{])\.original(?=[\s}]|$)/.test(attrs);

/** Count the conflict blocks in a document's text. */
export function countConflicts(text: string): number {
  return (text.match(/^:{3,}\s*\{[^}\n]*\.conflict(?=[\s}])[^}\n]*\}\s*$/gm) ?? []).length;
}

/** A field of a header: the comments and blank lines just above its key, then its key and value, to the next field. */
interface Field {
  key: string;
  above: string;
  own: string;
  /** Its value, as data: two fields alike in it mean the same, however written. */
  value: string;
}
interface Fields { head: string; fields: Field[]; byKey: Map<string, Field> }

const textOf = (f: Field) => f.above + f.own;
const sameField = (x: Field | undefined, y: Field | undefined) => (x ? textOf(x).trim() : null) === (y ? textOf(y).trim() : null);

/**
 * A header's YAML (between its fences, each line ending in a newline) as its top-level fields, each as written, in
 * order; null where it is not a block map of plain keys each at a line's start (or does not parse), to be merged by its
 * lines. A line at the start of one in such a map is a key, a comment or blank: what is in a field's value is indented.
 */
function fieldsOf(inner: string): Fields | null {
  let doc;
  let data: unknown;
  try {
    doc = parseDocument(inner);
    if (doc.errors.length) return null;
    data = doc.toJS();
  } catch {
    return null;
  }
  if (doc.contents === null) return { head: inner, fields: [], byKey: new Map() };
  if (!isMap(doc.contents) || doc.contents.flow) return null;
  const keys: { key: string; at: number }[] = [];
  for (const item of doc.contents.items) {
    if (!isScalar(item.key) || !item.key.range) return null;
    const at = item.key.range[0];
    if (at > 0 && inner[at - 1] !== '\n') return null;
    keys.push({ key: String(item.key.value), at });
  }
  // Each field from the comments and blank lines just above its key.
  const starts = keys.map(({ at }) => {
    let start = at;
    while (start > 0) {
      const lineStart = inner.lastIndexOf('\n', start - 2) + 1;
      const line = inner.slice(lineStart, start - 1);
      if (line.trim() && !line.startsWith('#')) break;
      start = lineStart;
    }
    return start;
  });
  const values = data as Record<string, unknown>;
  const fields = keys.map(({ key, at }, i) => ({
    key,
    above: inner.slice(starts[i]!, at),
    own: inner.slice(at, i + 1 < keys.length ? starts[i + 1]! : inner.length),
    value: JSON.stringify(values[key]) ?? '',
  }));
  return { head: inner.slice(0, starts[0] ?? inner.length), fields, byKey: new Map(fields.map((f) => [f.key, f])) };
}

/** Lines merged where both changed one field: settled only where it is that one field still. */
function mergeFieldLines(o: Field | undefined, a: Field, b: Field): string | null {
  const lines = (t: string) => t.split('\n');
  const out: string[] = [];
  for (const chunk of diff3(lines(o ? textOf(o) : ''), lines(textOf(a)), lines(textOf(b)))) {
    if (!('ok' in chunk)) return null;
    out.push(...chunk.ok);
  }
  const text = out.join('\n');
  const merged = fieldsOf(text.endsWith('\n') ? text : `${text}\n`);
  return merged?.fields.length === 1 && merged.fields[0]!.key === a.key ? text : null;
}

const HEADER_FENCES = /^(---[ \t]*\n)((?:[\s\S]*?\n)?)((?:---|\.\.\.)[ \t]*)$/;

/**
 * Merge the header's YAML by its top-level fields (0247, as amended): a field one side changed, added or deleted takes
 * that change; fields both sides added stay, the second's after the first's; a field both changed differently (and
 * not by different lines of it) keeps the first version, with the second version (`# Bo wrote: …`) and what both
 * started from (`# original: …`) as comments before it. What neither changed is kept as written, comments and all.
 * Null where a side's header cannot be read so, or the result would not parse.
 */
function mergeYamlFields(base: string, a: string, b: string, sides: [MergeSide, MergeSide]): { text: string; conflicts: number } | null {
  const ma = HEADER_FENCES.exec(a);
  const mb = HEADER_FENCES.exec(b);
  const mo = base ? HEADER_FENCES.exec(base) : null;
  if (!ma || !mb || (base && !mo)) return null;
  const fa = fieldsOf(ma[2]!);
  const fb = fieldsOf(mb[2]!);
  const fo = mo ? fieldsOf(mo[2]!) : { head: '', fields: [], byKey: new Map<string, Field>() };
  if (!fa || !fb || !fo) return null;
  let conflicts = 0;
  const out: { key: string; text: string }[] = [];
  for (const x of fa.fields) {
    const o = fo.byKey.get(x.key);
    const y = fb.byKey.get(x.key);
    if (sameField(y, o)) out.push({ key: x.key, text: textOf(x) });
    else if (sameField(x, o)) {
      if (y) out.push({ key: x.key, text: textOf(y) });
    } else if (!y || sameField(x, y) || x.value === y.value) out.push({ key: x.key, text: textOf(x) });
    else {
      const lines = mergeFieldLines(o, x, y);
      if (lines !== null) out.push({ key: x.key, text: lines });
      else {
        conflicts++;
        const said = (prefix: string, f: Field | undefined) => (f ? f.own.trimEnd().split('\n').map((l) => `# ${prefix}: ${l}`.trimEnd()) : []);
        const comment = [...said(`${attr(sides[1].by)} wrote`, y), ...said(ORIGINAL, o)].join('\n');
        out.push({ key: x.key, text: `${x.above}${comment}\n${x.own}` });
      }
    }
  }
  // The second side's fields the first lacks: added there, or changed there and deleted on the first (kept, changed).
  fb.fields.forEach((y, i) => {
    if (fa.byKey.has(y.key)) return;
    const o = fo.byKey.get(y.key);
    if (o && sameField(y, o)) return;
    // After the field before it there, and after the first side's fields added there; else first.
    let at = 0;
    for (let j = i - 1; j >= 0; j--) {
      const k = out.findIndex((f) => f.key === fb.fields[j]!.key);
      if (k >= 0) {
        at = k + 1;
        break;
      }
    }
    while (at < out.length && !fo.byKey.has(out[at]!.key) && !fb.byKey.has(out[at]!.key)) at++;
    out.splice(at, 0, { key: y.key, text: textOf(y) });
  });
  const head = fb.head === fo.head ? fa.head : fa.head === fo.head ? fb.head : fa.head;
  const inner = head + out.map((f) => (f.text.endsWith('\n') ? f.text : `${f.text}\n`)).join('');
  if (inner && !fieldsOf(inner)) return null;
  return { text: `${ma[1]}${inner}${ma[3]}`, conflicts };
}

/**
 * Merge the header's YAML: by its fields where each side's can be read so (mergeYamlFields), else line by line, a line
 * both changed keeping the second version as a comment, and the original as another.
 */
function mergeYaml(base: string, a: string, b: string, sides: [MergeSide, MergeSide]): { text: string; conflicts: number } {
  const byFields = mergeYamlFields(base, a, b, sides);
  if (byFields) return byFields;
  const lines = (t: string) => t.split('\n');
  let conflicts = 0;
  const out: string[] = [];
  for (const chunk of diff3(lines(base), lines(a), lines(b))) {
    if ('ok' in chunk) out.push(...chunk.ok);
    else {
      conflicts++;
      out.push(
        ...chunk.conflict.a,
        ...chunk.conflict.b.map((l) => `# ${attr(sides[1].by)} wrote: ${l}`),
        ...chunk.conflict.base.map((l) => `# ${ORIGINAL}: ${l}`),
      );
    }
  }
  return { text: out.join('\n'), conflicts };
}

/** Blocks whose words are prose: a line break in them is a space (merged with looseSpaces). Not code, tables, math, YAML. */
const PROSE = new Set(['paragraph', 'heading', 'blockquote', 'bullet_list', 'ordered_list', 'footnote_def', 'definition_list']);

const byKey = (x: Block) => x.key;

/**
 * Where side `x` moved a block and side `y` kept, changed or moved it too: the
 * base and `y` with that block put where `x` put it, so that the merge carries
 * `y`'s change there and leaves nothing behind. A move is a block's text gone
 * from one place and come at one other, the text once in the base and once in
 * `x` (as files, 0222: the same content, never a guess by likeness). Where `y`
 * deleted the block, or changed it with others around it, nothing is moved: the
 * merge then keeps it where `x` put it, as before.
 */
function followMoves(o: Block[], x: Block[], y: Block[]): { o: Block[]; y: Block[] } {
  const counts = (bs: Block[]) => {
    const m = new Map<string, number>();
    for (const b of bs) m.set(b.key, (m.get(b.key) ?? 0) + 1);
    return m;
  };
  const co = counts(o);
  const cx = counts(x);
  const cy = counts(y);
  const mx = matchesBy(o, x, byKey);
  const my = matchesBy(o, y, byKey);
  const oOfX = new Int32Array(x.length).fill(-1);
  mx.forEach((j, i) => {
    if (j >= 0) oOfX[j] = i;
  });
  const yMatched = new Set(my);
  // Blocks `y` changed in place, one for one: a stretch of the base it replaced by as many blocks.
  const yChanged = new Int32Array(o.length).fill(-1);
  for (const h of hunksBy(o, y, byKey)) {
    if (h.base[1] === h.other[1]) for (let k = 0; k < h.base[1]; k++) yChanged[h.base[0] + k] = h.other[0] + k;
  }
  const moves: { i: number; j: number; yv: number }[] = [];
  o.forEach((b, i) => {
    if (mx[i]! >= 0 || b.kind === 'front_matter' || !b.key.trim() || co.get(b.key) !== 1 || cx.get(b.key) !== 1) return;
    const j = x.findIndex((z) => z.key === b.key);
    if (oOfX[j]! >= 0) return;
    let yv = my[i]!;
    if (yv < 0 && cy.get(b.key) === 1) {
      const t = y.findIndex((z) => z.key === b.key);
      if (!yMatched.has(t)) yv = t;
    }
    if (yv < 0) yv = yChanged[i]!;
    if (yv >= 0) moves.push({ i, j, yv });
  });
  if (!moves.length) return { o, y };
  moves.sort((p, q) => p.j - q.j);
  const movedTo = new Map(moves.map((m) => [m.j, m]));
  const gone = new Set(moves.flatMap((m) => [o[m.i]!, y[m.yv]!]));
  const o2 = o.filter((b) => !gone.has(b));
  const y2 = y.filter((b) => !gone.has(b));
  const movedFrom = new Set(moves.map((m) => m.i));
  for (const m of moves) {
    // After the nearest block before it in `x` that is in the base and in `y` (kept there, or changed in place), or
    // that was moved there already; else first. A block `y` changed counts: a move reads either way (B put before A
    // is A put after B), and the block beside it may be the one `y` changed.
    let after: [Block, Block] | null = null;
    for (let j = m.j - 1; j >= 0 && !after; j--) {
      const earlier = movedTo.get(j);
      const p = oOfX[j]!;
      const inY = p >= 0 ? (my[p]! >= 0 ? my[p]! : yChanged[p]!) : -1;
      if (earlier) after = [o[earlier.i]!, y[earlier.yv]!];
      else if (p >= 0 && !movedFrom.has(p) && inY >= 0 && !gone.has(y[inY]!)) after = [o[p]!, y[inY]!];
    }
    o2.splice(after ? o2.indexOf(after[0]) + 1 : 0, 0, o[m.i]!);
    y2.splice(after ? y2.indexOf(after[1]) + 1 : 0, 0, y[m.yv]!);
  }
  return { o: o2, y: y2 };
}

/** Whether a text ends with a newline, then perhaps spaces and tabs, then a newline. */
function endsWithBlankLine(text: string): boolean {
  let i = text.length - 1;
  if (text[i] !== '\n') return false;
  while (--i >= 0 && (text[i] === ' ' || text[i] === '\t'));
  return i >= 0 && text[i] === '\n';
}

export function createMerge(parse: (text: string) => ParsedDocument) {
  const read = (text: string): { leading: string; blocks: Block[] } => {
    const p = parse(text);
    const blocks = p.blocks.map((r, i) => {
      const t = text.slice(r.from, r.to);
      return { text: t, key: t.trimEnd(), kind: i < p.doc.childCount ? p.doc.child(i).type.name : '' };
    });
    return { leading: p.blocks.length ? text.slice(0, p.blocks[0]!.from) : text, blocks };
  };

  return function merge(baseText: string, aText: string, bText: string, sides: [MergeSide, MergeSide]): MergeResult {
    if (aText === bText) return { text: aText, conflicts: countConflicts(aText) };
    if (aText === baseText) return { text: bText, conflicts: countConflicts(bText) };
    if (bText === baseText) return { text: aText, conflicts: countConflicts(aText) };
    const base = read(baseText);
    const a = read(aText);
    const b = read(bText);
    // Blocks each side moved, followed: the first side's moves, then the second's.
    const first = followMoves(base.blocks, a.blocks, b.blocks);
    const second = followMoves(first.o, first.y, a.blocks);
    const pieces: string[] = [];
    let yamlConflicts = 0;
    const joined = (blocks: readonly Block[]) => blocks.map((x) => x.key).join('\n\n');
    for (const chunk of diff3(second.o, second.y, first.y, byKey)) {
      if ('ok' in chunk) {
        for (const x of chunk.ok) pieces.push(x.text);
        continue;
      }
      const { base: o, a: x, b: y } = chunk.conflict;
      // Deleted on one side, changed on the other: keep it, changed.
      if (!x.length || !y.length) {
        pieces.push(...(x.length ? x : y).map((z) => z.text));
        continue;
      }
      if (x.length === 1 && y.length === 1 && x[0]!.kind === 'front_matter' && y[0]!.kind === 'front_matter') {
        const yaml = mergeYaml(o.length === 1 ? o[0]!.key : '', x[0]!.key, y[0]!.key, sides);
        yamlConflicts += yaml.conflicts;
        pieces.push(yaml.text);
        continue;
      }
      // Changed in place on both sides (no block added or removed): merge block by block,
      // so a conflict holds only the blocks that clash.
      const groups = o.length === x.length && x.length === y.length ? o.map((_, i) => [[o[i]!], [x[i]!], [y[i]!]] as const) : [[o, x, y] as const];
      for (const [go, gx, gy] of groups) {
        if (joined(gx) === joined(gy) || joined(gy) === joined(go)) {
          pieces.push(...gx.map((z) => z.text));
          continue;
        }
        if (joined(gx) === joined(go)) {
          pieces.push(...gy.map((z) => z.text));
          continue;
        }
        const looseSpaces = [...go, ...gx, ...gy].every((z) => PROSE.has(z.kind));
        const words = mergeWords(joined(go), joined(gx), joined(gy), { looseSpaces });
        pieces.push(words ?? conflictBlock(joined(gx), joined(gy), sides, joined(go)));
      }
    }
    let out = a.leading;
    for (const p of pieces) {
      // Looking only at the end: a pattern anchored there would rescan the whole text for each piece.
      if (out && !endsWithBlankLine(out)) out = `${out.trimEnd()}\n\n`;
      out += p;
    }
    if (aText.endsWith('\n') || bText.endsWith('\n')) out = `${out.trimEnd()}\n`;
    return { text: out, conflicts: countConflicts(out) + yamlConflicts };
  };
}
