// What is said when a document is read aloud (0254): its prose as a speech text, with a map from every place in it
// back to the document, its sentences, and the passages a voice is asked for one at a time.
//
// The walk is the word count's (the kernel's liveWords): prose blocks only, code and the header left out. In a
// block, text is said as it stands (inline code too: it is part of the sentence); an image by its description; a
// line break as a space. Maths, citations, footnote marks, notes, raw text and links to documents are left out for
// now: what each should say is the reader's to decide later, and saying their source would be worse than nothing.
// Code, the header, images and line breaks are as the document's type reads its nodes (0428 §3: `semantics.code`,
// `image`, `lineBreak`; §2: `header.block`), so another format's documents are read as its nodes say.
import type { Node as PMNode } from 'prosemirror-model';
import type { Mapping } from 'prosemirror-transform';
import type { DocumentType } from '@kuraa-writer/feature-kit';

/** What reading reads of a document's type: what its nodes mean, its header's block, and whether it is lines. */
export type SpokenType = Pick<DocumentType, 'semantics' | 'header' | 'lines'>;

/**
 * A stretch of the speech text and where it came from: speech [s, s + n) from the document's [from, to). Copied
 * text has `to - from === n`, character for character; anything else (an image's description, text edited since)
 * stands for its whole range.
 */
export interface Run {
  s: number;
  n: number;
  from: number;
  to: number;
}

export interface SpeechText {
  text: string;
  /** In speech order, which is the document's. */
  runs: Run[];
}

/** A stretch of the speech text: [from, to). */
export interface Span {
  from: number;
  to: number;
}

/** The document's prose as words to say, as its `type` reads it. Each block ends in a line break, which voices take as a pause. */
export function speechText(doc: PMNode, type: SpokenType | undefined): SpeechText {
  const meaning = type?.semantics;
  let text = '';
  const runs: Run[] = [];
  const add = (said: string, from: number, to: number) => {
    if (!said) return;
    runs.push({ s: text.length, n: said.length, from, to });
    text += said;
  };
  doc.descendants((node, pos) => {
    // Code blocks, the header (its YAML), raw blocks and display maths, a file's lines: not prose.
    if (meaning?.code?.(node) || type?.header?.block?.is(node) || (type?.lines && node.type.name === type.lines.line)) return false;
    if (!node.isTextblock) return true;
    const start = text.length;
    node.forEach((child, offset) => {
      const at = pos + 1 + offset;
      if (child.isText) add(child.text ?? '', at, at + child.nodeSize);
      else if (meaning?.image?.(child)) {
        const alt = meaning.image(child)!.alt.trim();
        if (alt) {
          if (text.length > start && !/\s$/.test(text)) text += ' ';
          add(alt, at, at + child.nodeSize);
          text += ' ';
        }
      } else if (meaning?.lineBreak?.(child) || child.isLeaf) {
        // A line break, or something left out: words on either side stay apart.
        if (text.length > start && !/\s$/.test(text)) text += ' ';
      }
    });
    if (text.slice(start).trim()) text += '\n';
    else {
      // Nothing said in it (an empty paragraph, an image without a description): no trace of it.
      text = text.slice(0, start);
      while (runs.length && runs[runs.length - 1]!.s >= start) runs.pop();
    }
    return false;
  });
  return { text, runs };
}

/** The document's range a stretch of speech came from, or null where none of it did (a space between blocks). */
export function toDoc(st: SpeechText, from: number, to: number): { from: number; to: number } | null {
  let a: number | null = null;
  let b: number | null = null;
  for (const r of st.runs) {
    if (r.s + r.n <= from) continue;
    if (r.s >= to) break;
    const exact = r.to - r.from === r.n;
    const start = exact ? r.from + Math.max(0, from - r.s) : r.from;
    const end = exact ? r.from + Math.min(r.n, to - r.s) : r.to;
    if (a === null || start < a) a = start;
    if (b === null || end > b) b = end;
  }
  return a !== null && b !== null && b > a ? { from: a, to: b } : null;
}

/** Where in the speech a place in the document is: its own character, else the first said after it. */
export function toSpeech(st: SpeechText, pos: number): number {
  for (const r of st.runs) {
    if (r.to <= pos) continue;
    if (pos <= r.from) return r.s;
    return r.to - r.from === r.n ? r.s + (pos - r.from) : r.s;
  }
  return st.text.length;
}

