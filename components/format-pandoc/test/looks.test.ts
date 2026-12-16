// Text colour, background and alignment by named classes (0439): a span's classes (`[words]{.red}`,
// `{.yellow-background}`), a div's (`::: text-center`) or a heading's; a span holding formatting read as a span; the
// commands the bar's menus run; the classes drawn on the page.
import { describe, expect, it } from 'vitest';
import type { Node as PMNode } from 'prosemirror-model';
import { EditorState, TextSelection, type Command } from 'prosemirror-state';
import { pandocMarkdown as md } from '../src/index.js';
import { alignOf, colourOf, withAlign, withColour } from '../src/looks.js';
import { alignAt, colourAt, setAlign, setColour } from '../src/editor/looks.js';

const parse = (src: string) => md.parse(src).doc;
const out = (doc: PMNode) => md.serialize(doc);

/** A state with the words `from` to `to` (a substring of the document's text) selected; the cursor at `from` if no `to`. */
function select(src: string, from: string, to?: string): EditorState {
  const doc = parse(src);
  /** Where some words are in the document's text, at or after `after`; -1 where they are not. */
  const find = (words: string, after: number) => {
    let found = -1;
    doc.descendants((node, pos) => {
      if (found >= 0 || !node.isText) return found < 0;
      const i = node.text!.indexOf(words, Math.max(0, after - pos));
      if (i >= 0) found = pos + i;
      return false;
    });
    return found;
  };
  const at = find(from, 0);
  if (at < 0) throw new Error(`no "${from}"`);
  const end = to === undefined ? at : find(to, at) + to.length;
  return EditorState.create({ doc, selection: TextSelection.create(doc, at, end) });
}

function apply(state: EditorState, c: Command): EditorState {
  let next = state;
  expect(c(state, (tr) => (next = state.apply(tr)))).toBe(true);
  return next;
}

describe('the classes', () => {
  it('set one colour of a kind, keeping the rest of the attributes', () => {
    expect(withColour('', 'text', 'red')).toBe('{.red}');
    expect(withColour('{.red}', 'text', 'blue')).toBe('{.blue}');
    expect(withColour('{.red}', 'background', 'yellow')).toBe('{.red .yellow-background}');
    expect(withColour('{.highlight data-annotation="a b"}', 'text', 'green')).toBe('{.highlight .green data-annotation="a b"}');
    expect(withColour('{.red .yellow-background}', 'text', null)).toBe('{.yellow-background}');
    expect(withColour('{.red}', 'text', null)).toBe('');
    expect(colourOf('{.mark .pink-background}', 'background')).toBe('pink');
    expect(colourOf('{.mark .pink-background}', 'text')).toBeNull();
  });

  it('set an alignment: a div’s class a bare word where it is its one, a heading’s in braces', () => {
    expect(withAlign('', 'center')).toBe('text-center');
    expect(withAlign('text-center', 'right')).toBe('text-right');
    expect(withAlign('{.note}', 'justify')).toBe('{.note .text-justify}');
    expect(withAlign('text-center', null)).toBe('');
    expect(withAlign('', 'center', false)).toBe('{.text-center}');
    expect(alignOf('{#id .text-right}')).toBe('right');
    expect(alignOf('columns')).toBeNull();
  });
});

describe('a span holding formatting', () => {
  it('is a span over its emphasis, code and citations, written back as it was', () => {
    for (const src of ['A [**bold** and *it*]{.red} b.\n', 'See [`code` here]{.blue-background}.\n', '[see @doe, p. 3]{.green}\n', 'One [*a*]{.red .yellow-background} two.\n']) {
      const doc = parse(src);
      let raw = false;
      let spans = 0;
      doc.descendants((n) => {
        if (n.type.name === 'raw_inline') raw = true;
        if (n.marks.some((m) => m.type.name === 'span')) spans++;
      });
      expect(raw, src).toBe(false);
      expect(spans, src).toBeGreaterThan(0);
      expect(out(doc)).toBe(src);
    }
  });

  it('marks its inside: strong within the span', () => {
    const doc = parse('A [**bold** b]{.red}.\n');
    const bold = doc.firstChild!.child(1);
    expect(bold.text).toBe('bold');
    expect(bold.marks.map((m) => m.type.name)).toEqual(['span', 'strong']);
    expect(bold.marks[0]!.attrs.attrs).toBe('{.red}');
  });

  it('is raw source where it holds a span, a line break, or spaces at its ends', () => {
    for (const src of ['[[a]{.x} *b*]{.y}\n', '[ *a* ]{.y}\n']) {
      let raw = false;
      parse(src).descendants((n) => {
        if (n.type.name === 'raw_inline') raw = true;
      });
      expect(raw, src).toBe(true);
      expect(out(parse(src))).toBe(src);
    }
  });

  it('reads as it was written after formatting across its edge', () => {
    const src = '**a [b]{.red} c**\n';
    const again = parse(out(parse(src)));
    expect(again.eq(parse(src))).toBe(true);
  });
});

