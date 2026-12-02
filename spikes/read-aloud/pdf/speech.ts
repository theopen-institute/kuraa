// A PDF's text made speakable, with a map from each character of it back to the PDF's text (pdfTextOf's offsets,
// 0202): lines from pdf.js's items in its order, less what isn't read (running heads and page numbers, footnotes,
// figure and table text, captions, display equations, the references), lines of a paragraph joined, words broken
// at a line's end joined again, footnote markers and numeric citations left out.
import type { Item, Loaded } from './load.ts';
import { linesOf, structOrder, type Line } from './layout.ts';

export type Kind =
  | 'body'
  | 'heading'
  | 'rotated'
  | 'header-footer'
  | 'footnote'
  | 'figure-text'
  | 'table'
  | 'caption'
  | 'equation'
  | 'references';

export interface Options {
  /** What is read; the rest is left out. Default: body and headings. */
  read?: Kind[];
  /** Leave out numeric citations ("[12]", "[3, 4]"). Default true. */
  dropCitations?: boolean;
  /** Say this for a display equation left out, mapped to the equation (so it is highlighted while said). Default none. */
  equationWord?: string;
  /** Use a tagged PDF's artifacts (content outside its structure tree) as running heads. Default true. */
  useTags?: boolean;
}

/** A run of the speech text and where it is in the PDF's text: [s, s+n) in speech ↔ [o, o+on) in the source. */
export interface Run {
  s: number;
  n: number;
  o: number;
  /** The source's length, where it is not n: 0 for an inserted space or line end, more for a word said for a span. */
  on: number;
}

export interface Classified extends Line {
  kind: Kind;
}

export interface Speech {
  text: string;
  runs: Run[]; // in speech order
  bySource: Run[]; // the same, by source offset
  lines: Classified[];
  hyphens: { left: string; right: string; joined: boolean; page: number }[];
  dropped: { kind: string; text: string; page: number }[];
}

const MATH = /[=∑∏∫√≤≥±×·∈∉∀∃→←↦⊂⊆∪∩∞∂∇≈≡≠⊕⊗∥∗αβγδεζηθικλμνξπρστυφχψωΓΔΘΛΞΠΣΦΨΩ]/;
const CAPTION = /^(Figure|Fig\.?|FIGURE|Table|TABLE|Tab\.?|Tableau|Abbildung|Abb\.|Tabelle)\s*(\d+|[IVX]+)\s*[.:|]/;
const REFS = /^\s*((\d+|[IVX]+|[A-Z])\.?\s+)?(References|REFERENCES|Bibliography|BIBLIOGRAPHY|Literature Cited|Works Cited|Références( bibliographiques)?|RÉFÉRENCES|Bibliographie|Literatur(verzeichnis)?|Referencias|Bibliografía)\s*$/;
const AFTER_REFS = /^\s*(Appendix|APPENDIX|Appendices|Annexe|Annexes|Anhang|Supplementary|[A-H](\.\d+)?\s+[A-Z][a-z])/;
const CITATION = /\s?\[(\d+(\s*[,–-]\s*\d+)*)\]/g;
const SUFFIX = /^(ing|ings|ed|er|ers|est|able|ible|ably|ment|ments|tion|tions|sion|sions|ly|ness|al|ally|ity|ities|ive|ives|ize|ized|izes|izing|ization|izations|ise|ised|ism|ist|ists|ous|ful|less|ance|ence|ant|ent|ure|ures|age|ages|ship|ward|wards|s|es|ée|ées|és|ment|ments|ique|iques|isme|eur|eurs|euse|ion|ions|ung|ungen|keit|heit|lich|isch)$/;
const letters = (s: string) => (s.match(/\p{L}/gu) ?? []).length;

/** The size most of the text is set in: the body's. */
function bodySize(d: Loaded): number {
  const w = new Map<number, number>();
  for (const p of d.pages) for (const it of p.items) w.set(Math.round(it.h * 2) / 2, (w.get(Math.round(it.h * 2) / 2) ?? 0) + it.str.length);
  return [...w].sort((a, b) => b[1] - a[1])[0]![0];
}

