// Text as a reader sees it (0181, 0216): a document's source with its markup left out and its typography plain, each
// character with where it is in the source. A passage a reader marks on what was rendered (a device's highlight, a
// comment's words) is found in it, and taken back to the source. The core's Word comments and the Devices feature's
// marks both read text so.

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

/** A highlight's text as a reader sees it: as `readable`, with a word broken over a line by a hyphen joined again. */
export function readableQuote(text: string): string {
  return readable(text, false).text.replace(/(\p{L})- (\p{Ll})/gu, '$1$2').trim();
}
