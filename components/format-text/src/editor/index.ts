// What the text type does in the page: the languages it highlights files in that the client has none of (0298: the
// client's own until then), its page half's `languages` (0428 §1), for any surface. Its files are laid out and
// highlighted by the editor (the type's `lines`); it has no editor module.
import type { HighlightLanguage } from '@kuraa-writer/format-kit';

// BibTeX has no CodeMirror mode. Entries are `@type{key, field = {value} # "value", …}`;
// text outside entries is ignored by BibTeX, so it shows as a comment.
interface BibState { depth: number; quote: boolean; key: boolean }
const bibtex: HighlightLanguage<BibState> = {
  aliases: ['bib'],
  startState: () => ({ depth: 0, quote: false, key: false }),
  token(stream, s) {
    if (s.quote || s.depth > 1) {
      while (!stream.eol()) {
        const ch = stream.next();
        if (ch === '\\') stream.next();
        else if (ch === '{') s.depth++;
        else if (ch === '}') {
          s.depth--;
          if (s.depth <= 1 && !s.quote) {
            s.depth = Math.max(s.depth, 1);
            return 'string';
          }
        } else if (ch === '"' && s.quote && s.depth === 1) {
          s.quote = false;
          return 'string';
        }
      }
      return 'string';
    }
    if (stream.eatSpace()) return null;
    if (s.depth === 0) {
      if (stream.match(/^@[A-Za-z]+/)) return 'keyword';
      if (stream.match(/^[{(]/)) {
        s.depth = 1;
        s.key = true;
        return 'bracket';
      }
      stream.skipToEnd();
      return 'comment';
    }
    if (s.key) {
      s.key = false;
      if (stream.match(/^[^,\s})=]+(?=\s*,)/)) return 'def';
    }
    if (stream.match(/^%.*/)) return 'comment';
    if (stream.match(/^[A-Za-z][\w:.+-]*(?=\s*=)/)) return 'property';
    if (stream.match(/^\d+/)) return 'number';
    if (stream.eat('"')) {
      s.quote = true;
      return 'string';
    }
    if (stream.eat('{')) {
      s.depth = 2;
      return 'string';
    }
    if (stream.match(/^[})]/)) {
      s.depth = 0;
      return 'bracket';
    }
    if (stream.match(/^[=#,]/)) return 'operator';
    if (stream.match(/^[A-Za-z][\w-]*/)) return 'atom';
    stream.next();
    return null;
  },
};

/** The languages it gives, by name. */
export const textLanguages: { [name: string]: HighlightLanguage } = { bibtex: bibtex as HighlightLanguage };