const keyOf = (s: string) => s.toLowerCase().replace(/\d+/g, '#').replace(/\s+/g, ' ').trim();
const PAGE_NO = /^(page\s*)?(\d{1,4}|[ivxlc]{1,7})(\s*(of|\/)\s*\d+)?$/i;

export function classify(d: Loaded, o: Options = {}): Classified[] {
  const body = bodySize(d);
  const pages = d.pages.map((p) => linesOf(p));
  // Running heads and feet: at a page's top or bottom tenth, and alike (digits aside) on a quarter of the pages or
  // more, or a page number alone there.
  const seen = new Map<string, Set<number>>();
  const edge = (l: Line) => {
    const p = d.pages[l.page - 1]!;
    const y = (l.y - p.y0) / p.height;
    return y > 0.9 || y < 0.1;
  };
  pages.flat().filter(edge).forEach((l) => {
    const k = keyOf(l.text);
    if (!seen.has(k)) seen.set(k, new Set());
    seen.get(k)!.add(l.page);
  });
  const repeated = (l: Line) => (seen.get(keyOf(l.text))?.size ?? 0) >= Math.max(2, d.pages.length * 0.25);
  const tagged = o.useTags !== false && d.pages.some((p) => (p.structTree as any)?.children?.length);
  const out: Classified[] = [];
  let inRefs = false;
  for (const [pi, ls] of pages.entries()) {
    const page = d.pages[pi]!;
    const inTree = tagged ? new Set(structOrder(page)?.ids ?? []) : null;
    const bodyLike = (l: Line) => Math.abs(l.size - body) <= body * 0.08;
    // The left edge of the column a line is in: the leftmost body-size line overlapping it.
    const colLeft = (l: Line) => Math.min(...ls.filter((m) => bodyLike(m) && m.x0 < l.x1 && m.x1 > l.x0 && m.text.length > 30).map((m) => m.x0), l.x0);
    // A line that carries on the paragraph of the line just above it (same column, the usual spacing): not a caption's
    // first line, though it starts "Table 6." (a sentence wrapped there).
    const continues = (l: Line) => {
      const above = ls[ls.indexOf(l) - 1];
      if (!above || above.y <= l.y || above.y - l.y > l.size * 1.5 || Math.abs(above.x0 - l.x0) > l.size * 2 || /[.:]\s*$/.test(above.text)) return false;
      // Prose, not a table's last row: as wide, mostly words.
      const ws = above.text.split(/\s+/);
      return above.x1 - above.x0 >= (l.x1 - l.x0) * 0.85 && ws.filter((w) => /^[-+−±]?[\d.,%/]+$/.test(w)).length / ws.length < 0.3;
    };
    for (const l of ls) {
      let kind: Kind = 'body';
      const t = l.text;
      const numeric = t.split(/\s+/).filter((w) => /^[-+−±]?[\d.,%]+$/.test(w)).length;
      const words = t.split(/\s+/).filter(Boolean).length;
      if (l.rotated) kind = 'rotated';
      else if (inTree && l.items.every((it) => !it.str.trim() || !page.mcid[it.index] || !inTree.has(page.mcid[it.index]!))) kind = 'header-footer';
      else if (!inTree && edge(l) && (repeated(l) || PAGE_NO.test(t))) kind = 'header-footer';
      else if (REFS.test(t) && l.size >= body * 0.95) {
        inRefs = true;
        kind = 'references';
      } else if (inRefs && AFTER_REFS.test(t) && (l.size >= body * 1.05 || /^(Appendix|APPENDIX|Annexe|Anhang)/.test(t))) {
        inRefs = false;
        kind = 'heading';
      } else if (inRefs) kind = 'references';
      else if (CAPTION.test(t) && !continues(l)) kind = 'caption';
      else if (
        l.size < body * 0.92 &&
        (l.y - page.y0) / page.height < 0.5 &&
        !ls.some((m) => m !== l && bodyLike(m) && m.y < l.y && !edge(m) && m.x0 < l.x1 && m.x1 > l.x0)
      )
        // Smaller than the body, in the page's lower half, with no body text below it in its column: a footnote.
        kind = 'footnote';
      else if (l.size < body * 0.8) kind = 'figure-text';
      else if (words >= 2 && numeric / words >= 0.6) kind = 'table';
      else if (/^\S{0,12}\s*\(\d+(\.\d+)?\)\s*$/.test(t) && !/^\(\d+\)$/.test(t)) kind = 'equation'; // an equation's tail and its number
      else if (
        MATH.test(t) &&
        !(t.match(/\p{L}{4,}/gu)?.length! >= 4) &&
        // Numbered, or set apart from the text (indented, not full width) and mostly not letters.
        (/\(\d+(\.\d+)?\)\s*$/.test(t) || (letters(t) / Math.max(1, t.replace(/\s/g, '').length) < 0.6 && l.x0 > colLeft(l) + l.size * 1.5))
      )
        kind = 'equation';
      else if (l.size > body * 1.1 || (words <= 8 && /^(\d+(\.\d+)*\.?|[IVX]+\.)\s+\p{Lu}/u.test(t) && !/[.,;]$/.test(t))) kind = 'heading';
      out.push({ ...l, kind });
    }
    // A caption runs on to its block's end: lines below it, alike in size, until a gap.
    for (let i = 0; i < out.length; i++) {
      const c = out[i]!;
      if (c.kind !== 'caption' || c.page !== page.n) continue;
      let prev = c;
      for (let j = i + 1; j < out.length; j++) {
        const n = out[j]!;
        if (n.page !== page.n || n.kind !== 'body' || Math.abs(n.size - c.size) > 0.5 || prev.y - n.y > c.size * 1.6 || n.y > prev.y) break;
        n.kind = 'caption';
        prev = n;
      }
    }
  }
  // Figure text in body size: short body lines between a figure's small text, or between it and its caption.
  for (let i = 1; i < out.length - 1; i++) {
    const l = out[i]!;
    if (l.kind === 'body' && l.text.length < 25 && out[i - 1]!.kind === 'figure-text' && ['figure-text', 'caption'].includes(out[i + 1]!.kind)) l.kind = 'figure-text';
  }
  return out;
}

