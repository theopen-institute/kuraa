// Zotero's notes as Pandoc Markdown and back (decision 0177, step 3): notes as
// Zotero's editor saves them (schema versions 8 to 10), read and written again
// unchanged; what one side cannot hold said, never written as the nearest thing.
import { describe, expect, it } from 'vitest';
import { pandocMarkdown } from '@kuraa-writer/format-pandoc';
import { markdownToNote, noteToMarkdown, OLDER_EDITOR, roundTrip, type NoteWriting } from '../src/note.js';

const enc = (v: unknown) => encodeURIComponent(JSON.stringify(v));
const HALL = 'http://zotero.org/users/1/items/HALL0001';
const AMES = 'http://zotero.org/groups/7/items/AMES0001';
const keys = new Map([[HALL, 'hall2017'], [AMES, 'ames2019']]);
const keyOf = (uri: string) => keys.get(uri) ?? null;
const w: NoteWriting = {
  uriOf: (key) => [...keys].find(([, k]) => k === key)?.[0] ?? null,
  itemData: (uri) => (uri === HALL ? { type: 'book', title: 'The City as a Refuge', author: [{ family: 'Hall', given: 'Ann' }], issued: { 'date-parts': [[2017]] } } : undefined),
};
const ANNOTATION = enc({ attachmentURI: 'http://zotero.org/users/1/items/PDF00001', annotationKey: 'ANN00001', color: '#ffd400', pageLabel: '3', position: { pageIndex: 2, rects: [[1, 2, 3, 4]] } });

/** A note as Zotero's editor saves one: every kind of thing it holds that a document holds too. */
const NOTE = `<div data-schema-version="10">
<h1>Reading notes</h1>
<p>Plain, <strong>bold</strong>, <em>italic</em>, <span style="text-decoration: line-through">struck</span>, x<sup>2</sup>, H<sub>2</sub>O, <code>code</code>, <a href="https://example.org/" rel="noopener noreferrer nofollow">a link</a>.</p>
<ul>
<li>
<p>one</p>
</li>
<li>
<p>two</p>
</li>
</ul>
<ol start="3">
<li>
<p>three</p>
</li>
</ol>
<blockquote>
<p>quoted</p>
</blockquote>
<pre>let x = 1;
let y = 2;</pre>
<hr>
<p>Inline <span class="math">$e^{i\\pi}$</span> maths.</p>
<pre class="math">$$\\int_0^1 x\\,dx$$</pre>
<p>As shown <span class="citation" data-citation="${enc({ citationItems: [{ uris: [HALL], locator: '3', label: 'page', prefix: 'see' }, { uris: [AMES] }], properties: {} })}">(<span class="citation-item">see Hall, 2017, p. 3</span>; <span class="citation-item">Ames, 2019</span>)</span>.</p>
<p><span class="highlight" data-annotation="${ANNOTATION}">a highlight</span>, <span class="underline" data-annotation="${ANNOTATION}">an underline</span>, <span style="color: #ff2020">red</span>, <span style="background-color: #ffd40080">marked</span> and <u>underlined</u>.</p>
<table>
<tbody>
<tr><th><p>A</p></th><th><p>B</p></th></tr>
<tr><td><p>1</p></td><td><p>2</p></td></tr>
</tbody>
</table>
</div>`;

