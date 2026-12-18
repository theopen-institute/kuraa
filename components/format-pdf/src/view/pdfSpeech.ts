// A PDF's text as it is read aloud (0254, step 3; the spike's pass, docs/spikes/read-aloud/pdf/): lines from pdf.js's
// items in its order (for papers born digital, the reading order, two columns included), less what is not read
// (running heads and page numbers, footnotes, figure and table text, captions, display equations, the references),
// the lines of a paragraph joined, words broken at a line's end joined again, footnote markers and numeric citations
// left out. Every character said is mapped to its place in the PDF's text as pdfTextOf counts it (0202), so a word
// being said is marked where the view marks any passage, and a place clicked is found in what is said.
//
// On the spike's eight PDFs, judged by hand: about 6% of the lines read should not have been (pieces of formulas),
// about 3% of those left out should have been read (an abstract in small type); words broken at a line's end joined
// rightly 336 times in 338, the document its own dictionary, so in any language. A PDF's tags are not used yet.

/** A text item of a page, where it lies: its baseline's start in the PDF's space (y up), its width and size. */
export interface SpeechItem {
  str: string;
  hasEOL: boolean;
  x: number;
  y: number;
  w: number;
  /** Its size: its transform's height. */
  h: number;
  /** Drawn turned (its transform's b or c not 0). */
  rot: boolean;
  /** Where it starts in pdfTextOf's text. */
  offset: number;
}

export interface SpeechPage {
  /** The page's box in the PDF's space: its lower left, and its size. */
  x0: number;
  y0: number;
  width: number;
  height: number;
  /** Its items with text, in pdf.js's order. */
  items: SpeechItem[];
}

/** What a line of a page is, for what is read. */
export type LineKind = 'body' | 'heading' | 'rotated' | 'header-footer' | 'footnote' | 'figure-text' | 'table' | 'caption' | 'equation' | 'references';

/**
 * A stretch of what is said and where it came from: speech [s, s + n) from the PDF's text [from, to). Copied text
 * has `to - from === n`; a space put between lines has nothing of its own (`from === to`).
 */
export interface SpeechRun {
  s: number;
  n: number;
  from: number;
  to: number;
}

export interface PdfSpeech {
  text: string;
  runs: SpeechRun[];
}

interface Line {
  page: number;
  items: SpeechItem[];
  x0: number;
  x1: number;
  /** The baseline. */
  y: number;
  /** Its largest item's size (a superscript aside). */
  size: number;
  text: string;
  rotated: boolean;
  kind: LineKind;
}

const MATH = /[=∑∏∫√≤≥±×·∈∉∀∃→←↦⊂⊆∪∩∞∂∇≈≡≠⊕⊗∥∗αβγδεζηθικλμνξπρστυφχψωΓΔΘΛΞΠΣΦΨΩ]/;
const CAPTION = /^(Figure|Fig\.?|FIGURE|Table|TABLE|Tab\.?|Tableau|Abbildung|Abb\.|Tabelle)\s*(\d+|[IVX]+)\s*[.:|]/;
const REFS = /^\s*((\d+|[IVX]+|[A-Z])\.?\s+)?(References|REFERENCES|Bibliography|BIBLIOGRAPHY|Literature Cited|Works Cited|Références( bibliographiques)?|RÉFÉRENCES|Bibliographie|Literatur(verzeichnis)?|Referencias|Bibliografía)\s*$/;
const AFTER_REFS = /^\s*(Appendix|APPENDIX|Appendices|Annexe|Annexes|Anhang|Supplementary|[A-H](\.\d+)?\s+[A-Z][a-z])/;
const CITATION = /\s?\[(\d+(\s*[,–-]\s*\d+)*)\]/g;
/** Endings that are no word by themselves: what follows a hyphen at a line's end that is a word broken there. */
const SUFFIX = /^(ing|ings|ed|er|ers|est|able|ible|ably|ment|ments|tion|tions|sion|sions|ly|ness|al|ally|ity|ities|ive|ives|ize|ized|izes|izing|ization|izations|ise|ised|ism|ist|ists|ous|ful|less|ance|ence|ant|ent|ure|ures|age|ages|ship|ward|wards|s|es|ée|ées|és|ique|iques|isme|eur|eurs|euse|ion|ions|ung|ungen|keit|heit|lich|isch)$/;
const PAGE_NO = /^(page\s*)?(\d{1,4}|[ivxlc]{1,7})(\s*(of|\/)\s*\d+)?$/i;
const letters = (s: string) => (s.match(/\p{L}/gu) ?? []).length;
const keyOf = (s: string) => s.toLowerCase().replace(/\d+/g, '#').replace(/\s+/g, ' ').trim();

