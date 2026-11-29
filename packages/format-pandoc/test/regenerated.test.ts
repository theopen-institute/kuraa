// What the corpus does not hold (0135): constructs by name, each read, written again from the
// document (as a block is once it is edited), and compared with what Pandoc reads in the file as
// it was. Untouched, every one is written back as it stood.
import { describe, expect, it } from 'vitest';
import { pandocMarkdown as md } from '../src/index.js';
import { described } from '../src/attributes.js';
import { hasPandoc, pandocAst } from '../../../tests/format-helpers.js';

/** The document's blocks, by kind. */
const kinds = (text: string) => {
  const out: string[] = [];
  md.parse(text).doc.forEach((b) => out.push(b.type.name));
  return out;
};

const CASES: Record<string, string> = {
  'display math opened and closed on lines of LaTeX': 'Intro text.\n\n$$\\begin{aligned}\na &= b\n\\end{aligned}$$\n\nAfter.\n\n## Heading\n\nMore.\n',
  'display math with a label after its closing fence': '$$\nx = 1\n$$ {#eq:one}\n\nAfter one.\n',
  'display math so written, then a block of math as the editor writes one': '$$\\begin{aligned}\na\n\\end{aligned}$$\n\n$$\nz\n$$\n\nEnd.\n',
  'a block of math as the editor writes one': 'a\n\n$$\nx = 1\n$$\n\nb\n',
  'display math within a line, with spaces inside': 'The energy is $$ E = mc^2 $$ as known.\n',
  'display math within a line': 'So $$x^2$$ it is.\n',
  'prices beside math': 'It costs $5 and $10, where $x$ is small.\n',
  'a fence of math never closed': '$$\nunclosed\n\nmore\n',
  'a figure whose caption holds a citation, math and emphasis': '![Results from @smith2020 with $p<0.05$ and *emphasis*](fig.png){#fig:a} trailing text\n',
  'a figure whose caption holds a link and brackets': 'Before ![See [the site](https://example.org) and [@doe, p. 3]](a b.png "T") after.\n',
};

describe('constructs written again from the document', () => {
  for (const [name, text] of Object.entries(CASES)) {
    it(name, () => {
      const parsed = md.parse(text);
      // Untouched: as it stood.
      expect(md.serialize(parsed.doc, parsed)).toBe(text);
      // Written again: what it reads as is what it was, and stays so.
      const again = md.serialize(parsed.doc);
      expect(md.serialize(md.parse(again).doc)).toBe(again);
      if (hasPandoc) expect(pandocAst(again)).toEqual(pandocAst(text));
    });
  }

  it('a file that begins with a byte order mark is read as one without, and keeps the mark', () => {
    const body = '---\ntitle: T\n---\n\n```r\nx\n```\n\nSee [@smith, p. 3] and [text]{.cls}.\n\n## Head {#id}\n\n::: note\nIn a div.\n:::\n\n![alt](a.png)\n';
    const plain = md.parse(body);
    const marked = md.parse(`\uFEFF${body}`);
    expect(marked.doc.eq(plain.doc)).toBe(true);
    expect(marked.doc.child(1).attrs.info).toBe('r');
    // Untouched, as it stood; with its first block written again, still marked.
    expect(md.serialize(marked.doc, marked)).toBe(`\uFEFF${body}`);
    const edited = md.parse(body.replace('title: T', 'title: Other')).doc;
    expect(md.serialize(edited, marked)).toBe(`\uFEFF${body.replace('title: T', 'title: Other')}`);
    // What it refers to is found where it is, for a move to follow.
    const ref = md.references!(`\uFEFF${body}`).find((r) => r.target === 'a.png')!;
    expect(`\uFEFF${body}`.slice(ref.from, ref.to)).toBe('a.png');
  });

  it('a figure keeps its caption as written until it is described anew', () => {
    const text = '![Results from @smith2020 with $p<0.05$ and *emphasis*](fig.png){#fig:a}\n';
    const image = md.parse(text).doc.firstChild!.firstChild!;
    expect(image.attrs.alt).toBe('Results from @smith2020 with p<0.05 and emphasis');
    const paragraph = (attrs: Record<string, unknown>) => md.schema.node('doc', null, [md.schema.node('paragraph', null, [image.type.create(attrs)])]);
    expect(md.serialize(paragraph(image.attrs))).toBe(text);
    // Described anew in the image's dialog: the words given are the caption, as text.
    expect(md.serialize(paragraph(described(image.attrs, 'A *new* caption')))).toBe('![A \\*new\\* caption](fig.png){#fig:a}\n');
    // Saved as it was: nothing changes.
    expect(md.serialize(paragraph(described(image.attrs, String(image.attrs.alt))))).toBe(text);
  });

  it('math that is not a block of its own does not take in what follows it', () => {
    expect(kinds(CASES['display math opened and closed on lines of LaTeX']!)).toEqual(['paragraph', 'paragraph', 'paragraph', 'heading', 'paragraph']);
    expect(kinds(CASES['display math with a label after its closing fence']!)).toEqual(['paragraph', 'paragraph']);
    expect(kinds(CASES['display math so written, then a block of math as the editor writes one']!)).toEqual(['paragraph', 'math_display', 'paragraph']);
    expect(kinds(CASES['a block of math as the editor writes one']!)).toEqual(['paragraph', 'math_display', 'paragraph']);
  });
});
