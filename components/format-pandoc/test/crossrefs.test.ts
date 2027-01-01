// What a document numbers, as the editor numbers it (0501): Quarto's labels read from the document, counted by kind,
// a figure's panel's figures lettered, sections by their place; references said as what they refer to.
import { describe, expect, it } from 'vitest';
import { pandocMarkdown as md } from '../src/index.js';
import { CROSSREF_KINDS, crossrefDescription, crossrefsOf, crossrefText, crossrefWordsOf, tableCaption } from '../src/crossrefs.js';
import { citationLabel, Bibliography } from '../src/editor/citations.js';
import { KINDS, numberCrossrefs } from '../../render-pandoc/src/crossrefs.js';

const DOC = [
  '# Arrival {#sec-arrival}',
  '',
  '![The harbour](harbour.png){#fig-harbour width=50%}',
  '',
  '## Later',
  '',
  '### The boats {#sec-boats}',
  '',
  '| a | b |',
  '|---|---|',
  '| 1 | 2 |',
  '',
  ': Counts by year {#tbl-counts}',
  '',
  '$$',
  'E = mc^2',
  '$$ {#eq-energy}',
  '',
  '::: {#fig-panel layout-ncol=2}',
  '![Left](a.png){#fig-left}',
  '',
  '![Right](b.png){#fig-right}',
  '',
  'Two views',
  ':::',
  '',
  '![Unlabelled](c.png)',
  '',
  '![Third](d.png){#fig-third}',
  '',
  '::: {#thm-line}',
  'A line is straight.',
  ':::',
  '',
].join('\n');

