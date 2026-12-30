// A linked notebook's typed text written back from its document (0252, step 5): the body read as the notebook's
// paragraphs, what a notebook cannot hold said, and the edit that makes the text last in step say what the document
// says, every character not changed keeping its id.
import { describe, expect, it } from 'vitest';
import { readBody, textEdit, type Base, type Paragraph } from '../src/notebookText.js';

/** The owner's Notebook 3 as its tablet keeps it, ids as there. */
const BASE: Base = (() => {
  const chars = 'One item\nItem\nAnother\nThird\n';
  return { chars, ids: [...chars].map((_, i) => `1:${16 + i}`), styles: ['heading', 'numbered', 'numbered', 'numbered'] };
})();

/** An edit made to the characters, as a device would, without its CRDT: each character with its id, in order; and the styles set. */
function apply(base: Base, e: NonNullable<ReturnType<typeof textEdit>>) {
  let seq = [...base.chars].map((ch, i) => ({ ch, id: base.ids[i]! }));
  seq = seq.filter((c) => !e.deletes.includes(c.id));
  const made: string[][] = [];
  e.inserts.forEach((ins, n) => {
    const resolve = (s: string) => (s.startsWith('new:') ? made[Number(s.split(':')[1])]![Number(s.split(':')[2])]! : s);
    const at = ins.after === null ? 0 : seq.findIndex((c) => c.id === resolve(ins.after!)) + 1;
    const ids = [...ins.text].map((_, k) => `2:${100 + n * 100 + k}`);
    made.push(ids);
    seq.splice(at, 0, ...[...ins.text].map((ch, k) => ({ ch, id: ids[k]! })));
  });
  const styles = new Map(e.styles.map((s) => [s.paragraph.startsWith('new:') ? made[Number(s.paragraph.split(':')[1])]![Number(s.paragraph.split(':')[2])]! : s.paragraph, s.style]));
  return { text: seq.map((c) => c.ch).join(''), ids: seq.map((c) => c.id), styles };
}

/** The paragraphs a text says, each in its style (by the newline before it), as the device reads them back. */
function paragraphsOf(r: ReturnType<typeof apply>, before: Base): Paragraph[] {
  const out: Paragraph[] = [];
  let start = 0;
  // Styles as they were, by the newline before each paragraph; then as set.
  const was = new Map<string, string>();
  let k = 0;
  for (let i = 0; i <= before.chars.length; i++) {
    if (i === before.chars.length || before.chars[i] === '\n') {
      was.set(k === 0 ? '0:0' : before.ids[start - 1]!, before.styles[k] ?? 'plain');
      k++;
      start = i + 1;
    }
  }
  start = 0;
  for (let i = 0; i <= r.text.length; i++) {
    if (i < r.text.length && r.text[i] !== '\n') continue;
    if (i === r.text.length && start === i) break;
    const key = start === 0 ? '0:0' : r.ids[start - 1]!;
    out.push({ style: (r.styles.get(key) ?? was.get(key) ?? 'plain') as Paragraph['style'], text: r.text.slice(start, i) });
    start = i + 1;
  }
  return out;
}

const roundTrip = (want: Paragraph[], base = BASE) => {
  const e = textEdit(base, want);
  return { e, now: e ? paragraphsOf(apply(base, e), base).filter((p) => p.text.trim()) : null };
};

