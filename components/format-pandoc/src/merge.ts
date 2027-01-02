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

const versionAttrs = (s: MergeSide) => `{.version by="${attr(s.by)}"${s.commit ? ` commit="${attr(s.commit.slice(0, 7))}"` : ''}}`;

/** One version in a conflict: its text, and its div's attributes (who wrote it, in which commit). */
interface Version {
  attrs: string;
  text: string;
}

/** A conflict block of these versions, and what they started from where there was something. */
function blockOf(versions: readonly Version[], original: string): string {
  const divs = versions.map((v) => `::: ${v.attrs}\n${v.text.trimEnd()}\n:::`);
  if (original.trim()) divs.push(`::: {.${ORIGINAL}}\n${original.trimEnd()}\n:::`);
  return `:::: {.conflict}\n${divs.join('\n\n')}\n::::`;
}

/** A conflict block holding both versions, and what both started from where there was something. */
export function conflictBlock(a: string, b: string, sides: [MergeSide, MergeSide], original = ''): string {
  return blockOf([{ attrs: versionAttrs(sides[0]), text: a }, { attrs: versionAttrs(sides[1]), text: b }], original);
}

/** Whether a fenced div's attributes (`{.conflict}`) mark a conflict block, one of its versions, or what they started from. */
export const isConflictAttrs = (attrs: string) => /(^|[\s{])\.conflict(?=[\s}]|$)/.test(attrs);
export const isVersionAttrs = (attrs: string) => /(^|[\s{])\.version(?=[\s}]|$)/.test(attrs);
export const isOriginalAttrs = (attrs: string) => /(^|[\s{])\.original(?=[\s}]|$)/.test(attrs);

