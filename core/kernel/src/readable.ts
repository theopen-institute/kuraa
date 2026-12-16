// Text as a reader sees it (0181, 0216): a document's source with its markup left out and its typography plain, each
// character with where it is in the source. A passage a reader marks on what was rendered (a device's highlight, a
// comment's words) is found in it, and taken back to the source. The core's Word comments and the Devices feature's
// marks both read text so. `readableOf` reads a document of any type by the type's own parse (0298); `readable` reads
// Pandoc's Markdown by its syntax, for what is Markdown whatever the type (a render's source, a passage of one).
import type { DocumentType } from './index.js';
import search from 'approx-string-match';
import { sourceMapOf } from './sourcemap.js';

/** One character as a reader sees it: curly quotes straight, dashes one dash, ligatures and the like taken apart. */
function plain(ch: string): string {
  if (/[‘’‚‛′]/.test(ch)) return "'";
  if (/[“”„‟″]/.test(ch)) return '"';
  if (/[‐‑‒–—―−]/.test(ch)) return '-';
  if (/\s/.test(ch)) return ' ';
  return ch.normalize('NFKC');
}

/**
 * Text as a reader sees it, with where each of its characters is in what it was read from: whitespace one space,
 * typography plain. For a Markdown source, its markup is left out: the header, emphasis and code marks, heading,
 * quote and list marks at the start of a line, footnote marks, a link's address, escapes.
 * @since feature-kit 5.0
 */
export function readable(source: string, markdown = true): { text: string; at: number[] } {
  let text = '';
  const at: number[] = [];
  const push = (s: string, i: number) => {
    for (const c of s) {
      if (c === ' ' && (text === '' || text.endsWith(' '))) continue;
      text += c;
      // One for each UTF-16 unit, as the text is searched by them.
      for (let k = 0; k < c.length; k++) at.push(i);
    }
  };
  let i = 0;
  // A header (YAML, at the very top): not part of what is read.
  if (markdown) {
    const header = /^---\r?\n[\s\S]*?\r?\n(---|\.\.\.)\r?\n/.exec(source);
    if (header) i = header[0].length;
  }
  let lineStart = true;
  while (i < source.length) {
    const rest = source.slice(i);
    if (markdown) {
      if (lineStart) {
        const lead = /^[ \t]*(#{1,6}[ \t]+|>[ \t]?|[-*+][ \t]+|\d+[.)][ \t]+|\[\^[^\]\s]+\]:[ \t]*)/.exec(rest);
        if (lead) {
          i += lead[0].length;
          lineStart = false;
          continue;
        }
      }
      const note = /^\[\^[^\]\s]+\]/.exec(rest);
      if (note) {
        i += note[0].length;
        continue;
      }
      const link = /^\]\([^)\s]*(?:\s+"[^"]*")?\)/.exec(rest);
      if (link) {
        i += link[0].length;
        continue;
      }
      const ch = source[i]!;
      if (ch === '\\' && i + 1 < source.length && /[\\`*_{}[\]()#+\-.!>~"'|]/.test(source[i + 1]!)) {
        push(plain(source[i + 1]!), i + 1);
        i += 2;
        continue;
      }
      if (ch === '*' || ch === '_' || ch === '`' || ch === '[' || (ch === '!' && source[i + 1] === '[')) {
        i++;
        continue;
      }
      if (rest.startsWith('---') || rest.startsWith('--')) {
        const n = rest.startsWith('---') ? 3 : 2;
        push('-', i);
        i += n;
        continue;
      }
    }
    const ch = String.fromCodePoint(source.codePointAt(i)!);
    push(plain(ch), i);
    lineStart = ch === '\n';
    i += ch.length;
  }
  return { text, at };
}

/**
 * A document's text as a reader sees it, read by its type (0298; Markdown's syntax, whatever the type, until then):
 * its blocks' text in order, its header left out (`header.block`, 0428 §2), typography plain, each character with where it is
 * in the source (`sourceMapOf`). A space between blocks, and for an inline node that is not text (a line break, an
 * image, a citation drawn as one: what it shows is not the document's text). Never throws: a type's parse never does.
 * @since feature-kit 5.0
 */
export function readableOf(type: DocumentType, source: string): { text: string; at: number[] } {
  const parsed = type.parse(source);
  const map = sourceMapOf(type, parsed.doc, parsed);
  let text = '';
  const at: number[] = [];
  const space = (i: number) => {
    if (text === '' || text.endsWith(' ')) return;
    text += ' ';
    at.push(i);
  };
  parsed.doc.forEach((block, offset) => {
    if (type.header?.block?.is(block)) return;
    space(map.toText(offset));
    block.descendants((node, pos) => {
      const start = offset + 1 + pos;
      if (node.isText) {
        const t = node.text ?? '';
        for (let k = 0; k < t.length;) {
          const ch = String.fromCodePoint(t.codePointAt(k)!);
          const i = map.toText(start + k);
          const p = plain(ch);
          if (p === ' ') space(i);
          else {
            text += p;
            for (let u = 0; u < p.length; u++) at.push(i);
          }
          k += ch.length;
        }
      } else if (node.isTextblock || (node.isLeaf && node.isInline)) space(map.toText(start));
      return true;
    });
  });
  if (text.endsWith(' ')) {
    text = text.slice(0, -1);
    at.pop();
  }
  return { text, at };
}

/** A highlight's text as a reader sees it: as `readable`, with a word broken over a line by a hyphen joined again. @since feature-kit 5.0 */
export function readableQuote(text: string): string {
  return readable(text, false).text.replace(/(\p{L})- (\p{Ll})/gu, '$1$2').trim();
}

/** A passage found in a text: where it starts and ends, and how many of its characters were wrong (none: exactly). @since feature-kit 5.0 */
export interface FoundQuote {
  start: number;
  end: number;
  errors: number;
}

/**
 * Where a quoted passage is in a text, both read as a reader sees them (`readable`, `readableQuote`): exactly, the
 * occurrence its prefix and suffix agree with best (the first, where neither is given); else, for a quote of 12
 * characters or more, approximately (approx-string-match, as Hypothesis finds passages: at most one character in
 * eight wrong), the fewest errors, then the nearest the start. Null where it is not there. The one way a passage is
 * found, for a device's highlight in a source, a comment's words in a render, a source's words in a PDF.
 * @since feature-kit 5.0
 */
export function findQuote(text: string, quote: string, context: { prefix?: string; suffix?: string } = {}): FoundQuote | null {
  if (!quote) return null;
  const prefix = context.prefix ?? '';
  const suffix = context.suffix ?? '';
  let best: { start: number; score: number } | null = null;
  for (let s = text.indexOf(quote); s >= 0; s = text.indexOf(quote, s + 1)) {
    // How much of its prefix (backwards from it) and its suffix agree.
    let score = 0;
    const before = text.slice(Math.max(0, s - prefix.length), s);
    const after = text.slice(s + quote.length, s + quote.length + suffix.length);
    while (score < before.length && before[before.length - 1 - score] === prefix[prefix.length - 1 - score]) score++;
    for (let k = 0; k < after.length && after[k] === suffix[k]; k++) score++;
    if (!best || score > best.score) best = { start: s, score };
    if (!prefix && !suffix) break;
  }
  if (best) return { start: best.start, end: best.start + quote.length, errors: 0 };
  if (quote.length < 12) return null;
  const found = search(text, quote, Math.floor(quote.length / 8));
  if (!found.length) return null;
  const b = found.reduce((a, x) => (x.errors < a.errors || (x.errors === a.errors && x.start < a.start) ? x : a));
  return { start: b.start, end: b.end, errors: b.errors };
}
