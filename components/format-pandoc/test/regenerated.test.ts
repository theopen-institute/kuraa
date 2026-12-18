// What the corpus does not hold (0136): constructs by name, each read, written again from the
// document (as a block is once it is edited), and compared with what Pandoc reads in the file as
// it was. Untouched, every one is written back as it stood.
import { describe, expect, it } from 'vitest';
import type { Node as PMNode } from 'prosemirror-model';
import { pandocMarkdown as md } from '../src/index.js';
import { described } from '../src/attributes.js';
import { hasPandoc, normalise, pandocAst } from '../../../dev/tests/format-helpers.js';

/**
 * Time enough to read a long file once, on a busy computer too (KURAA_TEST_SLOW=2 on CI: twice as long). What is read in
 * time that grows as its square takes far longer than this either way, so the tests keep their meaning.
 */
const LINEAR_MS = 10_000 * (Number(process.env.KURAA_TEST_SLOW ?? 1) || 1);

/** The document's blocks, by kind. */
const kinds = (text: string) => {
  const out: string[] = [];
  md.parse(text).doc.forEach((b) => out.push(b.type.name));
  return out;
};

const s = md.schema;
/** Blocks as a document, written; what is written reads as Pandoc reads it, and is written the same again. */
const written = (...blocks: PMNode[]) => {
  const text = md.serialize(s.node('doc', null, blocks));
  expect(md.serialize(md.parse(text).doc)).toBe(text);
  return text;
};