/** The runs as the document is after an edit: each moved with it, any changed inside no longer copied text. */
export function mapRuns(st: SpeechText, mapping: Mapping): SpeechText {
  const runs: Run[] = [];
  for (const r of st.runs) {
    const from = mapping.map(r.from, 1);
    const to = Math.max(from, mapping.map(r.to, -1));
    runs.push({ ...r, from, to });
  }
  return { text: st.text, runs };
}

/** Abbreviations after which a sentence rarely ends: a break after one, before a word, is taken back. */
const NEVER_FINAL = /(?:^|[\s(])(?:e\.g\.|i\.e\.|cf\.|Cf\.|Fig\.|Figs\.|Eq\.|Eqs\.|Sec\.|Secs\.|Ch\.|Tab\.|Ref\.|Refs\.|No\.|Nos\.|Vol\.|pp\.|p\.|vs\.|resp\.|approx\.|ca\.|Dr\.|Mr\.|Mrs\.|Ms\.|Prof\.|St\.|M\.|Mme\.|trad\.|éd\.|Ibid\.|ibid\.|op\.|cit\.|Id\.|z\.\s?B\.|z\.|bzw\.|vgl\.|Vgl\.|Nr\.)\s*$/;
/** An initial: a capital and a stop after a name or another initial ("Friedrich M.", "J. M."), not after a word ("as A."). */
const INITIAL = /(?:^|\s)(?:\p{Lu}[\p{L}’'-]*|\p{Lu}\.)\s+\p{Lu}\.\s*$|^\s*\p{Lu}\.\s*$/u;
/** After "et al." a sentence may end; it is taken back only before a lowercase word, a year or a bracket. */
const ET_AL = /\bet al\.\s*$/;

/**
 * The sentences, as the system's sentence breaker finds them (Intl.Segmenter), with breaks it makes after "Mr.",
 * "e.g.", an initial or "et al." taken back (0254's spike: on 1,900 sentences of papers, 29 false breaks became 1).
 * A line break always ends one. Each is trimmed of the space around it.
 */
export function sentences(text: string, locale?: string): Span[] {
  let seg: Intl.Segmenter;
  try {
    seg = new Intl.Segmenter(locale, { granularity: 'sentence' });
  } catch {
    seg = new Intl.Segmenter(undefined, { granularity: 'sentence' });
  }
  const raw: { index: number; text: string }[] = [];
  for (const s of seg.segment(text)) {
    const prev = raw[raw.length - 1];
    if (prev && !prev.text.endsWith('\n')) {
      const before = prev.text.trimEnd();
      const next = s.segment.trimStart();
      if (NEVER_FINAL.test(before) || (INITIAL.test(before) && /^\p{Lu}/u.test(next)) || (ET_AL.test(before) && /^[\p{Ll}\d([]/u.test(next))) {
        prev.text += s.segment;
        continue;
      }
    }
    raw.push({ index: s.index, text: s.segment });
  }
  const out: Span[] = [];
  for (const r of raw) {
    const lead = r.text.length - r.text.trimStart().length;
    const body = r.text.trim();
    if (body) out.push({ from: r.index + lead, to: r.index + lead + body.length });
  }
  return out;
}

/** About how long a passage is, after the first: long enough to sound whole, short enough to be ready at once. */
const PASSAGE = 400;

/**
 * The passages a voice is asked for: sentences together, up to about PASSAGE characters, never across a block (a
 * heading is read as its own). The first from `start` is one sentence, so that the reading begins soon.
 */
export function passages(text: string, said: Span[], start = 0): Span[] {
  const out: Span[] = [];
  let cur: Span | null = null;
  for (const s of said) {
    if (s.to <= start) continue;
    const newBlock = cur !== null && text.slice(cur.to, s.from).includes('\n');
    const first = out.length === 0 && cur !== null;
    if (cur && (newBlock || first || s.to - cur.from > PASSAGE)) {
      out.push(cur);
      cur = null;
    }
    cur = cur ? { from: cur.from, to: s.to } : { from: Math.max(s.from, start), to: s.to };
  }
  if (cur) out.push(cur);
  return out;
}

/** The word at or after a place in the speech text, by the system's word breaker. */
export function wordAt(text: string, at: number, locale?: string): Span | null {
  let seg: Intl.Segmenter;
  try {
    seg = new Intl.Segmenter(locale, { granularity: 'word' });
  } catch {
    seg = new Intl.Segmenter(undefined, { granularity: 'word' });
  }
  for (const w of seg.segment(text.slice(at, at + 200))) {
    if (w.isWordLike) return { from: at + w.index, to: at + w.index + w.segment.length };
  }
  return null;
}