describe('a Zotero note as Markdown', () => {
  it('reads every kind of thing a note holds into Pandoc Markdown', () => {
    const r = noteToMarkdown(pandocMarkdown, NOTE, keyOf);
    expect(r.version).toBe(10);
    expect(r.lost).toEqual([]);
    expect(r.cites).toEqual([HALL, AMES]);
    const md = r.markdown;
    expect(md).toContain('# Reading notes');
    expect(md).toContain('Plain, **bold**, *italic*, ~~struck~~, x^2^, H~2~O, `code`, [a link](https://example.org/).');
    expect(md).toMatch(/- one\n- two/);
    expect(md).toContain('3. three');
    expect(md).toContain('> quoted');
    expect(md).toMatch(/```\nlet x = 1;\nlet y = 2;\n```/);
    expect(md).toContain('Inline $e^{i\\pi}$ maths.');
    expect(md).toContain('$$\n\\int_0^1 x\\,dx\n$$');
    expect(md).toContain('As shown [see @hall2017, p. 3; @ames2019].');
    expect(md).toContain(`[a highlight]{.highlight data-annotation="${ANNOTATION}"}`);
    expect(md).toContain(`[an underline]{.underline-annotation data-annotation="${ANNOTATION}"}`);
    expect(md).toContain('[red]{style="color: #ff2020"}');
    expect(md).toContain('[marked]{style="background-color: #ffd40080"}');
    expect(md).toContain('[underlined]{.underline}');
    expect(md).toMatch(/\| A +\| B +\|/);
  });

  it('goes to a document and back unchanged', () => {
    const r = roundTrip(pandocMarkdown, NOTE, keyOf, w);
    expect(r.why).toEqual([]);
    expect(r.same).toBe(true);
  });

  it('nests what Zotero nests in one span: colour within a highlight', () => {
    const md = noteToMarkdown(pandocMarkdown, `<div data-schema-version="9"><p><span class="highlight" data-annotation="${ANNOTATION}">high <span style="color: #ff2020">red</span></span></p></div>`, keyOf).markdown;
    // The space at the end of a span goes after it, as Pandoc writes spans.
    expect(md).toContain(`[high]{.highlight data-annotation="${ANNOTATION}"} [red]{.highlight data-annotation="${ANNOTATION}" style="color: #ff2020"}`);
  });

  it('says what a document cannot hold the same, and does not call such a note the same both ways', () => {
    const cases: [string, string][] = [
      ['<div data-schema-version="9"><p style="text-align: center">centred</p></div>', 'aligned or indented paragraphs'],
      ['<div data-schema-version="9"><p dir="rtl">שלום</p></div>', 'text set right to left'],
      ['<div data-schema-version="9"><table><tbody><tr><td colspan="2"><p>x</p></td></tr></tbody></table></div>', 'merged table cells'],
      ['<div data-schema-version="9"><p><img src="https://example.org/map.png" alt="a map"></p></div>', 'an image that is not one of its own attachments'],
      [`<div data-schema-version="9"><p><span class="citation" data-citation="${enc({ citationItems: [{ uris: ['http://zotero.org/users/1/items/GONE0001'] }], properties: {} })}">(Gone, 2001)</span></p></div>`, 'a citation of an item none of your libraries has'],
      ['<div data-schema-version="11"><p>From a later Zotero</p></div>', 'a note saved by a version of Zotero’s editor this does not know (11)'],
    ];
    for (const [html, why] of cases) {
      expect(noteToMarkdown(pandocMarkdown, html, keyOf).lost).toContain(why);
      expect(roundTrip(pandocMarkdown, html, keyOf, w).same).toBe(false);
    }
    // A citation of an item not known is kept as the text Zotero shows, not dropped.
    expect(noteToMarkdown(pandocMarkdown, cases[4]![0], keyOf).markdown).toContain('(Gone, 2001)');
  });

  it('takes a note from an older editor of Zotero’s as one that goes both ways, its form written as Zotero writes notes now, as Zotero itself does once it is edited (0234)', () => {
    // As Zotero 5 kept a note brought in from Evernote: no schema version, divs for paragraphs, bold by its style.
    const html = '<div class="zotero-note znv1"><div><strong>Reading notes</strong></div>\n<div> </div>\n'
      + '<div><span style="font-weight: bold;">## 1 - Everything you need to know</span></div>\n'
      + '<div>Story of <span style="font-style: italic;">Niklas Luhmann</span>.</div>\n'
      + '<ol>\n<li>\n<div>Make fleeting notes.</div>\n</li>\n</ol>\n'
      + '<div><div class="csl-bib-body" style="margin-left: 2em; text-indent: -2em;"><div class="csl-entry">Latour, Bruno. “Visualization and Cognition.” <em>Knowledge and Society</em> 6 (1986).</div></div></div></div>';
    const read = noteToMarkdown(pandocMarkdown, html, keyOf);
    expect(read.lost).toEqual([OLDER_EDITOR]);
    expect(read.markdown).toContain('**## 1 - Everything you need to know**');
    expect(read.markdown).toContain('Story of *Niklas Luhmann*.');
    expect(roundTrip(pandocMarkdown, html, keyOf, w)).toMatchObject({ same: true, why: [] });
    const written = markdownToNote(pandocMarkdown, read.markdown, w).html;
    expect(written).toMatch(/^<div data-schema-version="\d+">/);
    expect(written).toContain('<p><strong>## 1 - Everything you need to know</strong></p>');
    expect(written).toContain('<p>Latour, Bruno. “Visualization and Cognition.” <em>Knowledge and Society</em> 6 (1986).</p>');
    // Bold by a weight below bold is not bold.
    expect(noteToMarkdown(pandocMarkdown, '<div data-schema-version="9"><p><span style="font-weight: 400">plain</span></p></div>', keyOf).markdown).toBe('plain\n');
  });

  it('takes an empty note (one just started, 0239) as nothing, from no editor older or newer: it loses nothing, and goes both ways', () => {
    expect(noteToMarkdown(pandocMarkdown, '', keyOf)).toMatchObject({ markdown: '', lost: [] });
    expect(roundTrip(pandocMarkdown, '', keyOf, w)).toMatchObject({ same: true, why: [] });
    expect(markdownToNote(pandocMarkdown, '', w).html).toBe('');
  });

  it('keeps its own images, by their attachments’ keys and sizes, shown where it is told, and back the same', () => {
    const html = '<div data-schema-version="9">\n<p>A map: <img alt="the river" width="300" data-attachment-key="IMG00001"></p>\n</div>';
    const r = noteToMarkdown(pandocMarkdown, html, keyOf, { imageSrc: (key) => `notes.md.files/${key}.png` });
    expect(r.lost).toEqual([]);
    expect(r.markdown).toBe('A map: ![the river](notes.md.files/IMG00001.png){data-attachment-key="IMG00001" width=300}\n');
    expect(markdownToNote(pandocMarkdown, r.markdown, w).html).toBe('<div data-schema-version="8">\n<p>A map: <img alt="the river" width="300" data-attachment-key="IMG00001"></p>\n</div>');
    expect(roundTrip(pandocMarkdown, html, keyOf, w)).toMatchObject({ same: true, why: [] });
    // One added here, with no attachment of the note's: not sent as the nearest thing.
    expect(markdownToNote(pandocMarkdown, '![a new one](notes.md.files/new.png)\n', w).cannot).toEqual(['an image added here, which Kuraa cannot yet send to Zotero']);
  });

  it('reads an empty note as nothing, and writes nothing as an empty note', () => {
    expect(noteToMarkdown(pandocMarkdown, '', keyOf).markdown).toBe('');
    expect(noteToMarkdown(pandocMarkdown, '<div data-schema-version="9"></div>', keyOf).markdown).toBe('');
    expect(markdownToNote(pandocMarkdown, '', w).html).toBe('');
  });
});