/** Words of the document, for telling a word broken at a line's end from a compound with a hyphen. */
function vocabulary(lines: Classified[]) {
  const words = new Set<string>();
  const hyphenated = new Set<string>();
  lines.forEach((l, i) => {
    // Less the pieces of a word broken at a line's end: this line's last, and the next line's first after one.
    let t = l.text.replace(/\p{L}+-$/u, '');
    if (/\p{L}-$/u.test(lines[i - 1]?.text ?? '')) t = t.replace(/^\s*\p{L}+/u, '');
    for (const w of t.toLowerCase().match(/\p{L}+(-\p{L}+)*/gu) ?? []) {
      if (w.includes('-')) hyphenated.add(w);
      for (const part of w.split('-')) words.add(part);
      words.add(w.replace(/-/g, ''));
    }
  });
  return { words, hyphenated };
}

/** Builds the speech text and its map. */
export function speak(d: Loaded, o: Options = {}): Speech {
  const read = new Set(o.read ?? ['body', 'heading']);
  const lines = classify(d, o);
  const voc = vocabulary(lines.filter((l) => l.kind === 'body'));
  const runs: Run[] = [];
  const hyphens: Speech['hyphens'] = [];
  const dropped: Speech['dropped'] = [];
  let text = '';
  /** Source text of an item from a to b, appended, mapped char for char. */
  const put = (it: Item, a: number, b: number) => {
    if (b <= a) return;
    const last = runs[runs.length - 1];
    if (last && last.on === last.n && last.o + last.on === it.offset + a && last.s + last.n === text.length) {
      last.n += b - a;
      last.on += b - a;
    } else runs.push({ s: text.length, n: b - a, o: it.offset + a, on: b - a });
    text += it.str.slice(a, b);
  };
  /** Text not in the source (a space between lines), placed at a point in it. */
  const insert = (str: string, at: number, on = 0) => {
    runs.push({ s: text.length, n: str.length, o: at, on });
    text += str;
  };
  const endOf = (l: Line) => {
    const it = [...l.items].reverse().find((i) => i.str.length) ?? l.items[0]!;
    return it.offset + it.str.length;
  };
  const kept = lines.filter((l) => {
    if (read.has(l.kind)) return true;
    dropped.push({ kind: l.kind, text: l.text, page: l.page });
    if (l.kind === 'equation' && o.equationWord && text) insert(` ${o.equationWord}`, l.items[0]!.offset, endOf(l) - l.items[0]!.offset);
    return false;
  });
  // Paragraph ends: a heading's, or a line that ends a sentence well short of its column's right edge, or one
  // followed by a wider gap than lines usually have, or an indented line.
  const gaps = kept.slice(1).map((l, i) => (kept[i]!.page === l.page ? kept[i]!.y - l.y : 0)).filter((g) => g > 0);
  const lineGap = gaps.sort((a, b) => a - b)[Math.floor(gaps.length / 2)] ?? 12;
  let pending = '';
  for (let i = 0; i < kept.length; i++) {
    const l = kept[i]!;
    const next = kept[i + 1];
    // Items of the line, less superscript markers (footnotes, affiliations).
    const its = l.items.filter((it) => !(it.h < l.size * 0.8 && it.y > l.y + l.size * 0.15 && /^[\d*∗†‡§¶,\s]+$/.test(it.str)));
    if (pending && text) insert(pending, its[0]?.offset ?? l.items[0]!.offset);
    pending = '';
    const visible = its.filter((it) => it.str.length);
    // The next line goes straight on from this one (a word broken at its end): nothing between them.
    let glued = false;
    for (const [k, it] of visible.entries()) {
      let b = it.str.length;
      // The line's last item ends a word broken at the line's end: a word again, or a compound kept with its hyphen.
      if (k === visible.length - 1 && next && next.kind === 'body' && l.kind === 'body') {
        const m = /(\p{L}+)[-\u00AD\u2010]\s*$/u.exec(it.str);
        const n = /^\s*(\p{Ll}[\p{L}]*)(-?)/u.exec(next.text);
        if (m && n) {
          const left = m[1]!.toLowerCase();
          const right = n[1]!.toLowerCase();
          const full = (l.text.match(/[\p{L}-]+-$/u)?.[0] ?? left + '-') + right;
          const join =
            n[2] ? false // a compound going on ("left-" "to-right")
            : voc.hyphenated.has(full.toLowerCase()) ? false
            : voc.words.has(left + right) ? true
            : left.length >= 3 && right.length >= 3 && voc.words.has(left) && voc.words.has(right) ? false
            // A whole word before the hyphen, and no mere ending after it ("sequence-aligned", not "improve-ments").
            : left.length >= 4 && voc.words.has(left) && !SUFFIX.test(right) ? false
            : true;
          hyphens.push({ left: m[1]!, right: n[1]!, joined: join, page: l.page });
          // Joined: the hyphen left out; a compound: kept, the line end not.
          b = join ? m.index + m[1]!.length : m.index + m[0].trimEnd().length;
          glued = true;
        }
      }
      put(it, 0, b);
    }
    if (glued) continue;
    if (!next) break;
    const short = l.x1 < Math.max(...kept.filter((m) => m.page === l.page && Math.abs(m.x0 - l.x0) < 5).map((m) => m.x1)) - l.size * 2;
    const gap = next.page === l.page && l.y - next.y > lineGap * 1.4;
    const indented = next.page === l.page && next.x0 > l.x0 + l.size && next.x0 - l.x0 < l.size * 4 && next.x1 > l.x1 - l.size;
    const paragraphEnd =
      l.kind === 'heading' ||
      next.kind === 'heading' ||
      ((short || gap || indented) && /[.!?:»"”)\]]\s*$/.test(l.text)) ||
      (gap && next.page === l.page) ||
      (short && next.page !== l.page);
    pending = paragraphEnd ? '\n' : ' ';
    // A link broken at the line's end: no space in it.
    if (!paragraphEnd && /(https?:\/\/|www\.)\S*[/._-]$/.test(l.text)) pending = '';
    // A space at the line's end already (pdf.js gives some): no other.
    if (!paragraphEnd && /\s$/.test(text)) pending = '';
  }
  // Numeric citations out: each removed from the text, its run split.
  let result = { text, runs };
  if (o.dropCitations !== false) result = remove(text, runs, CITATION);
  return {
    text: result.text,
    runs: result.runs,
    bySource: result.runs.filter((r) => r.on > 0).sort((a, b) => a.o - b.o || a.s - b.s),
    lines,
    hyphens,
    dropped,
  };
}

/** The text less each match of re, and its runs to suit. */
function remove(text: string, runs: Run[], re: RegExp): { text: string; runs: Run[] } {
  const cut = new Uint8Array(text.length);
  for (const m of text.matchAll(re)) cut.fill(1, m.index!, m.index! + m[0].length);
  let out = '';
  const nr: Run[] = [];
  for (const r of runs) {
    const same = r.on === r.n;
    let a = r.s;
    while (a < r.s + r.n) {
      if (cut[a]) {
        a++;
        continue;
      }
      let b = a;
      while (b < r.s + r.n && !cut[b]) b++;
      nr.push({ s: out.length, n: b - a, o: same ? r.o + (a - r.s) : r.o, on: same ? b - a : r.on });
      out += text.slice(a, b);
      a = b;
    }
  }
  return { text: out, runs: nr };
}

// ---------------------------------------------------------------------------------------------------------------
// The map, both ways.

/** The run a speech offset is in. */
function runAt(sp: Speech, s: number): Run | undefined {
  let lo = 0;
  let hi = sp.runs.length - 1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    const r = sp.runs[m]!;
    if (s < r.s) hi = m - 1;
    else if (s >= r.s + r.n) lo = m + 1;
    else return r;
  }
  return undefined;
}

/** A passage of the speech [s, e) as passages of the PDF's text (several where it was put together from apart). */
export function toSource(sp: Speech, s: number, e: number): { from: number; to: number }[] {
  const out: { from: number; to: number }[] = [];
  for (const r of sp.runs) {
    if (r.s + r.n <= s || r.s >= e) continue;
    const from = r.on === r.n ? r.o + Math.max(0, s - r.s) : r.o;
    const to = r.on === r.n ? r.o + Math.min(r.n, e - r.s) : r.o + r.on;
    const last = out[out.length - 1];
    // Joined where only line ends, spaces or a hyphen lie between (as the viewer's marks would draw them anyway).
    if (last && from >= last.to && from - last.to <= 3) last.to = Math.max(last.to, to);
    else if (to > from || r.on === 0) out.push({ from, to });
  }
  return out.filter((x) => x.to > x.from);
}

/** Where in the speech a place in the PDF's text is: its own character, or the next one read after it. */
export function toSpeech(sp: Speech, o: number): number {
  const b = sp.bySource;
  let lo = 0;
  let hi = b.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (b[m]!.o + b[m]!.on <= o) lo = m + 1;
    else hi = m;
  }
  const r = b[lo];
  if (!r) return sp.text.length;
  return r.on === r.n && o >= r.o ? r.s + (o - r.o) : r.s;
}