describe('a linked notebook’s document read back as its paragraphs (0252, step 5)', () => {
  it('reads each style as bringing it in writes it, its drawings skipped, Markdown’s escapes undone', () => {
    const body = '# One item\n\n1. Item\n2. Another\n3. Third\n\n![](<Notebook 3.md.files/page-1-1.svg> "Handwriting"){width=100%}\n\n**Bold one**\n\n- a\n    - b\n- [ ] c\n- [x] d\n\nPlain 1\\. not a list\n\n---\n\nPage two\n';
    expect(readBody(body, 'Notebook 3.md.files')).toEqual({ pages: [[
      { style: 'heading', text: 'One item' }, { style: 'numbered', text: 'Item' }, { style: 'numbered', text: 'Another' },
      { style: 'numbered', text: 'Third' }, { style: 'bold', text: 'Bold one' }, { style: 'bullet', text: 'a' },
      { style: 'bullet2', text: 'b' }, { style: 'check', text: 'c' }, { style: 'checked', text: 'd' },
      { style: 'plain', text: 'Plain 1. not a list' },
    ], [{ style: 'plain', text: 'Page two' }]] });
  });

  it('says what a notebook cannot hold, and so sends nothing', () => {
    expect(readBody('Some *words* here\n\n| a | b |\n\n[a link](https://example.org)\n\n![](elsewhere.png)\n', 'n.md.files')).toEqual({
      cannot: ['words in italics, bold or code within a line', 'a table', 'a link or a footnote', 'an image of its own'],
    });
  });

  it('says so of bold, struck, raised words, math, a citation, HTML and a link by reference within a line too', () => {
    const one = (line: string) => readBody(`${line}\n`, 'n.md.files');
    for (const [line, why] of [
      ['Some **bold** words', 'words in italics, bold or code within a line'],
      ['Some __bold__ words', 'words in italics, bold or code within a line'],
      ['Some ~~struck~~ words', 'words struck through, raised or lowered'],
      ['H~2~O and x^2^', 'words struck through, raised or lowered'],
      ['Where $e = mc^2$ holds', 'math'],
      ['As $$x$$ says', 'math'],
      ['As said [@doe99, p. 3]', 'a citation'],
      ['As said [see -@doe99; @roe]', 'a citation'],
      ['A <span>word</span> here', 'HTML'],
      ['Tom &amp; Jerry', 'HTML'],
      ['A <!-- note --> here', 'HTML'],
      ['A [link][ref] here', 'a link or a footnote'],
      ['A [link][] here', 'a link or a footnote'],
      ['[ref]: https://example.org', 'a link or a footnote'],
      ['A note^[inline] here', 'a link or a footnote'],
      ['Some [red words]{.red} here', 'words styled within a line'],
    ]) expect(one(line!), line).toEqual({ cannot: [why] });
    // What a notebook shows as it is: prices, an address, words with underscores, an asterisk escaped, a whole bold line.
    for (const line of ['It costs $5 and $10', 'Mail a@b.org [now]', 'snake_case words', 'Five \\* three', 'a < b and c > d']) expect(one(line), line).toHaveProperty('pages');
    expect(one('**Bold one**')).toEqual({ pages: [[{ style: 'bold', text: 'Bold one' }]] });
  });

  it('reads what bringing it in writes that a Markdown reader reads otherwise: a bullet within on its own, bold with its own spaces', () => {
    // A bullet within after a paragraph, or first on a page: indented as code is, to the reader.
    expect(readBody('Words\n\n    - within\n    - another\n\n---\n\n    - first\n\n** spaced**\n', 'n.md.files')).toEqual({ pages: [
      [{ style: 'plain', text: 'Words' }, { style: 'bullet2', text: 'within' }, { style: 'bullet2', text: 'another' }],
      [{ style: 'bullet2', text: 'first' }, { style: 'bold', text: 'spaced' }],
    ] });
    // Escaped marks are their characters; a line wrapped is one paragraph.
    expect(readBody('A \\[link\\]\\[ref\\] and \\*not\\* \\$5\\$\nwrapped\n', 'n.md.files')).toEqual({ pages: [[{ style: 'plain', text: 'A [link][ref] and *not* $5$ wrapped' }]] });
  });

  it('says so of blocks as the reader reads them: a heading below the first, a rule, a quotation, code, a table, a footnote', () => {
    const one = (body: string) => readBody(body, 'n.md.files');
    for (const [body, why] of [
      ['## Below', 'a heading below the first level'],
      ['Words\n---\n', 'a heading below the first level'],
      ['Words\n\n---\nMore\n', 'a page added or a rule'],
      ['Words\n\n***\n\nMore\n', 'a page added or a rule'],
      ['- a\n\n  ---\n', 'a page added or a rule'],
      ['> Quoted', 'a quotation'],
      ['- a\n\n  > Quoted', 'a quotation'],
      ['```\ncode\n```', 'code'],
      ['    not a bullet', 'code'],
      ['| a |\n|---|\n| b |', 'a table'],
      ['Words[^1]\n\n[^1]: A note.', 'a link or a footnote'],
      ['<div>\nwords\n</div>', 'HTML'],
      ['![](elsewhere.png){width=50%}', 'an image of its own'],
    ]) expect(one(body!), body).toEqual({ cannot: [why] });
  });
});