describe('colour', () => {
  it('is a class of the span over the selection, its other classes kept, the span gone where nothing is left', () => {
    let s = select('One two three.\n', 'two', 'two');
    s = apply(s, setColour('text', 'red'));
    expect(out(s.doc)).toBe('One [two]{.red} three.\n');
    expect(colourAt(s, 'text')).toBe('red');
    s = apply(s, setColour('background', 'yellow'));
    expect(out(s.doc)).toBe('One [two]{.red .yellow-background} three.\n');
    s = apply(s, setColour('text', null));
    expect(out(s.doc)).toBe('One [two]{.yellow-background} three.\n');
    s = apply(s, setColour('background', null));
    expect(out(s.doc)).toBe('One two three.\n');
  });

  it('keeps a highlight’s own class and attributes', () => {
    const s = apply(select('A [b c]{.mark}.\n', 'b c', 'b c'), setColour('text', 'blue'));
    expect(out(s.doc)).toBe('A [b c]{.mark .blue}.\n');
  });

  it('over formatted text: one span over the emphasis', () => {
    const s = apply(select('A **bold** b.\n', 'A', 'b.'), setColour('text', 'green'));
    expect(out(s.doc)).toBe('[A **bold** b.]{.green}\n');
    expect(out(parse(out(s.doc)))).toBe('[A **bold** b.]{.green}\n');
  });

  it('says several where the selection has several', () => {
    const s = select('[a]{.red} [b]{.blue}\n', 'a');
    const all = s.apply(s.tr.setSelection(TextSelection.create(s.doc, 1, s.doc.content.size - 1)));
    expect(colourAt(all, 'text')).toBeUndefined();
  });

  it('with nothing selected, is on what is typed next', () => {
    let s = apply(select('One two.\n', ' two'), setColour('text', 'pink'));
    s = s.apply(s.tr.insertText('x'));
    expect(out(s.doc)).toBe('One[x]{.pink} two.\n');
  });

  it('cannot be set in code', () => {
    const s = select('```\ncode here\n```\n', 'here');
    expect(setColour('text', 'red')(s)).toBe(false);
  });
});

describe('alignment', () => {
  it('puts the paragraphs selected in an aligned div, changes it, and takes it away', () => {
    let s = select('One.\n\nTwo.\n\nThree.\n', 'Two');
    s = apply(s, setAlign('center'));
    expect(out(s.doc)).toBe('One.\n\n::: text-center\nTwo.\n:::\n\nThree.\n');
    expect(alignAt(s)).toBe('center');
    s = apply(s, setAlign('right'));
    expect(out(s.doc)).toBe('One.\n\n::: text-right\nTwo.\n:::\n\nThree.\n');
    s = apply(s, setAlign(null));
    expect(out(s.doc)).toBe('One.\n\nTwo.\n\nThree.\n');
    expect(alignAt(s)).toBeNull();
  });

  it('aligns several paragraphs in one div', () => {
    const s = apply(select('One.\n\nTwo.\n\nThree.\n', 'One', 'Two'), setAlign('justify'));
    expect(out(s.doc)).toBe('::: text-justify\nOne.\n\nTwo.\n:::\n\nThree.\n');
  });

  it('keeps a div’s other classes when its alignment goes', () => {
    const s = apply(select('::: {.note .text-center}\nWords.\n:::\n', 'Words'), setAlign(null));
    expect(out(s.doc)).toBe('::: note\nWords.\n:::\n');
  });

  it('changes a heading’s own', () => {
    const s = apply(select('# Title {.text-center}\n', 'Title'), setAlign('right'));
    expect(out(s.doc)).toBe('# Title {.text-right}\n');
  });

  it('is not set in a table', () => {
    const s = select('| a | b |\n|---|---|\n| c | d |\n', 'c');
    expect(setAlign('center')(s)).toBe(false);
  });
});

describe('the page', () => {
  it('draws a span’s, a div’s and a heading’s classes', () => {
    const doc = parse('# T {.text-center}\n\n::: text-right\nA [b]{.red .yellow-background} c.\n:::\n');
    const attrsOf = (spec: unknown) => (spec as [string, Record<string, unknown>])[1];
    const heading = doc.firstChild!;
    const div = doc.child(1);
    const span = div.firstChild!.child(1).marks[0]!;
    expect(attrsOf(heading.type.spec.toDOM!(heading))['data-classes']).toBe('text-center');
    expect(attrsOf(div.type.spec.toDOM!(div))['data-classes']).toBe('text-right');
    expect(attrsOf(span.type.spec.toDOM!(span, true))['data-classes']).toBe('red yellow-background');
    const plain = parse('Words.\n').firstChild!;
    expect(plain.type.spec.toDOM!(plain)).toEqual(['p', { dir: 'auto' }, 0]);
  });
});