/** A page's lines, in pdf.js's order: items one after another, a new line where one ends or the baseline moves. */
function linesOf(page: SpeechPage, n: number): Line[] {
  const out: Line[] = [];
  let cur: Line | null = null;
  for (const it of page.items) {
    const visible = it.str.trim().length > 0;
    const sameLine = cur && Math.abs(it.y - cur.y) < Math.max(it.h, cur.size) * 0.6 && it.x >= cur.x1 - cur.size * 2;
    if (!cur || !sameLine) {
      if (!visible) {
        // An empty item (pdf.js gives one at many paragraphs' start) or a space between lines: the line before's.
        if (cur) cur.items.push(it);
        continue;
      }
      cur = { page: n, items: [], x0: it.x, x1: it.x + it.w, y: it.y, size: it.h, text: '', rotated: it.rot, kind: 'body' };
      out.push(cur);
    }
    cur.items.push(it);
    if (visible) {
      // A superscript (smaller, raised) sets neither the line's baseline nor its size.
      const sup = it.h < cur.size * 0.8 && it.y > cur.y + 1;
      if (!sup && it.h > cur.size) cur.size = it.h;
      cur.x0 = Math.min(cur.x0, it.x);
      cur.x1 = Math.max(cur.x1, it.x + it.w);
    }
    cur.text += it.str;
    if (it.hasEOL) cur = null;
  }
  for (const l of out) l.text = l.text.trim();
  return out;
}

/** The size most of the text is set in: the body's. */
function bodySize(pages: SpeechPage[]): number {
  const w = new Map<number, number>();
  for (const p of pages) for (const it of p.items) {
    const k = Math.round(it.h * 2) / 2;
    w.set(k, (w.get(k) ?? 0) + it.str.length);
  }
  return [...w].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 10;
}

/** Each line of the PDF, with what it is. */
export function pdfLines(pages: SpeechPage[]): { page: number; text: string; kind: LineKind }[] {
  return classify(pages).map((l) => ({ page: l.page, text: l.text, kind: l.kind }));
}

