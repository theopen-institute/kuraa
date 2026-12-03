// Text as a reader sees it (0181, 0216): a document's source with its markup left out and its typography plain, each
// character with where it is in the source. A passage a reader marks on what was rendered (a device's highlight, a
// comment's words) is found in it, and taken back to the source. The core's Word comments and the Devices feature's
// marks both read text so. `readableOf` reads a document of any type by the type's own parse (0298); `readable` reads
// Pandoc's Markdown by its syntax, for what is Markdown whatever the type (a render's source, a passage of one).
import type { DocumentType } from './index.js';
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
 * its blocks' text in order, its header left out (`outline.header`), typography plain, each character with where it is
 * in the source (`sourceMapOf`). A space between blocks, and for an inline node that is not text (a line break, an
 * image, a citation drawn as one: what it shows is not the document's text). Never throws: a type's parse never does.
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
    if (type.outline?.header?.(block)) return;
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

/** A highlight's text as a reader sees it: as `readable`, with a word broken over a line by a hyphen joined again. */
export function readableQuote(text: string): string {
  return readable(text, false).text.replace(/(\p{L})- (\p{Ll})/gu, '$1$2').trim();
}