const CASES: Record<string, string> = {
  'display math opened and closed on lines of LaTeX': 'Intro text.\n\n$$\\begin{aligned}\na &= b\n\\end{aligned}$$\n\nAfter.\n\n## Heading\n\nMore.\n',
  'display math with a label after its closing fence': '$$\nx = 1\n$$ {#eq:one}\n\nAfter one.\n',
  'display math so written, then a block of math as the editor writes one': '$$\\begin{aligned}\na\n\\end{aligned}$$\n\n$$\nz\n$$\n\nEnd.\n',
  'a block of math as the editor writes one': 'a\n\n$$\nx = 1\n$$\n\nb\n',
  'display math opened and closed on lines of LaTeX, within a list item': '- $$\\begin{aligned}\n  a &= b\n  \\end{aligned}$$\n- next\n\n  more\n',
  'display math opened and closed on lines of LaTeX, within a quote and a note': '> $$\\begin{aligned}\n> a\n> \\end{aligned}$$\n\n> after\n\nSee[^1].\n\n[^1]: $$\\begin{aligned}\n    b\n    \\end{aligned}$$\n\n    More.\n',
  'display math with a label, then a block of math': '$$\nx\n$$ {#eq:one}\n\n$$\ny\n$$\n',
  'a block of math within a list item, and a fence its item ends': '- a\n\n  $$\n  x\n  $$\n- $$\n  y\n- c\n',
  'display math after a line of text, and a quote’s lazy line': 'Text\n$$\\begin{aligned}\na\n\\end{aligned}$$\n\n> $$\nx\n> $$\n',
  'display math within a line, with spaces inside': 'The energy is $$ E = mc^2 $$ as known.\n',
  'display math within a line': 'So $$x^2$$ it is.\n',
  'prices beside math': 'It costs $5 and $10, where $x$ is small.\n',
  'a fence of math never closed': '$$\nunclosed\n\nmore\n',
  'a figure whose caption holds a citation, math and emphasis': '![Results from @smith2020 with $p<0.05$ and *emphasis*](fig.png){#fig:a} trailing text\n',
  'a pipe table with bars escaped in code, an address, a citation and a note': '| Cmd | Does |\n|---|---|\n| `a \\| b` | pipe [l](a\\|b) ^[n \\| m] [@k, p. 1\\|2] $x \\| y$ |\n',
  'a header closed with three dots, and a rule after': '---\ntitle: T\nauthor: A\n...\n\nBody\n\n---\n\nAfter the rule.\n',
  'code that ends with blank lines': 'Before.\n\n```\nx\n\n\n```\n\n~~~ python\n\n\ny\n\n~~~\n',
  'a header that ends with a blank line': '---\ntitle: T\n\n---\n\nBody\n',
  'a space that does not break, and TeX commands of one letter': 'Dr.\\ Smith cites \\S 3, *p.\\ 4*, and \\LaTeX{} here; a backslash \\\\ and \\\\S stay.\n',
  'a list Pandoc numbers, and a line that starts with a hash': '#. a\n#. b\n\n#tag and words\n\n\\# not a heading\n',
  'a span within a link': '[[a]{.x}](u) and [see [b]{.y} there](v "T") and [plain](w).\n',
  'a fenced div within a list item': '1. step\n\n   ::: {.note}\n   careful\n   :::\n\n2. next\n',
  'a fenced div of several blocks within a list item': '- step\n\n  ::: {.note}\n  careful\n\n  and *slow*\n  :::\n\n- next\n',
  'a definition list within a list item': '- item\n\n  Term\n  :   definition\n\n- next\n',
  'a definition list within a quote': '> Term\n> :   definition\n\nAfter.\n',
  'lines of colons within a block of math': 'Before.\n\n$$\n::: {.x}\na\n:::\n$$\n\nAfter.\n',
  'autolinks holding what text would have escaped': 'See <http://e.org/a*(b)*c>, <http://e.org/a_b_c>, <http://e.org/~a~b>, <http://e.org/a`b`c>, <http://e.org/$x$2> and <me_x@x.org>.\n',
  'strikeout beside punctuation': 'x~~(a)~~b, (~~a~~) and H~2~O.\n\nx~~(a) b (c)~~d.\n\nx~~(@doe)~~.\n\nx\\~~(a)~~b.\n',
  'math before a digit, written by its number': 'So $x$&#50; and $y$&#51;0 apples, as @doe has it; $5 and $6 are prices.\n',
  'a grid table with escaped brackets in a cell': '+--------------+-----+\n| a            | b   |\n+==============+=====+\n| see \\[1\\] ok | 2   |\n+--------------+-----+\n',
  'subscript and superscript with a space': 'H~a\\ b~ and 2^c\\ d^ here.\n',
  'a heading of attributes alone': '## {#id}\n\nText.\n\n# {.unnumbered}\n',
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

  it('a line break at the end of a paragraph, a list item or a term is not written as a backslash', () => {
    const br = s.node('hard_break');
    const p = (...c: (PMNode | string)[]) => s.node('paragraph', null, c.map((x) => (typeof x === 'string' ? s.text(x) : x)));
    expect(written(p('a', br), p('b'))).toBe('a\n\nb\n');
    expect(written(p('a ', br, br), p('b'))).toBe('a\n\nb\n');
    expect(written(p(s.text('a', [s.mark('strong')]), s.node('hard_break', null, undefined, [s.mark('strong')])), p('b'))).toBe('**a**\n\nb\n');
    expect(written(p('a', br, 'b', br))).toBe('a\\\nb\n');
    expect(written(s.node('bullet_list', null, [s.node('list_item', null, [p('a', br)]), s.node('list_item', null, [p('b')])]))).toBe('- a\n- b\n');
    expect(written(s.node('definition_list', null, [s.node('dl_term', null, [s.text('t'), br]), s.node('dl_def', null, [p('d', br)])]))).toBe('t\n:   d\n');
    // A break within a term, which is one line, is a space (not `\ `, a space that does not break).
    expect(written(s.node('definition_list', null, [s.node('dl_term', null, [s.text('t'), br, s.text('u')]), s.node('dl_def', null, [p('d')])]))).toBe('t u\n:   d\n');
  });

  it('a bar in a pipe table’s cell never divides it, in code, math, an address, a citation or a note', () => {
    const cell = (...c: PMNode[]) => s.node('table_cell', null, c);
    const table = (...cells: PMNode[]) => s.node('table', { align: '--' }, [s.node('table_row', null, [cell(s.text('a')), cell(s.text('b'))]), s.node('table_row', null, cells)]);
    const text = written(table(
      cell(s.text('x|y', [s.mark('code')]), s.text(' '), s.node('math_inline', { tex: 'a|b \\| c' }), s.text(' '), s.text('l', [s.mark('link', { href: 'u|v' })])),
      cell(s.node('image', { src: 'i|j.png', alt: 'k' }), s.node('citation', { text: '[@k, p. 1|2]' }), s.node('inline_note', { text: 'n | m' }), s.node('raw_inline', { text: '<b title="|">' })),
    ));
    expect(text).toBe('| a | b |\n|---|---|\n| `x\\|y` $a\\vert{}b \\| c$ [l](u\\|v) | ![k](i\\|j.png)[@k, p. 1\\|2]^[n \\| m]<b title="\\|"> |\n');
    const back = md.parse(text).doc.firstChild!;
    expect(back.type.name).toBe('table');
    expect(back.child(1).childCount).toBe(2);
    expect(back.child(1).child(0).firstChild!.text).toBe('x|y');
    expect(back.child(1).child(0).lastChild!.marks[0]!.attrs.href).toBe('u|v');
  });

  it('math before a digit is written so that it is still math, the digit by its number (0136)', () => {
    const p = (...c: PMNode[]) => s.node('paragraph', null, c);
    const math = (tex: string, marks: ReturnType<typeof s.mark>[] = []) => s.node('math_inline', { tex }, undefined, marks);
    const doc = s.node('doc', null, [p(math('x'), s.text('2 apples, as '), s.node('citation', { text: '@doe' }), s.text(' has it'))]);
    const text = written(...doc.content.content);
    expect(text).toBe('$x$&#50; apples, as @doe has it\n');
    expect(md.parse(text).doc.eq(doc)).toBe(true);
    // Within emphasis alike; not where a mark ends or starts between them, nor after display math.
    const em = s.mark('em');
    expect(written(p(math('x', [em]), s.text('2', [em])))).toBe('*$x$&#50;*\n');
    expect(written(p(math('x'), s.text('2', [s.mark('strong')])))).toBe('$x$**2**\n');
    expect(written(p(s.node('math_inline', { tex: 'x', display: true }), s.text('2')))).toBe('$$x$$2\n');
    if (hasPandoc) {
      const inlines = (pandocAst(text) as { blocks: { c: { t: string }[] }[] }).blocks[0]!.c.map((i) => i.t);
      expect(inlines.slice(0, 2)).toEqual(['Math', 'Str']);
    }
  });

  it('strikeout beside punctuation is strikeout, as to Pandoc (0136)', () => {
    const marked = (text: string) => {
      const out: string[] = [];
      md.parse(text).doc.descendants((node) => { if (node.isInline) out.push(`${node.marks.map((m) => m.type.name).join('+')}:${node.isText ? node.text : node.type.name}`); });
      return out;
    };
    expect(marked('x~~(a)~~b\n')).toEqual([':x', 'strike:(a)', ':b']);
    expect(marked('x~~(@doe)~~\n')).toEqual([':x', 'strike:(', 'strike:citation', 'strike:)']);
    // A tilde escaped is none, as before: a subscript in the text.
    expect(marked('x\\~~(a)~~b\n')).toEqual([':x~', 'subscript:(a)', ':~b']);
    const p = s.node('paragraph', null, [s.text('x'), s.text('(a)', [s.mark('strike')]), s.text('b')]);
    expect(written(p)).toBe('x~~(a)~~b\n');
  });

  it('an autolink is written as it is, and is one only while it can be (0136)', () => {
    const text = CASES['autolinks holding what text would have escaped']!;
    expect(md.serialize(md.parse(text).doc)).toBe(text);
    const p = (...c: PMNode[]) => s.node('paragraph', null, c);
    const auto = (href: string, t = href) => s.text(t, [s.mark('link', { href, auto: true })]);
    // An address with a space, or without a scheme, is no autolink: written as a link.
    expect(written(p(auto('a b')))).toBe('[a b](<a b>)\n');
    expect(written(p(auto('notes.md')))).toBe('[notes.md](notes.md)\n');
    // A bar in a table's cell is escaped, which it cannot be in an autolink.
    const cell = (...c: PMNode[]) => s.node('table_cell', null, c);
    expect(written(s.node('table', { align: '-' }, [s.node('table_row', null, [cell(s.text('a'))]), s.node('table_row', null, [cell(auto('http://e.org/a|b'))])])))
      .toBe('| a |\n|---|\n| [http://e.org/a\\|b](http://e.org/a\\|b) |\n');
  });

  it('a pipe table with a bar in code or math, one cell to Pandoc and two by GFM’s rule, stays as it is written', () => {
    expect(kinds('| a | b |\n|---|---|\n| `x|y` | 2 |\n')).toEqual(['raw_block']);
    expect(kinds('| a | b |\n|---|---|\n| $x|y$ | 2 |\n')).toEqual(['raw_block']);
    expect(kinds('| a | b |\n|---|---|\n| `x\\|y` $5 | $6 |\n')).toEqual(['table']);
  });

  it('a file whose lines end CR LF is read as one whose lines end LF, and written with its own endings', () => {
    const unix = 'Intro.\n\n::: {.note}\nIn a div.\n:::\n\n```r\nx <- 1\ny\n```\n\n- a\n- b\n\nSee ![alt](a.png) and [l](b.md).\n';
    const text = unix.replace(/\n/g, '\r\n');
    const parsed = md.parse(text);
    expect(parsed.doc.eq(md.parse(unix).doc)).toBe(true);
    expect(kinds(text)).toEqual(['paragraph', 'fenced_div', 'code_block', 'bullet_list', 'paragraph']);
    expect(parsed.doc.child(2).textContent).toBe('x <- 1\ny');
    // Each block's place is its place in the file, and so is each reference's.
    expect(parsed.blocks.map((b) => text.slice(b.from, b.to).split('\r\n')[0])).toEqual(['Intro.', '::: {.note}', '```r', '- a', 'See ![alt](a.png) and [l](b.md).']);
    expect(md.references!(text).map((r) => text.slice(r.from, r.to))).toEqual(['a.png', 'b.md']);
    expect(md.serialize(parsed.doc, parsed)).toBe(text);
    // A block written again, one added and one removed: every line still ends CR LF.
    for (const changed of [unix.replace('In a div.', 'In a div, *changed*.'), unix.replace('- b\n', '- b\n- c\n'),unix.replace('Intro.\n\n', 'Intro.\n\nNew.\n\n'), unix.replace('- a\n- b\n\n', '')]) {
      expect(md.serialize(md.parse(changed).doc, parsed)).toBe(changed.replace(/\n/g, '\r\n'));
    }
    // Where only some lines end so, those written again end as most do; the rest are as they were.
    const mixed = 'One.\r\n\r\nTwo.\n\nThree.\r\n\r\nFour.\r\n';
    expect(md.serialize(md.parse('One.\n\nTwo.\n\nThree, changed.\n\nFour.\n').doc, md.parse(mixed))).toBe('One.\r\n\r\nTwo.\n\nThree, changed.\r\n\r\nFour.\r\n');
  });

  it('a fenced div or a definition list within a list item stays in it', () => {
    expect(kinds(CASES['a fenced div within a list item']!)).toEqual(['ordered_list']);
    expect(kinds(CASES['a fenced div of several blocks within a list item']!)).toEqual(['bullet_list']);
    expect(kinds(CASES['a definition list within a list item']!)).toEqual(['bullet_list']);
    expect(kinds(CASES['lines of colons within a block of math']!)).toEqual(['paragraph', 'math_display', 'paragraph']);
    // Its lines are kept as written, and so are still a div once the item is written again.
    const list = md.parse(CASES['a fenced div of several blocks within a list item']!).doc.firstChild!;
    expect(list.firstChild!.child(1).type.name).toBe('raw_block');
    expect(list.firstChild!.child(1).textContent).toBe('::: {.note}\ncareful');
    // One indented at the top of the document is a div, as before; and a term there a term.
    expect(kinds('Text.\n\n  ::: note\n  In a div.\n  :::\n')).toEqual(['paragraph', 'fenced_div']);
    expect(kinds('Term\n:   definition\n')).toEqual(['definition_list']);
  });

  it('in a tight list, what follows a nested list, and a table, is not joined to what is before it', () => {
    const p = (t: string) => s.node('paragraph', null, [s.text(t)]);
    const item = (...b: PMNode[]) => s.node('list_item', null, b);
    const bullets = (...items: PMNode[]) => s.node('bullet_list', { tight: true }, items);
    const cell = (t: string, header = false) => s.node('table_cell', { header }, [s.text(t)]);
    const grid = s.node('table', { align: '-', widths: '5' }, [s.node('table_row', null, [cell('x', true)]), s.node('table_row', null, [cell('y')])]);
    const reads = (doc: PMNode, text: string) => {
      expect(md.serialize(doc)).toBe(text);
      expect(normalise(md.parse(text).doc)).toEqual(normalise(doc));
      expect(md.serialize(md.parse(text).doc)).toBe(text);
    };
    const after = s.node('doc', null, [bullets(item(p('a'), bullets(item(p('n'))), p('b')), item(p('c')))]);
    reads(after, '- a\n  - n\n\n  b\n- c\n');
    // Tight still, as to Pandoc: the blank line is only what ends the nested list.
    expect(md.parse('- a\n  - n\n\n  b\n- c\n').doc.firstChild!.attrs.tight).toBe(true);
    reads(s.node('doc', null, [bullets(item(p('a'), bullets(item(p('n'))), grid), item(p('c')))]), '- a\n  - n\n\n  +-----+\n  | x   |\n  +=====+\n  | y   |\n  +-----+\n- c\n');
    // A table after a paragraph needs a blank line, which makes the list a loose one.
    const table = s.node('doc', null, [bullets(item(p('a'), grid), item(p('c')))]);
    expect(md.serialize(table)).toBe('- a\n\n  +-----+\n  | x   |\n  +=====+\n  | y   |\n  +-----+\n- c\n');
    expect(normalise(md.parse(md.serialize(table)).doc)).toEqual(normalise(table));
    // A list that starts at another number than 1 cannot follow a paragraph's line either.
    const numbered = s.node('doc', null, [bullets(item(p('a'), s.node('ordered_list', { order: 2 }, [item(p('n'))])))]);
    expect(normalise(md.parse(md.serialize(numbered)).doc)).toEqual(normalise(numbered));
    // What could always follow closely still does.
    reads(s.node('doc', null, [bullets(item(p('a'), bullets(item(p('n')))), item(p('c'), s.node('code_block', null, [s.text('x')])))]), '- a\n  - n\n- c\n  ```\n  x\n  ```\n');
  });

  it('a paragraph that starts with spaces is not written as code, nor one of dashes as a rule', () => {
    const p = (...c: (PMNode | string)[]) => s.node('paragraph', null, c.map((x) => (typeof x === 'string' ? s.text(x) : x)));
    const texts = (text: string) => { const out: string[] = []; md.parse(text).doc.forEach((b) => out.push(`${b.type.name}:${b.textContent}`)); return out; };
    expect(written(p('    four spaces'), p('\ta tab'))).toBe('four spaces\n\na tab\n');
    expect(written(p(s.text('    strong', [s.mark('strong')]), ' text'))).toBe('**strong** text\n');
    expect(written(s.node('bullet_list', null, [s.node('list_item', null, [p('    in an item')])]))).toBe('- in an item\n');
    expect(written(p('    '))).toBe('');
    for (const dashes of ['--- ---', '- - -', '-- -', '---', '-  -  -  -']) expect(texts(written(p(dashes)))).toEqual([`paragraph:${dashes}`]);
    expect(texts(written(p('a', s.node('hard_break'), '--- ---')))).toEqual(['paragraph:a--- ---']);
    if (hasPandoc) expect((pandocAst(written(p('--- ---'))) as { blocks: { t: string }[] }).blocks.map((b) => b.t)).toEqual(['Para']);
  });

  it('a header closed with three dots is the header', () => {
    const text = CASES['a header closed with three dots, and a rule after']!;
    expect(kinds(text)).toEqual(['front_matter', 'paragraph', 'horizontal_rule', 'paragraph']);
    const parsed = md.parse(text);
    expect(parsed.doc.firstChild!.textContent).toBe('title: T\nauthor: A');
    expect(parsed.blocks[0]).toEqual({ from: 0, to: text.indexOf('Body') });
    // Changed, it is closed as it was.
    const changed = md.parse(text.replace('title: T', 'title: Other'));
    expect(md.serialize(changed.doc, parsed)).toBe(text.replace('title: T', 'title: Other'));
    expect(kinds('---\n...\n\nBody\n')).toEqual(['front_matter', 'paragraph']);
    expect(kinds('﻿---\r\ntitle: T\r\n...\r\n\r\nBody\r\n')).toEqual(['front_matter', 'paragraph']);
    // Dots that close nothing are text, as they were.
    expect(kinds('Text\n\n---\ntitle: T\n...\n')).not.toContain('front_matter');
  });

  it('code and math whose last line is empty keep it', () => {
    const code = s.node('code_block', null, [s.text('x\n')]);
    const math = s.node('math_display', null, [s.text('a\n')]);
    expect(written(code, math)).toBe('```\nx\n\n```\n\n$$\na\n\n$$\n');
    expect(md.parse(written(code, math)).doc.eq(s.node('doc', null, [code, math]))).toBe(true);
  });

  it('a grid table whose cell holds escaped brackets is a table, and one that refers elsewhere stays as written', () => {
    const text = CASES['a grid table with escaped brackets in a cell']!;
    expect(kinds(text)).toEqual(['table']);
    expect(md.parse(text).doc.firstChild!.child(1).firstChild!.textContent).toBe('see [1] ok');
    // What the document alone can read (a reference given elsewhere, a footnote) keeps the table raw, as it did.
    expect(kinds(text.replace('\\[1\\] ok', '[one] it'))).toEqual(['raw_block']);
    expect(kinds(text.replace('see \\[1\\] ok', '\\[1\\] [two] '))).toEqual(['raw_block']);
    expect(kinds(text.replace('\\[1\\] ok', 'it[^n]   '))).toEqual(['raw_block']);
    // A backslash written as one escapes nothing.
    expect(kinds(text.replace('see \\[1\\] ok', 'a \\\\[one] it'))).toEqual(['raw_block']);
  });

  it('blocks nested without end are read and written: past a depth, kept as they are written', () => {
    const divs = (n: number) => `${Array.from({ length: n }, () => '::: {.d}').join('\n')}\nx\n${':::\n'.repeat(n)}`;
    const depthOf = (doc: PMNode) => { let most = 0; doc.descendants((node, pos) => { most = Math.max(most, doc.resolve(pos).depth); }); return most; };
    for (const text of [divs(2000), `${'> '.repeat(300)}x\n`, `${Array.from({ length: 300 }, (_, i) => `${'  '.repeat(i)}- a`).join('\n')}\n`]) {
      const parsed = md.parse(text);
      expect(parsed.doc.firstChild!.type.name).not.toBe('raw_block');
      expect(depthOf(parsed.doc)).toBeLessThan(250);
      expect(md.serialize(parsed.doc, parsed)).toBe(text);
      const again = md.serialize(parsed.doc);
      expect(md.serialize(md.parse(again).doc)).toBe(again);
    }
    // As many as people nest are blocks all the way down.
    expect(depthOf(md.parse(divs(20)).doc)).toBe(21);
    if (hasPandoc) expect(pandocAst(md.serialize(md.parse(divs(120)).doc))).toEqual(pandocAst(divs(120)));
    // A document nested deeper than any file is read (another device's, say) is written all the same.
    let node = s.node('fenced_div', { attrs: '{.d}' }, [s.node('paragraph', null, [s.text('x')])]);
    for (let i = 0; i < 2000; i++) node = s.node(i % 2 ? 'fenced_div' : 'blockquote', i % 2 ? { attrs: '{.d}' } : null, [node]);
    expect(md.serialize(s.node('doc', null, [node]))).toContain('x');
  });

  it('a long file of rules, or of fences never closed, is read in time that grows with its length', () => {
    const texts = (text: string) => { const out: string[] = []; md.parse(text).doc.forEach((b) => out.push(b.type.name)); return out; };
    // Each rule could start a table of several lines, each fence a div: the lines after are not read again for each.
    for (const text of ['a\n\n---\n'.repeat(30000), '::: x\n\ntext\n\n'.repeat(30000), 'a\n\n' + '---\n\n'.repeat(30000) + '\n\nend\n']) {
      const t = Date.now();
      expect(md.parse(text).doc.childCount).toBeGreaterThan(30000);
      expect(Date.now() - t).toBeLessThan(LINEAR_MS);
    }
    // What such lines do make is still made: a table of several lines after rules, a div after fences never closed.
    expect(texts('a\n\n---\n\nb\n\n---\n\n\n-------\n a    b\n---- ----\n 1    2\n-------\n\nc\n')).toEqual(['paragraph', 'horizontal_rule', 'paragraph', 'horizontal_rule', 'raw_block', 'paragraph']);
    expect(texts('::: a\n\none\n\n::: b\ntwo\n:::\n\n::: c\n\n::: d\nthree\n:::\n')).toEqual(['paragraph', 'paragraph', 'fenced_div', 'paragraph', 'fenced_div']);
    expect(texts('::: a\n::: b\ntwo\n:::\n:::\n\n::: c\nthree\n:::\n')).toEqual(['fenced_div', 'fenced_div']);
  });

  it('a long file of display math so written is read in time that grows with its length', () => {
    // Each was read again with the rest of the file after it (0136): the time grew as its square, the stack
    // with each, and a long file was kept as one raw block. The lines are now looked at once, as read.
    const units = ['Para.\n\n$$\\begin{aligned}\na\n\\end{aligned}$$\n\n', '$$\nx\n$$ {#eq:a}\n\n', '- $$\\begin{aligned}\n  a\n  \\end{aligned}$$\n', '> $$\n> a\n'];
    for (const unit of units) {
      const text = unit.repeat(20000);
      const t = Date.now();
      const parsed = md.parse(text);
      expect(Date.now() - t).toBeLessThan(LINEAR_MS);
      expect(parsed.doc.firstChild!.type.name).not.toBe('raw_block');
      let maths = 0;
      // A labelled one is a block of math (0501), the others math within their paragraphs.
      parsed.doc.descendants((node) => { if (node.type.name === 'math_inline' || (node.type.name === 'math_display' && node.attrs.attrs)) maths++; });
      expect(maths).toBe(unit.endsWith('> a\n') ? 0 : 20000);
      expect(md.serialize(parsed.doc, parsed)).toBe(text);
    }
  });

  it('subscript and superscript with a space are written with the space escaped', () => {
    const p = (...c: PMNode[]) => s.node('paragraph', null, c);
    expect(written(p(s.text('H'), s.text('a b', [s.mark('subscript')]), s.text(' and 2'), s.text('c  d', [s.mark('superscript')])))).toBe('H~a\\ b~ and 2^c\\ d^\n');
    const back = md.parse('H~a\\ b~\n').doc.firstChild!;
    expect(back.childCount).toBe(4);
    for (const i of [1, 2, 3]) expect(back.child(i).marks.map((m) => m.type.name)).toEqual(['subscript']);
    // Spaces at its ends are outside it, as with any mark.
    expect(written(p(s.text('H'), s.text(' a ', [s.mark('subscript')]), s.text('b')))).toBe('H ~a~ b\n');
    // A backslash written as one, then a space: no subscript, as before.
    expect(md.parse('H~a\\\\ b~\n').doc.firstChild!.childCount).toBe(1);
  });

  it('a heading of attributes alone, and a language with a backtick, are written as the file can hold them', () => {
    const heading = s.node('heading', { level: 2, attrs: '{#id}' });
    expect(written(heading)).toBe('## {#id}\n');
    expect(md.parse('## {#id}\n').doc.eq(s.node('doc', null, [heading]))).toBe(true);
    expect(md.parse('## Title {#id}\n').doc.firstChild!.textContent).toBe('Title');
    expect(md.parse('## {braces}\n').doc.firstChild!.textContent).toBe('{braces}');
    // Braces typed as a heading's text are text.
    expect(written(s.node('heading', { level: 2 }, [s.text('{#id}')]))).toBe('## \\{#id}\n');
    expect(md.parse('## \\{#id}\n').doc.firstChild!.attrs.attrs).toBe('');
    // A fence of backticks cannot name a language with one in it: the line is no fence then.
    const text = written(s.node('code_block', { info: 'a`b' }, [s.text('x')]));
    expect(text).toBe('```ab\nx\n```\n');
    expect(kinds(text)).toEqual(['code_block']);
    expect(md.serialize(md.parse('~~~a`b\nx\n~~~\n').doc)).toBe('~~~a`b\nx\n~~~\n');
  });

  it('math that is not a block of its own does not take in what follows it', () => {
    expect(kinds(CASES['display math opened and closed on lines of LaTeX']!)).toEqual(['paragraph', 'paragraph', 'paragraph', 'heading', 'paragraph']);
    // With its label after its closing fence, the whole paragraph: the block of math, its label kept (0501).
    expect(kinds(CASES['display math with a label after its closing fence']!)).toEqual(['math_display', 'paragraph']);
    expect(md.parse(CASES['display math with a label after its closing fence']!).doc.firstChild!.attrs.attrs).toBe('{#eq:one}');
    expect(md.parse(CASES['display math with a label after its closing fence']!).doc.firstChild!.textContent).toBe('x = 1');
    // Not so written (on one line, more after it): math within its paragraph, as before.
    expect(kinds('$$x$$ {#eq-a}\n')).toEqual(['paragraph']);
    expect(kinds('$$\nx\n$$ {#eq-a} and more\n')).toEqual(['paragraph']);
    expect(kinds(CASES['display math so written, then a block of math as the editor writes one']!)).toEqual(['paragraph', 'math_display', 'paragraph']);
    expect(kinds(CASES['a block of math as the editor writes one']!)).toEqual(['paragraph', 'math_display', 'paragraph']);
    expect(kinds(CASES['display math with a label, then a block of math']!)).toEqual(['math_display', 'math_display']);
    // Within a list item, a quote or a note, as at the top (0136): math in a paragraph, its item ended where it ends.
    const blocks = (text: string) => {
      const out: string[] = [];
      md.parse(text).doc.descendants((node) => { if (node.isBlock) out.push(node.type.name); });
      return out;
    };
    expect(blocks(CASES['display math opened and closed on lines of LaTeX, within a list item']!)).toEqual(['bullet_list', 'list_item', 'paragraph', 'list_item', 'paragraph', 'paragraph']);
    expect(md.parse(CASES['display math opened and closed on lines of LaTeX, within a list item']!).doc.firstChild!.firstChild!.firstChild!.firstChild!.attrs.tex).toBe('\\begin{aligned}\na &= b\n\\end{aligned}');
    expect(blocks(CASES['display math opened and closed on lines of LaTeX, within a quote and a note']!)).toEqual(['blockquote', 'paragraph', 'blockquote', 'paragraph', 'paragraph', 'footnote_def', 'paragraph', 'paragraph']);
    expect(blocks(CASES['a block of math within a list item, and a fence its item ends']!)).toEqual(['bullet_list', 'list_item', 'paragraph', 'math_display', 'list_item', 'paragraph', 'list_item', 'paragraph']);
  });
});