function classify(pages: SpeechPage[]): Line[] {
  const body = bodySize(pages);
  const all = pages.map((p, i) => linesOf(p, i + 1));
  // Running heads and feet: at a page's top or bottom tenth, and alike (digits aside) on a quarter of the pages or
  // more, or a page number alone there.
  const edge = (l: Line) => {
    const p = pages[l.page - 1]!;
    const y = (l.y - p.y0) / p.height;
    return y > 0.9 || y < 0.1;
  };
  const seen = new Map<string, Set<number>>();
  for (const l of all.flat().filter(edge)) {
    const k = keyOf(l.text);
    if (!seen.has(k)) seen.set(k, new Set());
    seen.get(k)!.add(l.page);
  }
  const repeated = (l: Line) => (seen.get(keyOf(l.text))?.size ?? 0) >= Math.max(2, pages.length * 0.25);
  const out: Line[] = [];
  let inRefs = false;
  for (const ls of all) {
    const page = ls[0] ? pages[ls[0].page - 1]! : null;
    if (!page) continue;
    const bodyLike = (l: Line) => Math.abs(l.size - body) <= body * 0.08;
    // The left edge of the column a line is in: the leftmost body-size line beside it.
    const colLeft = (l: Line) => Math.min(...ls.filter((m) => bodyLike(m) && m.x0 < l.x1 && m.x1 > l.x0 && m.text.length > 30).map((m) => m.x0), l.x0);
    // A line that goes on with the paragraph of the line above (the same column, the usual spacing): not a caption's
    // first line, though it starts "Table 6." (a sentence wrapped there).
    const continues = (l: Line) => {
      const above = ls[ls.indexOf(l) - 1];
      if (!above || above.y <= l.y || above.y - l.y > l.size * 1.5 || Math.abs(above.x0 - l.x0) > l.size * 2 || /[.:]\s*$/.test(above.text)) return false;
      const ws = above.text.split(/\s+/);
      return above.x1 - above.x0 >= (l.x1 - l.x0) * 0.85 && ws.filter((w) => /^[-+−±]?[\d.,%/]+$/.test(w)).length / ws.length < 0.3;
    };
    for (const l of ls) {
      let kind: LineKind = 'body';
      const t = l.text;
      const numeric = t.split(/\s+/).filter((w) => /^[-+−±]?[\d.,%]+$/.test(w)).length;
      const words = t.split(/\s+/).filter(Boolean).length;
      if (l.rotated) kind = 'rotated';
      else if (edge(l) && (repeated(l) || PAGE_NO.test(t))) kind = 'header-footer';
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
      else if (/^\S{0,12}\s*\(\d+(\.\d+)?\)\s*$/.test(t) && !/^\(\d+\)$/.test(t)) kind = 'equation';
      else if (
        MATH.test(t) &&
        (t.match(/\p{L}{4,}/gu)?.length ?? 0) < 4 &&
        // Numbered, or set apart from the text (indented, not full width) and mostly not letters.
        (/\(\d+(\.\d+)?\)\s*$/.test(t) || (letters(t) / Math.max(1, t.replace(/\s/g, '').length) < 0.6 && l.x0 > colLeft(l) + l.size * 1.5))
      )
        kind = 'equation';
      else if (l.size > body * 1.1 || (words <= 8 && /^(\d+(\.\d+)*\.?|[IVX]+\.)\s+\p{Lu}/u.test(t) && !/[.,;]$/.test(t))) kind = 'heading';
      l.kind = kind;
      out.push(l);
    }
  }
  // A caption runs on to its block's end: the lines below it, alike in size, until a gap.
  for (let i = 0; i < out.length; i++) {
    const c = out[i]!;
    if (c.kind !== 'caption') continue;
    let prev = c;
    for (let j = i + 1; j < out.length; j++) {
      const n = out[j]!;
      if (n.page !== c.page || n.kind !== 'body' || Math.abs(n.size - c.size) > 0.5 || prev.y - n.y > c.size * 1.6 || n.y > prev.y) break;
      n.kind = 'caption';
      prev = n;
    }
  }
  // Figure text in the body's size: short lines between a figure's small text, or between it and its caption.
  for (let i = 1; i < out.length - 1; i++) {
    const l = out[i]!;
    if (l.kind === 'body' && l.text.length < 25 && out[i - 1]!.kind === 'figure-text' && ['figure-text', 'caption'].includes(out[i + 1]!.kind)) l.kind = 'figure-text';
  }
  return out;
}