/** A div's opening fence, with its attributes; one that closes; a code block's fence. */
const OPENS = /^:{3,}[ \t]*(\{[^}\n]*\}|[^\s{:]+)[ \t]*:*[ \t]*$/;
const CLOSES = /^:{3,}[ \t]*$/;
const CODE = /^ {0,3}(`{3,}|~{3,})/;

/** The divs a text is made of, one after another with nothing but blank lines between; null where it is not so made. */
function divsOf(text: string): { attrs: string; inner: string }[] | null {
  const out: { attrs: string; inner: string }[] = [];
  let depth = 0;
  let from = 0;
  let attrs = '';
  let code: string | null = null;
  const lines = text.split('\n');
  for (const [i, line] of lines.entries()) {
    if (code) {
      if (line.trim().startsWith(code) && !line.trim().slice(code.length).replaceAll(code[0]!, '').trim()) code = null;
      continue;
    }
    const fence = depth ? CODE.exec(line) : null;
    const opens = OPENS.exec(line);
    if (fence) code = fence[1]!;
    else if (opens) {
      if (!depth++) [attrs, from] = [opens[1]!, i + 1];
    } else if (CLOSES.test(line)) {
      if (!depth) return null;
      if (!--depth) out.push({ attrs, inner: lines.slice(from, i).join('\n') });
    } else if (!depth && line.trim()) return null;
  }
  return depth || !out.length ? null : out;
}

/** The versions a conflict block holds, and what they started from; null for any other block. */
function conflictIn(block: string): { versions: Version[]; original: string } | null {
  const [div, ...more] = divsOf(block) ?? [];
  if (!div || more.length || !isConflictAttrs(div.attrs)) return null;
  const parts = divsOf(div.inner);
  if (!parts?.every((p) => isVersionAttrs(p.attrs) || isOriginalAttrs(p.attrs))) return null;
  const versions = parts.filter((p) => isVersionAttrs(p.attrs)).map((p) => ({ attrs: p.attrs, text: p.inner.trimEnd() }));
  return versions.length ? { versions, original: parts.find((p) => isOriginalAttrs(p.attrs))?.inner.trimEnd() ?? '' } : null;
}

/** Where the one conflict among some blocks is; -1 where there is none, or more than one. */
function onlyConflict(blocks: readonly Block[]): number {
  const at = blocks.flatMap((b, i) => (conflictIn(b.key) ? [i] : []));
  return at.length === 1 ? at[0]! : -1;
}

const byOf = (v: Version) => /\bby="([^"]*)"/.exec(v.attrs)?.[1] ?? '';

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

/** A piece of a merge as a block on its own: ending in a blank line. */
const separated = (text: string) => `${text.trimEnd()}\n\n`;

/** Of two blocks of prose, the one that begins with all of the other, of three words or more, and goes on; null where neither does. */
function typedOn(x: Block, y: Block): Block | null {
  const [short, long] = x.key.length < y.key.length ? [x, y] : [y, x];
  return x.kind === y.kind && PROSE.has(x.kind) && long.key.startsWith(short.key) && short.key.split(/\s+/).length >= 3 ? long : null;
}

/**
 * What two sides put in at one place, as one run of blocks: blocks both put in alike once, in their order (0851, as
 * blocks); one both put in that one of them typed on in, once, the longer (1142: a passage two devices each commit from
 * one session, and one goes on with, or has caught half typed); and between them what each alone put in, the two sides' own in the order of their text (byCodeUnit), so
 * that it is the same whichever side is first.
 */
function bothPut(x: readonly Block[], y: readonly Block[]): string[] {
  const m = matchesBy(x, y, byKey);
  const out: string[] = [];
  let ix = 0;
  let iy = 0;
  const own = (xs: readonly Block[], ys: readonly Block[]) => {
    const said = (bs: readonly Block[]) => bs.map((z) => z.text).join('');
    const [first, second] = [xs, ys].sort((p, q) => byCodeUnit(said(p), said(q))) as [readonly Block[], readonly Block[]];
    let [at, bt] = [0, 0];
    for (let i = 0; i < first.length; i++) {
      const j = second.findIndex((z, k) => k >= bt && typedOn(first[i]!, z) !== null);
      if (j < 0) continue;
      out.push(...first.slice(at, i).map((z) => z.text), ...second.slice(bt, j).map((z) => z.text), typedOn(first[i]!, second[j]!)!.text);
      [at, bt] = [i + 1, j + 1];
    }
    out.push(...first.slice(at).map((z) => z.text), ...second.slice(bt).map((z) => z.text));
  };
  for (let i = 0; i <= x.length; i++) {
    if (i < x.length && m[i]! < 0) continue;
    const j = i < x.length ? m[i]! : y.length;
    own(x.slice(ix, i), y.slice(iy, j));
    if (i < x.length) out.push(x[i]!.text);
    ix = i + 1;
    iy = j + 1;
  }
  return out;
}

const byCodeUnit = (p: string, q: string) => (p < q ? -1 : p > q ? 1 : 0);

/**
 * A passage as one side has it, as versions (1127): what it says, or, where a conflict is kept in it, each version of
 * that, with what is beside it; one a conflict within a version holds is a version like the others. And what they started
 * from: with what is beside it (null where there is no conflict), and as the conflict alone has it (`within`).
 */
function versionsOf(blocks: readonly Block[], attrs: string): { versions: Version[]; original: string | null; within: string } {
  const inside = blocks.map((b) => conflictIn(b.key));
  const at = inside.findIndex((c) => c !== null);
  if (at < 0) return { versions: [{ attrs, text: blocks.map((b) => b.key).join('\n\n') }], original: null, within: '' };
  // Several conflicts in the passage: each person's version of all of them.
  const said = (i: number, by: string, k: number) => {
    const c = inside[i];
    return c ? (c.versions.find((v) => byOf(v) === by) ?? c.versions[Math.min(k, c.versions.length - 1)]!).text : blocks[i]!.key;
  };
  const whole = (text: (i: number) => string) => blocks.map((_, i) => text(i)).filter((t) => t.trim()).join('\n\n');
  const versions = inside[at]!.versions.flatMap((v, k) => {
    const text = whole((i) => (i === at ? v.text : said(i, byOf(v), k)));
    const within = divsWithin(text);
    return within ? versionsOf(within, v.attrs).versions : [{ attrs: v.attrs, text }];
  });
  return { versions, original: whole((i) => (inside[i] ? inside[i].original : blocks[i]!.key)), within: whole((i) => inside[i]?.original ?? '') };
}

/** A text that is a conflict block alone, as that block; null for any other. */
const divsWithin = (text: string): Block[] | null => (conflictIn(text) ? [{ text, key: text, kind: 'fenced_div' }] : null);

/**
 * A passage in conflict that is changed again (1127): its versions and the other side's, each once, less those one side
 * has gone on from (there before, and no longer on that side). So a version goes on in its place, one chosen is chosen,
 * and a conflict is never kept within another, which doubled it each time two devices met while both wrote on. Two
 * versions of one person's are one where their words merge. The original stays as it first was: a paragraph a side has put in
 * it, or changed in it, comes after the passage (1160), where it stays whichever version is chosen. Null where no side
 * has a conflict there.
 */
function versionsMerged([vo, vx, vy]: Passages, blocksOf: (text: string) => Block[]): string | null {
  if (vo.original === null && vx.original === null && vy.original === null) return null;
  const has = (s: { versions: readonly Version[] }, text: string) => s.versions.some((v) => v.text === text);
  const kept: Version[] = [];
  for (const [mine, other] of [[vx, vy], [vy, vx]] as const) {
    for (const v of mine.versions) {
      if (!v.text.trim() || kept.some((k) => k.text === v.text) || (has(vo, v.text) && !has(other, v.text))) continue;
      const same = kept.findIndex((k) => byOf(k) === byOf(v));
      const before = vo.versions.find((k) => byOf(k) === byOf(v))?.text ?? (vo.original === null ? vo.versions[0]!.text : '');
      const one = same < 0 ? null : mergeWords(before, kept[same]!.text, v.text, { looseSpaces: true });
      if (one === null) kept.push(v);
      else kept[same] = { attrs: v.attrs, text: one };
    }
  }
  const first = firstOriginal([vo, vx, vy]);
  const there = blocksOf(vo.within);
  const [px, py] = [vx, vy].map((v) => putIn(there, putIn(blocksOf(first.within), blocksOf(v.within)))) as [Block[], Block[]];
  const passage = kept.length > 1 ? blockOf(kept, first.original ?? '') : (kept[0]?.text ?? '');
  return [passage, ...bothPut(px, py).map((t) => t.trimEnd())].filter((t) => t.trim()).join('\n\n');
}

type Passage = ReturnType<typeof versionsOf>;
/** A passage as the base has it, and as each side does. */
type Passages = [Passage, Passage, Passage];
const passagesOf = (o: readonly Block[], x: readonly Block[], y: readonly Block[], sides: [MergeSide, MergeSide]): Passages =>
  [versionsOf(o, ''), versionsOf(x, versionAttrs(sides[0])), versionsOf(y, versionAttrs(sides[1]))];

/**
 * What the versions started from as it first was (1160): the shortest the three have, as it only grows, by what is typed
 * in it; the base's where two are as short, else the first of them by its text, whichever side has it.
 */
function firstOriginal([o, x, y]: Passages): Passage {
  const all = [o, ...[x, y].sort((p, q) => byCodeUnit(p.within, q.within))].filter((p) => p.within.trim());
  return all.reduce((p, q) => (q.within.length < p.within.length ? q : p), all[0] ?? o);
}

/** The blocks of `y` that are not in `x`, in their order. */
function putIn(x: readonly Block[], y: readonly Block[]): Block[] {
  const m = matchesBy(y, x, byKey);
  return y.filter((_, i) => m[i]! < 0);
}

type Blocks = [o: readonly Block[], x: readonly Block[], y: readonly Block[]];
/**
 * A passage changed on both sides, split at the first block both put in alike (1161), which comes once: a passage two
 * devices each commit from one session is one, though one of them has gone on to delete or change what is beside it.
 * The base's blocks stay on the side of it where either side still has them; one neither has goes where there is a block
 * most like it (as what this block was, where it is that one), else where both have something else in its place. Null where there is no such block, or they cross.
 */
function atBothPut(o: readonly Block[], x: readonly Block[], y: readonly Block[]): { before: Blocks; put: Block; after: Blocks } | null {
  if (!o.length) return null;
  const m = matchesBy(x, y, byKey);
  const i = x.findIndex((z, k) => m[k]! >= 0 && !o.some((b) => b.key === z.key));
  if (i < 0) return null;
  const j = m[i]!;
  let [lo, hi] = [0, o.length];
  // What each side alone has there, before it and after it.
  const own: { before: Block[]; after: Block[] }[] = [];
  for (const [side, at] of [[x, i], [y, j]] as const) {
    const there = matchesBy(o, side, byKey);
    there.forEach((t, k) => {
      if (t >= 0 && t < at) lo = Math.max(lo, k + 1);
      if (t > at) hi = Math.min(hi, k);
    });
    const alone = side.map((_, k) => !there.includes(k) && !(side === x ? m[k]! >= 0 : m.includes(k)));
    own.push({ before: side.filter((_, k) => k < at && alone[k]), after: side.filter((_, k) => k > at && alone[k]) });
  }
  if (lo > hi) return null;
  const likest = (b: Block, where: 'before' | 'after') => Math.max(0, ...own.flatMap((s) => s[where]).map((z) => likeness(b, z)));
  /** How well the base's blocks there fit: those up to `c` before it, `taken` (0 or 1) as what it was, the others after it. */
  const fit = (c: number, taken: number) => o.slice(lo, hi).reduce((n, b, k) => n + (taken && lo + k === c ? likeness(b, x[i]!) : likest(b, lo + k < c ? 'before' : 'after')), 0);
  let [cut, taken] = [own.every((s) => s.after.length) && !own.every((s) => s.before.length) ? lo : hi, 0];
  for (const t of [0, 1]) for (let c = lo; c + t <= hi; c++) if (fit(c, t) > fit(cut, taken)) [cut, taken] = [c, t];
  return {
    before: [o.slice(0, cut), x.slice(0, i), y.slice(0, j)],
    put: x[i]!,
    after: [o.slice(cut + taken), x.slice(i + 1), y.slice(j + 1)],
  };
}

/**
 * A passage changed on both sides, split at the first of the base's blocks that each side still has whole and only typed
 * on in (1164): what is before it and after it is merged apart from what each put at its end. Null where there is none.
 */
function atBothTypedOn(o: readonly Block[], x: readonly Block[], y: readonly Block[]): { before: Blocks; on: Blocks; after: Blocks } | null {
  if (o.length === 1 && x.length === 1 && y.length === 1) return null;
  const wentOn = (b: Block, side: readonly Block[]) => side.flatMap((z, k) => (z.key === b.key || typedOn(b, z) === z ? [k] : []));
  for (const [i, b] of o.entries()) {
    const [xs, ys] = [wentOn(b, x), wentOn(b, y)];
    if (xs.length !== 1 || ys.length !== 1) continue;
    const [j, k] = [xs[0]!, ys[0]!];
    return { before: [o.slice(0, i), x.slice(0, j), y.slice(0, k)], on: [[b], [x[j]!], [y[k]!]], after: [o.slice(i + 1), x.slice(j + 1), y.slice(k + 1)] };
  }
  return null;
}

/** How alike two blocks are, 0 to 1: the words they share, of those of the longer. */
function likeness(p: Block, q: Block): number {
  const [a, b] = [p, q].map((z) => new Set(z.key.split(/\s+/))) as [Set<string>, Set<string>];
  return p.kind === q.kind ? [...a].filter((w) => b.has(w)).length / Math.max(a.size, b.size) : 0;
}

export function createMerge(parse: (text: string) => ParsedDocument) {
  const read = (text: string): { leading: string; blocks: Block[] } => {
    // A blank document has no blocks (0892): emptied, every block is deleted, not one changed to nothing.
    if (!text.trim()) return { leading: '', blocks: [] };
    const p = parse(text);
    const blocks = p.blocks.map((r, i) => {
      const t = text.slice(r.from, r.to);
      return { text: t, key: t.trimEnd(), kind: i < p.doc.childCount ? p.doc.child(i).type.name : '' };
    });
    return { leading: p.blocks.length ? text.slice(0, p.blocks[0]!.from) : text, blocks };
  };

  const blocksOf = (text: string) => read(text).blocks;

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
    /** Blocks both sides changed, merged as one text: the side that changed them, or word by word; null where words clash. */
    const mergeGroup = (go: readonly Block[], gx: readonly Block[], gy: readonly Block[]): string | null => {
      if (joined(gx) === joined(gy) || joined(gy) === joined(go)) return gx.map((z) => z.text).join('');
      if (joined(gx) === joined(go)) return gy.map((z) => z.text).join('');
      const looseSpaces = [...go, ...gx, ...gy].every((z) => PROSE.has(z.kind));
      return mergeWords(joined(go), joined(gx), joined(gy), { looseSpaces });
    };
    /**
     * Blocks both sides put in at one place (0892): both kept, beside each other, not a conflict. The blocks of the
     * base there, where there were some, are those the sides start or end with, each merged as both changed it (they
     * must merge without a clash, and be of one kind on all three); what each put in after them (or before) comes
     * after (or before) them: what both put in alike once, then what one alone did, the two sides' own blocks in the
     * order of their text, so that the merge is the same whichever side is first. Null where the sides do not read
     * so, which stays a conflict.
     */
    const besideEachOther = (o: readonly Block[], x: readonly Block[], y: readonly Block[]): string | null => {
      const k = o.length;
      if (x.length < k || y.length < k || x.length + y.length === 2 * k) return null;
      for (const start of [true, false]) {
        const at = (bs: readonly Block[], i: number) => (start ? bs[i]! : bs[bs.length - k + i]!);
        const merged: string[] = [];
        for (let i = 0; i < k; i++) {
          const [bo, bx, by] = [o[i]!, at(x, i), at(y, i)];
          if (bo.kind !== bx.kind || bo.kind !== by.kind) break;
          const yaml = bo.kind === 'front_matter' ? mergeYaml(bo.key, bx.key, by.key, sides) : null;
          const m = yaml ? (yaml.conflicts ? null : yaml.text) : mergeGroup([bo], [bx], [by]);
          if (m === null) break;
          merged.push(m);
        }
        if (merged.length < k) continue;
        const putX = start ? x.slice(k) : x.slice(0, x.length - k);
        const putY = start ? y.slice(k) : y.slice(0, y.length - k);
        const put = bothPut(putX, putY).map(separated);
        return (start ? [...merged.map(separated), ...put] : [...put, ...merged.map(separated)]).join('');
      }
      return null;
    };
    const mergeBlocks = (go: readonly Block[], gx: readonly Block[], gy: readonly Block[]): void => {
      for (const chunk of diff3(go, gx, gy, byKey)) {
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
        // One conflict there on all three: what is before it and after it is merged apart (1160), not taken into its
        // versions, and what is typed in its original as what is after it.
        const at = [o, x, y].map(onlyConflict) as [number, number, number];
        if (at.every((i) => i >= 0)) {
          const all = passagesOf([o[at[0]]!], [x[at[1]]!], [y[at[2]]!], sides);
          const { original, within } = firstOriginal(all);
          const first = blocksOf(within);
          const typed = all.map((v) => putIn(first, blocksOf(v.within)).map((z) => ({ ...z, text: separated(z.text) })));
          mergeBlocks(o.slice(0, at[0]), x.slice(0, at[1]), y.slice(0, at[2]));
          pieces.push(versionsMerged(all.map((v) => ({ ...v, original, within })) as Passages, blocksOf) ?? '');
          mergeBlocks([...typed[0]!, ...o.slice(at[0] + 1)], [...typed[1]!, ...x.slice(at[1] + 1)], [...typed[2]!, ...y.slice(at[2] + 1)]);
          continue;
        }
        if (x.length === 1 && y.length === 1 && x[0]!.kind === 'front_matter' && y[0]!.kind === 'front_matter') {
          const yaml = mergeYaml(o.length === 1 ? o[0]!.key : '', x[0]!.key, y[0]!.key, sides);
          yamlConflicts += yaml.conflicts;
          pieces.push(yaml.text);
          continue;
        }
        // A block both only typed on in, and where: none in another place than it was, where the blocks are changed in place.
        const on = atBothTypedOn(o, x, y);
        const inPlace = !on || on.before.every((bs) => bs.length === on.before[0].length);
        // Changed in place on both sides (no block added or removed, what both have alike in one place): merge block by
        // block, so a conflict holds only the blocks that clash.
        if (inPlace && o.length === x.length && x.length === y.length && matchesBy(x, y, byKey).every((t, i) => t < 0 || t === i)) {
          for (let i = 0; i < o.length; i++) {
            const [bo, bx, by] = [[o[i]!], [x[i]!], [y[i]!]];
            const changed = bx[0]!.key !== by[0]!.key && bx[0]!.key !== bo[0]!.key && by[0]!.key !== bo[0]!.key;
            if (changed && [bo, bx, by].every((bs) => onlyConflict(bs) === 0)) mergeBlocks(bo, bx, by);
            else pieces.push((changed ? versionsMerged(passagesOf(bo, bx, by, sides), blocksOf) : null) ?? mergeGroup(bo, bx, by) ?? conflictBlock(x[i]!.key, y[i]!.key, sides, o[i]!.key));
          }
          continue;
        }
        const split = atBothPut(o, x, y);
        if (split) {
          mergeBlocks(...split.before);
          pieces.push(split.put.text);
          mergeBlocks(...split.after);
          continue;
        }
        const versions = versionsMerged(passagesOf(o, x, y, sides), blocksOf);
        if (versions !== null) {
          pieces.push(versions);
          continue;
        }
        const whole = mergeGroup(o, x, y) ?? besideEachOther(o, x, y);
        // A clash holds what clashes: not a block both only typed on in with what is past it.
        if (whole === null && on) {
          for (const part of [on.before, on.on, on.after]) mergeBlocks(...part);
          continue;
        }
        pieces.push(whole ?? conflictBlock(joined(x), joined(y), sides, joined(o)));
      }
    };
    mergeBlocks(second.o, second.y, first.y);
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
