// Pandoc's ordered list markers that CommonMark has none of (0522): `a)`, `(ii)`, `#.`, `B.  `, read as the lists Pandoc
// reads, written back as they were; a paragraph's line starting so escaped, so the editor and Pandoc agree.
import { describe, expect, it } from 'vitest';
import type { Node as PMNode } from 'prosemirror-model';
import { pandocMarkdown as md } from '../src/index.js';
import { escapeListMarker, listMarker, orderedMarker } from '../src/listMarkers.js';
import { hasPandoc, pandocAst } from '../../../dev/tests/format-helpers.js';

const blocks = (text: string) => {
  const out: PMNode[] = [];
  md.parse(text).doc.forEach((b) => out.push(b));
  return out;
};
/** Written afresh, as an edited block is. */
const fresh = (text: string) => md.serialize(md.parse(text).doc);

describe('a marker as Pandoc reads one', () => {
  it('letters, Roman numerals, a number in parentheses and #', () => {
    expect(listMarker('a) x')).toMatchObject({ style: 'lower-alpha', delim: ')', start: 1 });
    expect(listMarker('(c) x')).toMatchObject({ style: 'lower-alpha', delim: '()', start: 3 });
    expect(listMarker('i. x')).toMatchObject({ style: 'lower-roman', delim: '.', start: 1 });
    expect(listMarker('iv) x')).toMatchObject({ style: 'lower-roman', start: 4 });
    expect(listMarker('II. x')).toMatchObject({ style: 'upper-roman', start: 2 });
    expect(listMarker('v. Smith')).toMatchObject({ style: 'lower-alpha', start: 22 });
    expect(listMarker('A.  x')).toMatchObject({ style: 'upper-alpha', start: 1 });
    expect(listMarker('#. x')).toMatchObject({ style: 'default', delim: '.', start: 1 });
    expect(listMarker('(12) x')).toMatchObject({ style: 'decimal', delim: '()', start: 12 });
    expect(listMarker('a.')).toMatchObject({ start: 1 });
  });

  it('none where Pandoc reads text: a capital and a period before one space, two letters, no space after', () => {
    for (const text of ['B. Russell', 'I. Introduction', 'ab) x', 'iiv) x', 'e.g. this', 'i.e. that', 'a)b', '(a. x', '(#) x']) expect(listMarker(text), text).toBeNull();
  });

  it('written as its style numbers it, letters starting again past z, a capital and a period with two spaces', () => {
    expect(orderedMarker('lower-alpha', ')', 3)).toBe('c) ');
    expect(orderedMarker('lower-alpha', '.', 27)).toBe('a. ');
    expect(orderedMarker('upper-alpha', '.', 2)).toBe('B.  ');
    expect(orderedMarker('lower-roman', '()', 14)).toBe('(xiv) ');
    expect(orderedMarker('upper-roman', '.', 1)).toBe('I.  ');
    expect(orderedMarker('default', '.', 5)).toBe('#. ');
    expect(orderedMarker('decimal', '()', 3)).toBe('(3) ');
  });

  it('escaped so it stays text', () => {
    expect(escapeListMarker('a) first option')).toBe('a\\) first option');
    expect(escapeListMarker('(a) first')).toBe('\\(a) first');
    expect(escapeListMarker('iv. four')).toBe('iv\\. four');
    expect(escapeListMarker('#. one')).toBe('\\#. one');
    expect(escapeListMarker('B. Russell')).toBeNull();
    expect(escapeListMarker('1. decimal, escaped by the caller')).toBeNull();
  });
});

