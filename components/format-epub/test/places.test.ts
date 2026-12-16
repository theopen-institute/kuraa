// Places in a book (0693): its text as drawn, chapter after chapter; what of it is read aloud; and the way from a place
// in the text to a point of a chapter and back, whatever white space the chapter's markup has.
import { describe, expect, it } from 'vitest';
import { DOMParser } from 'linkedom';
import { bookText, chapterAt, chapterText, offsetAt, pointAt, speechOf } from '../src/view/places.js';

const XHTML = (body: string) =>
  `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>T</title><style>p { color: red }</style></head><body>${body}</body></html>`;
// As XML, as a chapter of XHTML is (linkedom's types know no `application/xhtml+xml`, which it parses as XML).
const parse = (body: string) => new DOMParser().parseFromString(XHTML(body), 'text/xml') as unknown as Document;

describe('a chapter as drawn', () => {
  it('runs white space together, ends each block with a line, and leaves out what is never drawn', () => {
    const doc = parse(`
      <h1>  The   Outward
        Passage </h1>
      <script>var x = 1;</script>
      <p>First <em>light</em>,<br/>then   the sea.</p>
      <div hidden="">Not shown.</div><p style="display: none">Nor this.</p>
      <ul><li>One</li><li>Two</li></ul>`);
    expect(chapterText(doc, 0).text).toBe('The Outward Passage\nFirst light,\nthen the sea.\nOne\nTwo\n');
  });

  it('says where each character is in the chapter, and back again', () => {
    const doc = parse('<p>  Hello,\n   <b>wide</b>   world.  </p><p>Again.</p>');
    const c = chapterText(doc, 100);
    expect(c.text).toBe('Hello, wide world.\nAgain.\n');
    const text = (n: Node) => (n as Text).data;
    // Every character of the text found in the chapter, and found again from there.
    for (let i = 0; i < c.text.length; i++) {
      if (c.text[i] === '\n') continue;
      const p = pointAt(c.pieces, 100 + i, 'start')!;
      const q = pointAt(c.pieces, 100 + i + 1, 'end')!;
      expect(p.node).toBe(q.node);
      const said = text(p.node).slice(p.o, q.o);
      expect(c.text[i] === ' ' ? said.trim() : said).toBe(c.text[i] === ' ' ? '' : c.text[i]);
      expect(offsetAt(c.pieces, p.node, p.o)).toBe(100 + i);
    }
    // A point in white space run away before a word is the word's start; a point in an element, its next text's.
    const first = doc.querySelector('p')!.firstChild!;
    expect(offsetAt(c.pieces, first, 1)).toBe(100);
    expect(offsetAt(c.pieces, doc.querySelector('b')!, 0)).toBe(100 + 'Hello, '.length);
    expect(offsetAt(c.pieces, doc.querySelectorAll('p')[1]!, 0)).toBe(100 + 'Hello, wide world.\n'.length);
  });

  it('marks notes, their calls, page breaks, tables and captions as not read aloud', () => {
    const doc = parse(`<p>The tide<a epub:type="noteref" href="#n1">1</a> came in<sup>2</sup>.</p>
      <span epub:type="pagebreak" title="12">12</span>
      <table><tr><td>A</td><td>B</td></tr></table>
      <figure><img alt="x"/><figcaption>Figure 1. Boats.</figcaption></figure>
      <p>By evening, quiet.</p>
      <aside epub:type="footnote" id="n1"><p>A note.</p></aside>`);
    const c = chapterText(doc, 0);
    expect(c.text).toBe('The tide1 came in2.\n12\nA\nB\nFigure 1. Boats.\nBy evening, quiet.\nA note.\n');
    expect(speechOf({ text: c.text, unsaid: c.unsaid }).text).toBe('The tide came in.\nBy evening, quiet.\n');
  });
});

describe('a book', () => {
  const chapter = (body: string, linear = true) => ({ load: async () => parse(body), linear });

  it("is its chapters' text, one after another, each where it starts", async () => {
    const book = await bookText([chapter('<p>One.</p>'), chapter(''), chapter('<p>Two.</p><p>Three.</p>'), { load: () => Promise.reject(new Error('gone')), linear: true }]);
    expect(book.text).toBe('One.\nTwo.\nThree.\n');
    expect(book.chapters).toEqual([
      { start: 0, end: 5 },
      { start: 5, end: 5 },
      { start: 5, end: 17 },
      { start: 17, end: 17 },
    ]);
    expect(chapterAt(book.chapters, 0)).toBe(0);
    expect(chapterAt(book.chapters, 5)).toBe(2);
    expect(chapterAt(book.chapters, 16)).toBe(2);
    // At the book's end: the last chapter with text.
    expect(chapterAt(book.chapters, 17)).toBe(2);
  });

  it('reads aloud only what is in its reading order, each stretch said where it is in the text', async () => {
    const book = await bookText([chapter('<p>Begin.</p>'), chapter('<p>A note apart.</p>', false), chapter('<p>End<sup>3</sup>.</p>')]);
    expect(book.text).toBe('Begin.\nA note apart.\nEnd3.\n');
    const speech = speechOf(book);
    expect(speech.text).toBe('Begin.\nEnd.\n');
    for (const r of speech.runs) expect(speech.text.slice(r.s, r.s + r.n)).toBe(book.text.slice(r.from, r.to));
  });
});