describe('the edit that makes a notebook’s text say what its document says (0252, step 5)', () => {
  it('sends nothing where nothing changed', () => {
    expect(textEdit(BASE, [
      { style: 'heading', text: 'One item' }, { style: 'numbered', text: 'Item' }, { style: 'numbered', text: 'Another' }, { style: 'numbered', text: 'Third' },
    ])).toBeNull();
  });

  it('changes a paragraph character by character, every other character keeping its id', () => {
    const want: Paragraph[] = [{ style: 'heading', text: 'One item' }, { style: 'numbered', text: 'Item now' }, { style: 'numbered', text: 'nother' }, { style: 'numbered', text: 'Third' }];
    const { e, now } = roundTrip(want);
    expect(now).toEqual(want);
    expect(e!.deletes).toEqual([BASE.ids[BASE.chars.indexOf('Another')]]);
    expect(e!.inserts).toEqual([{ after: BASE.ids[BASE.chars.indexOf('Item\n') + 3], text: ' now' }]);
  });

  it('adds paragraphs after the one before them, takes one away with its newline, and sets a style changed', () => {
    for (const want of [
      [{ style: 'heading', text: 'One item' }, { style: 'numbered', text: 'Item' }, { style: 'numbered', text: 'Another' }, { style: 'numbered', text: 'Third' }, { style: 'plain', text: 'Fourth' }, { style: 'bullet', text: 'Fifth' }],
      [{ style: 'heading', text: 'One item' }, { style: 'numbered', text: 'Item' }, { style: 'plain', text: 'Between' }, { style: 'numbered', text: 'Another' }, { style: 'numbered', text: 'Third' }],
      [{ style: 'heading', text: 'One item' }, { style: 'numbered', text: 'Another' }, { style: 'numbered', text: 'Third' }],
      [{ style: 'plain', text: 'One item' }, { style: 'numbered', text: 'Item' }, { style: 'numbered', text: 'Another' }, { style: 'numbered', text: 'Third' }],
      [{ style: 'plain', text: 'Before all' }, { style: 'heading', text: 'One item' }, { style: 'numbered', text: 'Item' }, { style: 'numbered', text: 'Another' }, { style: 'numbered', text: 'Third' }],
      [{ style: 'heading', text: 'One item' }, { style: 'numbered', text: 'Item' }],
    ] as Paragraph[][]) expect(roundTrip(want).now).toEqual(want);
  });

  it('takes a paragraph away and leaves the next in its own style; the first taken away, the next first in its own', () => {
    const chars = 'Title\nPlain words\nA bullet\n';
    const base: Base = { chars, ids: [...chars].map((_, i) => `1:${i + 1}`), styles: ['heading', 'plain', 'bullet'] };
    for (const want of [
      [{ style: 'heading', text: 'Title' }, { style: 'bullet', text: 'A bullet' }],
      [{ style: 'plain', text: 'Plain words' }, { style: 'bullet', text: 'A bullet' }],
    ] as Paragraph[][]) expect(roundTrip(want, base).now).toEqual(want);
  });

  it('adds a paragraph after one whose end was typed on, after those words, not before them', () => {
    const want = [...paragraphsOf(apply(BASE, { inserts: [], deletes: [], styles: [] }), BASE).slice(0, 3), { style: 'numbered', text: 'Third and more' }, { style: 'numbered', text: 'Fourth' }] as Paragraph[];
    expect(roundTrip(want).now).toEqual(want);
  });

  it('changes the words after an emoji where they are, and takes a whole emoji away: an id for each of its two units', () => {
    const chars = 'A 🙂 day\n';
    const base: Base = { chars, ids: chars.split('').map((_, i) => `1:${i + 1}`), styles: ['plain'] };
    const kept = (text: string) => {
      const e = textEdit(base, [{ style: 'plain', text }])!;
      return { left: chars.split('').filter((_, i) => !e.deletes.includes(base.ids[i]!)).join(''), inserts: e.inserts };
    };
    // After the space that follows the emoji's two units.
    expect(kept('A 🙂 good day')).toEqual({ left: chars, inserts: [{ after: '1:5', text: 'good ' }] });
    expect(kept('A 🙂 ay')).toEqual({ left: 'A 🙂 ay\n', inserts: [] });
    expect(kept('A  day')).toEqual({ left: 'A  day\n', inserts: [] });
  });

  it('leaves the empty paragraphs the document does not show where they are', () => {
    const chars = 'Top\n\n\n\nBottom\n';
    const base: Base = { chars, ids: [...chars].map((_, i) => `1:${i + 1}`), styles: ['plain', 'plain', 'plain', 'plain', 'plain'] };
    const want: Paragraph[] = [{ style: 'plain', text: 'Top' }, { style: 'plain', text: 'Bottom line' }];
    const e = textEdit(base, want)!;
    const r = apply(base, e);
    expect(r.text).toBe('Top\n\n\n\nBottom line\n');
  });
});

describe('the page’s text typed in the Devices view (0392): its empty paragraphs as any other', () => {
  const chars = 'Top\n\n\nBottom\n';
  const base: Base = { chars, ids: [...chars].map((_, i) => `1:${i + 1}`), styles: ['heading', 'plain', 'plain', 'bullet'] };
  const typed = (want: Paragraph[], from = base) => {
    const e = textEdit(from, want, { empties: true });
    return e && paragraphsOf(apply(from, e), from);
  };

  it('sends nothing where nothing changed, its empty paragraphs and all', () => {
    expect(textEdit(base, [{ style: 'heading', text: 'Top' }, { style: 'plain', text: '' }, { style: 'plain', text: '' }, { style: 'bullet', text: 'Bottom' }], { empties: true })).toBeNull();
  });

  it('takes an empty paragraph away, adds one, and types in one', () => {
    for (const want of [
      [{ style: 'heading', text: 'Top' }, { style: 'plain', text: '' }, { style: 'bullet', text: 'Bottom' }],
      [{ style: 'heading', text: 'Top' }, { style: 'plain', text: '' }, { style: 'plain', text: '' }, { style: 'bullet', text: 'Bottom' }, { style: 'plain', text: '' }],
      [{ style: 'heading', text: 'Top' }, { style: 'plain', text: 'Middle' }, { style: 'plain', text: '' }, { style: 'bullet', text: 'Bottom' }],
    ] as Paragraph[][]) expect(typed(want)).toEqual(want);
  });

  it('types the first words of a page that has none, in their styles', () => {
    const none: Base = { chars: '', ids: [], styles: [] };
    expect(textEdit(none, [{ style: 'plain', text: '' }], { empties: true })).toBeNull();
    const want: Paragraph[] = [{ style: 'heading', text: 'New' }, { style: 'plain', text: 'Words' }];
    expect(typed(want, none)).toEqual(want);
  });
});
