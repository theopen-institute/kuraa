// The start of a document as a reader reads it, for the line under its row in a set's list: its type's own reading
// of the text (`parse`, the editor's), so that every mark the format knows (emphasis, lists at any depth, rules,
// breaks, escapes, tables, divs) is a mark, not words. A type's `prose` keeps those marks, as counting words wants.
// What is not prose is as the type reads its nodes (0428 §3: `semantics.code`, `note`, `image`, `lineBreak`), and its
// header stepped over as the type does (§2: `header.body`). An image is read by its description, as read aloud does, and
// counted, so the list can say in words that the document has pictures: a document holding only an image is not a
// document with nothing in it.
import type { DocumentType } from '@kuraa-writer/feature-kit';

/** A node, as the type's `semantics` takes it. */
type ImageNode = Parameters<NonNullable<NonNullable<DocumentType['semantics']>['image']>>[0];

/** How much of a document's text past its header is read for its start: more than a list shows, in blocks. */
const READ = 4000;

/**
 * The start of a document's text after its header that is read: READ characters, on to where that block ends (a blank
 * line) if it does soon, so a long document is not read whole for a line of it.
 */
function startOf(body: string): string {
  if (body.length <= READ) return body;
  const end = body.indexOf('\n\n', READ);
  return body.slice(0, end >= 0 && end < READ + READ ? end : READ + READ);
}

/** The type a document's start is read by: one that reads its nodes and steps over its header. */
export type StartType = Pick<DocumentType, 'parse' | 'prose' | 'semantics' | 'header'>;

/** Whether a type's documents' start is read by their nodes (`readerStart`), not their prose alone. */
export const readsStart = (type: StartType): boolean => !!type.semantics && !!type.header?.body;

/** The start of a document: its words, and how many images there are where they were read. */
export interface Start {
  words: string;
  images: number;
}

/**
 * A document's words as a reader reads them, in order, one space between each; up to `chars` of them and an ellipsis.
 * And the images in the part of it read (READ), those with a description read by it too.
 */
export function readerStart(type: StartType, text: string, chars: number): Start {
  let words: string;
  let images = 0;
  const meaning = type.semantics;
  try {
    const parts: string[] = [];
    const body = type.header?.body ? type.header.body(text) : text;
    const image = (node: ImageNode): string | null => {
      const img = meaning?.image?.(node);
      if (!img) return null;
      images++;
      return ` ${img.alt.trim()} `;
    };
    type.parse(startOf(body)).doc.descendants((node) => {
      // Code is not prose; notes are read where they are called for, not as the document's start.
      if (meaning?.code?.(node) || meaning?.note?.(node)?.part === 'text' || type.header?.block?.is(node)) return false;
      const own = image(node);
      if (own !== null) {
        parts.push(own);
        return false;
      }
      if (!node.isTextblock) return true;
      parts.push(node.textBetween(0, node.content.size, ' ', (leaf) => image(leaf) ?? (meaning?.lineBreak?.(leaf) ? ' ' : '')));
      return false;
    });
    words = parts.join(' ');
  } catch {
    words = type.prose?.(text) ?? '';
    images = 0;
  }
  return { words: shorten(words, chars), images };
}

/** Words on one line, one space between each: up to `chars` of them, ending at a word, and an ellipsis. */
export function shorten(words: string, chars: number): string {
  const line = words.replace(/\s+/g, ' ').trim();
  return line.length > chars ? `${line.slice(0, chars).replace(/\s+\S*$/, '')}…` : line;
}
