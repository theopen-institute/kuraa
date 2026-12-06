// The start of a document as a reader reads it, for the line under its row in a set's list: its type's own reading
// of the text (`parse`, the editor's), so that every mark the format knows (emphasis, lists at any depth, rules,
// breaks, escapes, tables, divs) is a mark, not words. A type's `prose` keeps those marks, as counting words wants.
import type { DocumentType } from '@kuraa-writer/kernel';

const HEADER = /^\uFEFF?---[ \t]*\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/;
/** How much of a Markdown document's text past its header is read for its start: more than a list shows, in blocks. */
const READ = 4000;

/**
 * The start of a Markdown document's text that is read: its header and READ characters past it, on to where that
 * block ends (a blank line) if it does soon, so a long document is not read whole for a line of it.
 */
function startOf(text: string): string {
  const read = (HEADER.exec(text)?.[0].length ?? 0) + READ;
  if (text.length <= read) return text;
  const end = text.indexOf('\n\n', read);
  return text.slice(0, end >= 0 && end < read + READ ? end : read + READ);
}

/** A Markdown document's words as a reader reads them, in order, one space between each; up to `chars` of them and an ellipsis. */
export function readerStart(type: Pick<DocumentType, 'parse' | 'prose' | 'markdown'>, text: string, chars: number): string {
  let words: string;
  try {
    const parts: string[] = [];
    type.parse(startOf(text)).doc.descendants((node) => {
      // Notes are read where they are called for, not as the document's start.
      if (node.type.spec.code || node.type.name === 'footnote_def') return false;
      if (!node.isTextblock) return true;
      parts.push(node.textBetween(0, node.content.size, ' ', (leaf) => (leaf.type.name === 'hard_break' ? ' ' : '')));
      return false;
    });
    words = parts.join(' ');
  } catch {
    words = type.prose?.(text) ?? '';
  }
  return shorten(words, chars);
}

/** Words on one line, one space between each: up to `chars` of them, ending at a word, and an ellipsis. */
export function shorten(words: string, chars: number): string {
  const line = words.replace(/\s+/g, ' ').trim();
  return line.length > chars ? `${line.slice(0, chars).replace(/\s+\S*$/, '')}…` : line;
}
