// A quotation written where the cursor is (docs/decisions/0215-quoting-a-pdf.md): words quoted from a source, with
// their citation and its locator, as Pandoc's Markdown writes one. A short passage in quotation marks in the text,
// "“tidal flats in winter” [@smith2020, p. 12]"; a long one (more than one paragraph, or more than QUOTE_WORDS words)
// a block quote of its own, its citation at its end. The words as the source had them, its line ends (where its
// lines were laid out, not where its sentences end) made spaces, its paragraphs kept.
import type { Node as PMNode, Schema } from 'prosemirror-model';
import type { EditorState, Transaction } from 'prosemirror-state';
import { citeKey } from '../citations.js';

/** More words than this, and a quotation is a block quote of its own. */
export const QUOTE_WORDS = 40;

/** The words, as paragraphs: blank lines between them; within each, line ends and runs of spaces one space. */
export function quotedParagraphs(text: string): string[] {
  return text
    .split(/\n[ \t]*\n/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

/** A citation's text: `[@key, p. 12]`, or `[@key]` with no locator. */
export const citationText = (key: string, locator?: string) => `[${citeKey(key)}${locator?.trim() ? `, ${locator.trim()}` : ''}]`;

/** Whether a quotation is a block quote of its own: more than one paragraph, or more than QUOTE_WORDS words. */
export function isBlockQuote(paragraphs: string[]): boolean {
  return paragraphs.length > 1 || (paragraphs[0] ?? '').split(' ').filter(Boolean).length > QUOTE_WORDS;
}

/**
 * The quotation written at the selection (in place of what is selected): in the text, or, as a block quote, in place
 * of the paragraph the cursor is in where that is empty, else after the block it is in. Null where there are no words.
 * `cite` makes the citation's node from its text (the format's own). The selection is put just after it.
 */
export function writeQuotation(state: EditorState, text: string, key: string, locator: string | undefined, cite: (text: string) => PMNode): Transaction | null {
  const paragraphs = quotedParagraphs(text);
  if (!paragraphs.length) return null;
  const schema: Schema = state.schema;
  const citation = cite(citationText(key, locator));
  const tr = state.tr;
  const { $from, from, to } = state.selection;
  if (!isBlockQuote(paragraphs)) {
    const marks = $from.marks();
    // Apart from the words either side, where they touch it.
    const before = state.doc.textBetween(Math.max($from.start(), from - 1), from);
    const after = state.doc.textBetween(to, Math.min(state.selection.$to.end(), to + 1));
    const words = schema.text(`${before && !/[\s([“‘"']/.test(before) ? ' ' : ''}“${paragraphs[0]}” `, marks);
    const nodes = [words, citation];
    if (after && !/[\s.,;:!?)\]”’]/.test(after)) nodes.push(schema.text(' ', marks));
    tr.replaceWith(from, to, nodes);
    return tr;
  }
  const paragraph = schema.nodes.paragraph!;
  const quote = schema.nodes.blockquote!;
  const last = paragraphs.length - 1;
  const block = quote.create(null, paragraphs.map((p, i) => paragraph.create(null, i === last ? [schema.text(`${p} `), citation] : schema.text(p))));
  const empty = $from.parent.type === paragraph && $from.parent.content.size === 0;
  if (empty) {
    tr.replaceWith($from.before(), $from.after(), block);
  } else {
    const after = $from.depth > 0 ? $from.after(1) : to;
    tr.insert(after, block);
  }
  return tr;
}