describe('a document as a Zotero note', () => {
  it('is written as Zotero’s editor saves notes, its citations by address, their items’ data with them', () => {
    const r = markdownToNote(pandocMarkdown, '# Notes\n\nAs shown [see @hall2017, p. 3].\n', w);
    expect(r.cannot).toEqual([]);
    expect(r.html).toMatch(/^<div data-schema-version="8" data-citation-items="[^"]+">\n<h1>Notes<\/h1>\n<p>As shown <span class="citation" data-citation="[^"]+">\(<span class="citation-item">see Hall, 2017, p\. 3<\/span>\)<\/span>\.<\/p>\n<\/div>$/);
    const data = JSON.parse(decodeURIComponent(/data-citation="([^"]+)"/.exec(r.html)![1]!));
    expect(data).toEqual({ citationItems: [{ uris: [HALL], locator: '3', label: 'page', prefix: 'see' }], properties: {} });
    const items = JSON.parse(decodeURIComponent(/data-citation-items="([^"]+)"/.exec(r.html)![1]!));
    expect(items).toEqual([{ uris: [HALL], itemData: expect.objectContaining({ title: 'The City as a Refuge' }) }]);
  });

  it('says the version Zotero would: 9 with maths, 10 with an underline annotation', () => {
    expect(markdownToNote(pandocMarkdown, '$x$\n', w).html).toMatch(/^<div data-schema-version="9">/);
    expect(markdownToNote(pandocMarkdown, `[u]{.underline-annotation data-annotation="${ANNOTATION}"}\n`, w).html).toMatch(/^<div data-schema-version="10">/);
  });

  it('says what a note cannot hold, and leaves it out rather than write the nearest thing', () => {
    const md = [
      'A footnote.[^1]', '', '[^1]: The note.', '',
      '::: aside', 'A div.', ':::', '',
      'Term', ':   Its definition.', '',
      'As @hall2017 says, and [@smith1999].', '',
      '```r', 'x <- 1', '```', '',
      '- [ ] a task', '',
      '[styled]{.big}', '',
    ].join('\n');
    const r = markdownToNote(pandocMarkdown, md, w);
    expect(r.cannot).toEqual(expect.arrayContaining([
      'a footnote', 'a fenced div (::: …)', 'a definition list',
      'a citation in the running text (@key), which a note writes in parentheses',
      'a citation of @smith1999, which is not from your libraries',
      'a code block’s language', 'a task’s box', 'a span with attributes a note cannot hold',
    ]));
    expect(r.html).not.toContain('The note.');
  });
});