void runAt;

/** The item nearest a point on a page (PDF user space), and the character in it under the point. */
export function hit(d: Loaded, page: number, x: number, y: number): { item: Item; char: number; offset: number } | null {
  const p = d.pages[page - 1];
  if (!p) return null;
  let best: { item: Item; dist: number } | null = null;
  for (const it of p.items) {
    if (!it.str.trim()) continue;
    const dx = x < it.x ? it.x - x : x > it.x + it.w ? x - it.x - it.w : 0;
    const top = it.y + it.h * 0.8;
    const bottom = it.y - it.h * 0.2;
    const dy = y > top ? y - top : y < bottom ? bottom - y : 0;
    const dist = dx * dx + dy * dy * 4; // a line above or below is further than a word beside
    if (!best || dist < best.dist) best = { item: it, dist };
  }
  if (!best) return null;
  const it = best.item;
  const char = Math.max(0, Math.min(it.str.length - 1, Math.floor(((x - it.x) / Math.max(it.w, 1e-6)) * it.str.length)));
  return { item: it, char, offset: it.offset + char };
}

/** The word of the speech at a speech offset, or the next word after it: [start, end), by Intl.Segmenter. */
export function wordAt(sp: Speech, s: number, locale = 'en'): { start: number; end: number } {
  const seg = new Intl.Segmenter(locale, { granularity: 'word' });
  const from = Math.max(0, s - 40);
  for (const w of seg.segment(sp.text.slice(from, s + 80))) {
    const a = from + w.index;
    const b = a + w.segment.length;
    if (b > s && w.isWordLike) return { start: a, end: b };
  }
  return { start: s, end: s };
}