describe('what a document numbers', () => {
  const refs = crossrefsOf(md.parse(DOC).doc);
  const said = (id: string) => crossrefText(refs.get(id)!);

  it('counts each kind through the document, labelled ones alone, a panel’s figures lettered', () => {
    expect(said('fig-harbour')).toBe('Figure 1');
    expect(said('fig-panel')).toBe('Figure 2');
    expect(said('fig-left')).toBe('Figure 2 (a)');
    expect(said('fig-right')).toBe('Figure 2 (b)');
    expect(said('fig-third')).toBe('Figure 3');
    expect(said('tbl-counts')).toBe('Table 1');
    expect(said('eq-energy')).toBe('Equation 1');
    expect(said('thm-line')).toBe('Theorem 1');
    expect(crossrefText(refs.get('eq-energy')!, true)).toBe('1');
  });

  it('numbers a section by its place among the headings', () => {
    expect(said('sec-arrival')).toBe('Section 1');
    expect(said('sec-boats')).toBe('Section 1.1.1');
  });

  it('leaves a section marked as not numbered out of the count, and says it by its title (1117)', () => {
    const doc = md.parse('# Preface {- #sec-preface}\n\n## Thanks {.unnumbered #sec-thanks}\n\n# Arrival {#sec-arrival}\n\n## Boats {#sec-boats}\n').doc;
    const text = (id: string, bare = false) => crossrefText(crossrefsOf(doc).get(id)!, bare);
    expect([text('sec-preface'), text('sec-thanks', true), text('sec-arrival'), text('sec-boats')]).toEqual(['Preface', 'Thanks', 'Section 1', 'Section 1.1']);
    expect(crossrefDescription(crossrefsOf(doc).get('sec-preface')!)).toBe('Section: Preface');
  });

  it('keeps each one’s caption: a figure’s description, a table’s caption without its label, a panel’s last paragraph', () => {
    expect(refs.get('fig-harbour')!.caption).toBe('The harbour');
    expect(refs.get('tbl-counts')!.caption).toBe('Counts by year');
    expect(refs.get('fig-panel')!.caption).toBe('Two views');
    expect(tableCaption('Table: Results {#tbl-r .wide}')).toEqual({ text: 'Results', id: 'tbl-r' });
    expect(tableCaption(': Results {.wide}')).toEqual({ text: 'Results {.wide}', id: '' });
  });

  it('says a reference as what it refers to, the bibliography’s keys as before, a label it lacks as ?@label', () => {
    const bib = new Bibliography({} as never);
    expect(citationLabel('@fig-harbour', bib, refs)).toEqual({ label: 'Figure 1', unknown: [] });
    expect(citationLabel('[@fig-left; @tbl-counts]', bib, refs)).toEqual({ label: 'Figure 2 (a), Table 1', unknown: [] });
    expect(citationLabel('[-@eq-energy]', bib, refs)).toEqual({ label: '1', unknown: [] });
    expect(citationLabel('@fig-nowhere', bib, refs)).toEqual({ label: '?@fig-nowhere', unknown: ['fig-nowhere'] });
  });

  const LISTINGS = [
    '---',
    'crossref:',
    '  fig-title: Fig.',
    '  fig-prefix: fig.',
    '  lst-prefix: ""',
    '  title-delim: " –"',
    '---',
    '',
    '![The harbour](harbour.png){#fig-harbour}',
    '',
    '```{#lst-query .sql lst-cap="Customers by year"}',
    'SELECT 1',
    '```',
    '',
    '::: {#rem-odd}',
    'It is odd.',
    ':::',
    '',
  ].join('\n');

  it('numbers a block of code with its caption, remarks as theorems, and calls each what the header says (1157)', () => {
    const doc = md.parse(LISTINGS).doc;
    const r = crossrefsOf(doc);
    expect(r.get('lst-query')).toMatchObject({ kind: 'lst', number: '1', caption: 'Customers by year' });
    expect(crossrefText(r.get('fig-harbour')!)).toBe('fig. 1');
    expect(crossrefText(r.get('lst-query')!)).toBe('1');
    expect(crossrefText(r.get('rem-odd')!)).toBe('Remark 1');
    const words = crossrefWordsOf(doc);
    expect([words.title('fig'), words.title('lst'), words.delim]).toEqual(['Fig.', 'Listing', ' –']);
    expect(md.serialize(doc)).toBe(LISTINGS);
  });

  it('numbers them so in a render too', () => {
    const str = (c: string) => ({ t: 'Str', c });
    const tree = { blocks: [
      { t: 'CodeBlock', c: [['lst-query', ['sql'], [['lst-cap', 'Customers']]], 'SELECT 1'] },
      { t: 'Para', c: [{ t: 'Cite', c: [[{ citationId: 'lst-query', citationPrefix: [], citationSuffix: [], citationMode: { t: 'AuthorInText' } }], [str('@lst-query')]] }] },
    ] };
    numberCrossrefs(tree, { format: 'html', words: { 'lst-prefix': 'listing', 'title-delim': '.' } });
    expect(tree.blocks[0]).toEqual({ t: 'Div', c: [['lst-query', ['kuraa-listing'], []], [
      { t: 'Para', c: [{ t: 'Strong', c: [str('Listing'), { t: 'Space' }, str('1.')] }, { t: 'Space' }, str('Customers')] },
      { t: 'CodeBlock', c: [['', ['sql'], []], 'SELECT 1'] },
    ]] });
    expect(tree.blocks[1]).toEqual({ t: 'Para', c: [{ t: 'Link', c: [['', [], []], [str('listing'), { t: 'Space' }, str('1')], ['#lst-query', '']] }] });
  });

  it('names the kinds as the renders name them', () => {
    expect(CROSSREF_KINDS).toEqual(KINDS);
  });

  it('writes a numbered equation back as it was written', () => {
    expect(md.serialize(md.parse('$$\nE = mc^2\n$$ {#eq-energy}\n').doc)).toBe('$$\nE = mc^2\n$$ {#eq-energy}\n');
    const math = md.parse('$$\nE = mc^2\n$$ {#eq-energy}\n').doc.firstChild!;
    expect(math.type.name).toBe('math_display');
    expect(math.attrs.attrs).toBe('{#eq-energy}');
  });
});