/** The document's words, for telling a word broken at a line's end from a compound with a hyphen. */
function vocabulary(lines: Line[]) {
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

export interface PdfSpeechOptions {
  /** What is read; the rest is left out. Unsaid: the body and headings. */
  read?: LineKind[];
  /** Leave out numeric citations ("[12]", "[3, 4]"). Unsaid: true. */
  dropCitations?: boolean;
}

/** What of a PDF is said, and where each character of it is in the PDF's text. */
export function pdfSpeechOf(pages: SpeechPage[], o: PdfSpeechOptions = {}): PdfSpeech {
  const read = new Set(o.read ?? ['body', 'heading']);
  const lines = classify(pages);
  const voc = vocabulary(lines.filter((l) => l.kind === 'body'));
  const runs: SpeechRun[] = [];
  let text = '';
  /** An item's text from a to b, said, mapped character for character. */
  const put = (it: SpeechItem, a: number, b: number) => {
    if (b <= a) return;
    const last = runs[runs.length - 1];
    if (last && last.to - last.from === last.n && last.to === it.offset + a && last.s + last.n === text.length) {
      last.n += b - a;
      last.to += b - a;
    } else runs.push({ s: text.length, n: b - a, from: it.offset + a, to: it.offset + b });
    text += it.str.slice(a, b);
  };
  /** Something said that is not in the PDF (a space between lines), at a place in it. */
  const insert = (str: string, at: number) => {
    runs.push({ s: text.length, n: str.length, from: at, to: at });
    text += str;
  };
  const kept = lines.filter((l) => read.has(l.kind));
  // Paragraphs end at a heading, at a line that ends a sentence well short of its column's right edge, before a
  // wider gap than lines usually have, or before an indented line.
  const gaps = kept.slice(1).map((l, i) => (kept[i]!.page === l.page ? kept[i]!.y - l.y : 0)).filter((g) => g > 0);
  const lineGap = gaps.sort((a, b) => a - b)[Math.floor(gaps.length / 2)] ?? 12;
  let pending = '';
  for (let i = 0; i < kept.length; i++) {
    const l = kept[i]!;
    const next = kept[i + 1];
    // Its items, less superscript markers (footnotes, affiliations).
    const its = l.items.filter((it) => !(it.h < l.size * 0.8 && it.y > l.y + l.size * 0.15 && /^[\d*∗†‡§¶,\s]+$/.test(it.str)));
    if (pending && text) insert(pending, its[0]?.offset ?? l.items[0]!.offset);
    pending = '';
    const visible = its.filter((it) => it.str.length);
    // The next line goes straight on from this one (a word broken at its end): nothing between them.
    let glued = false;
    for (const [k, it] of visible.entries()) {
      let b = it.str.length;
      if (k === visible.length - 1 && next && next.kind === 'body' && l.kind === 'body') {
        const m = /(\p{L}+)[-­‐]\s*$/u.exec(it.str);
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
          // Joined: the hyphen left out; a compound: kept, and the line's end not said.
          b = join ? m.index + m[1]!.length : m.index + m[0].trimEnd().length;
          glued = true;
        }
      }
      put(it, 0, b);
    }
    if (glued || !next) {
      if (!next) break;
      continue;
    }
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
  const said = o.dropCitations === false ? { text, runs } : without(text, runs, CITATION);
  // The last block ends as every other does.
  if (said.text && !said.text.endsWith('\n')) said.text += '\n';
  return said;
}

/** The text less each match of `re`, its runs to suit. */
function without(text: string, runs: SpeechRun[], re: RegExp): PdfSpeech {
  const cut = new Uint8Array(text.length);
  for (const m of text.matchAll(re)) cut.fill(1, m.index, m.index + m[0].length);
  let out = '';
  const kept: SpeechRun[] = [];
  for (const r of runs) {
    const copied = r.to - r.from === r.n;
    let a = r.s;
    while (a < r.s + r.n) {
      if (cut[a]) {
        a++;
        continue;
      }
      let b = a;
      while (b < r.s + r.n && !cut[b]) b++;
      kept.push({ s: out.length, n: b - a, from: copied ? r.from + (a - r.s) : r.from, to: copied ? r.from + (b - r.s) : r.to });
      out += text.slice(a, b);
      a = b;
    }
  }
  return { text: out, runs: kept };
}
