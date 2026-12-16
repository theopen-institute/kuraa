// A quotation written at the cursor (0215): a short passage in quotation marks in the text, a long one a block quote
// of its own, each with its citation and locator, as Pandoc's Markdown writes them; the source's line ends made spaces.
import { describe, expect, it } from 'vitest';
import { EditorState, TextSelection } from 'prosemirror-state';
import { pandocMarkdown as md } from '../src/index.js';
import { citationText, isBlockQuote, quotedParagraphs, writeQuotation, QUOTE_WORDS } from '../src/editor/quotation.js';

/** The document `src` with the cursor just after `text` (or at its start with `before`). */
function cursorAfter(src: string, text: string): EditorState {
  const doc = md.parse(src).doc;
  let pos = -1;
  doc.descendants((node, p) => {
    if (pos < 0 && node.isText && node.text!.includes(text)) pos = p + node.text!.indexOf(text) + text.length;
  });
  if (pos < 0) throw new Error(`not found: ${text}`);
  return EditorState.create({ doc, selection: TextSelection.create(doc, pos) });
}

/** The document's text once the quotation is written. */
function quoted(state: EditorState, text: string, key: string, locator?: string): string {
  const cite = (t: string) => md.schema.nodes.citation!.create({ text: t });
  const tr = writeQuotation(state, text, key, locator, cite)!;
  return md.serialize(state.apply(tr).doc);
}

describe('a quotation', () => {
  it('keeps the source’s paragraphs, its line ends made spaces', () => {
    expect(quotedParagraphs('Tidal flats\nin  winter\n\n  are cold.\n')).toEqual(['Tidal flats in winter', 'are cold.']);
    expect(quotedParagraphs(' \n ')).toEqual([]);
  });

  it('is cited with its locator, or without one', () => {
    expect(citationText('smith2020', 'p. 12')).toBe('[@smith2020, p. 12]');
    expect(citationText('smith2020')).toBe('[@smith2020]');
  });

  it('is a block quote where it is long or of more than one paragraph', () => {
    expect(isBlockQuote(['a few words'])).toBe(false);
    expect(isBlockQuote([Array.from({ length: QUOTE_WORDS + 1 }, () => 'word').join(' ')])).toBe(true);
    expect(isBlockQuote(['one', 'two'])).toBe(true);
  });

  it('short: in the text where the cursor is, in quotation marks, its citation after it', () => {
    // Apart from the words either side: a space put where it touches them.
    const state = cursorAfter('As Smith found,so it is.\n', 'As Smith found,');
    expect(quoted(state, 'tidal flats\nin winter', 'smith2020', 'p. 12')).toBe('As Smith found, “tidal flats in winter” [@smith2020, p. 12] so it is.\n');
    // At the end of a sentence: nothing added before what follows.
    const end = cursorAfter('She wrote of\n', 'She wrote of');
    expect(quoted(end, 'the flats', 'smith2020')).toBe('She wrote of “the flats” [@smith2020]\n');
  });

  it('long: a block quote after the paragraph the cursor is in, its citation at its end', () => {
    const state = cursorAfter('Before the quote.\n\nAfter it.\n', 'Before');
    expect(quoted(state, 'The estuary fills.\n\nThe flats go under.', 'smith2020', 'p. 3'))
      .toBe('Before the quote.\n\n> The estuary fills.\n>\n> The flats go under. [@smith2020, p. 3]\n\nAfter it.\n');
  });

  it('long, in an empty paragraph: the block quote in its place', () => {
    const doc = md.parse('First.\n\n\n').doc;
    // An empty paragraph after the first, the cursor in it.
    const tr = EditorState.create({ doc }).tr.insert(doc.content.size, md.schema.nodes.paragraph!.create());
    const state = EditorState.create({ doc: tr.doc, selection: TextSelection.create(tr.doc, tr.doc.content.size - 1) });
    expect(quoted(state, 'One.\n\nTwo.', 'k')).toBe('First.\n\n> One.\n>\n> Two. [@k]\n');
  });
});