describe('fancy lists in the editor', () => {
  it('a paragraph typed as `a) first option` in a file is the list Pandoc reads', () => {
    const [list] = blocks('a) first option\nb) second\n');
    expect(list!.type.name).toBe('ordered_list');
    expect(list!.attrs).toMatchObject({ style: 'lower-alpha', delim: ')', order: 1 });
    expect(list!.childCount).toBe(2);
    expect(list!.firstChild!.textContent).toBe('first option');
  });

  it('each style, its delimiter and first number kept, and written back as it was', () => {
    for (const [text, attrs] of [
      ['(a) one\n(b) two\n', { style: 'lower-alpha', delim: '()', order: 1 }],
      ['c) three\nd) four\n', { style: 'lower-alpha', delim: ')', order: 3 }],
      ['i. one\nii. two\n', { style: 'lower-roman', delim: '.', order: 1 }],
      ['(iv) four\n(v) five\n', { style: 'lower-roman', delim: '()', order: 4 }],
      ['A.  one\nB.  two\n', { style: 'upper-alpha', delim: '.', order: 1 }],
      ['II. two\nIII. three\n', { style: 'upper-roman', delim: '.', order: 2 }],
      ['#. one\n#. two\n', { style: 'default', delim: '.', order: 1 }],
      ['(1) one\n(2) two\n', { style: 'decimal', delim: '()', order: 1 }],
      ['1) one\n2) two\n', { style: 'decimal', delim: ')', order: 1 }],
    ] as const) {
      const [list] = blocks(text);
      expect(list!.type.name, text).toBe('ordered_list');
      expect(list!.attrs, text).toMatchObject(attrs);
      expect(list!.childCount, text).toBe(2);
      expect(fresh(text), text).toBe(text);
    }
  });

  it('within a numbered item, as Pandoc reads one without a blank line; in a quote; loose, an item of two paragraphs', () => {
    const [outer] = blocks('1. Prepare.\n   a) Check.\n   b) Lay out.\n2. Greet.\n');
    expect(outer!.childCount).toBe(2);
    const inner = outer!.firstChild!.lastChild!;
    expect(inner.type.name).toBe('ordered_list');
    expect(inner.attrs.style).toBe('lower-alpha');
    const [quote] = blocks('> a) one\n> b) two\n');
    expect(quote!.firstChild!.type.name).toBe('ordered_list');
    const [loose] = blocks('a) one\n\n    more\n\nb) two\n');
    expect(loose!.type.name).toBe('ordered_list');
    expect(loose!.childCount).toBe(2);
    expect(loose!.firstChild!.childCount).toBe(2);
    expect(loose!.attrs.tight).toBe(false);
  });

  it('text where Pandoc reads text: under a line of a paragraph, a capital and one space, an escaped marker', () => {
    const [p] = blocks('Russell wrote, and his\na) was no list.\n');
    expect(p!.type.name).toBe('paragraph');
    expect(p!.textContent).toBe('Russell wrote, and his\na) was no list.');
    expect(blocks('B. Russell wrote.\n')[0]!.type.name).toBe('paragraph');
    const [escaped] = blocks('a\\) a paragraph.\n');
    expect(escaped!.type.name).toBe('paragraph');
    expect(escaped!.textContent).toBe('a) a paragraph.');
    // In code, a marker is the code's.
    expect(blocks('```\na) x\n```\n')[0]!.textContent).toBe('a) x');
  });

  it('a paragraph the editor shows starting `a) ` is written escaped, so it stays one to Pandoc and on reading again', () => {
    const schema = md.schema;
    for (const line of ['a) first option', '(a) first', 'iv. four', '#. one', 'A.  two spaces']) {
      const doc = schema.topNodeType.create(null, [schema.nodes.paragraph!.create(null, schema.text(line))]);
      const written = md.serialize(doc);
      expect(written).not.toBe(`${line}\n`);
      const back = md.parse(written).doc;
      expect(back.firstChild!.type.name, written).toBe('paragraph');
      expect(back.firstChild!.textContent).toBe(line);
    }
  });

  it('a lettered list longer than the alphabet written so it reads back the same', () => {
    const items = Array.from({ length: 28 }, (_, i) => `${String.fromCharCode(97 + (i % 26))}) item ${i + 1}`).join('\n');
    const [list] = blocks(`${items}\n`);
    expect(list!.childCount).toBe(28);
    expect(fresh(`${items}\n`)).toBe(`${items}\n`);
  });

  it.skipIf(!hasPandoc)('as Pandoc reads it: each written afresh means to Pandoc what the file did', () => {
    for (const text of [
      'a) first option\n',
      '(a) one\n(b) two\n',
      'c) three\n\nd) four\n',
      'iv. four\nv. five\n',
      'A.  one\nB.  two\n',
      '#. one\n#. two\n',
      '(1) one\n',
      '1. Prepare.\n   a) Check.\n   b) Lay out.\n2. Greet.\n',
      'Russell wrote, and his\na) was no list.\n',
      'B. Russell wrote.\n',
      '> a) one\n> b) two\n',
    ]) expect(pandocAst(fresh(text)), text).toEqual(pandocAst(text));
  });
});
