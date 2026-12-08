// What a document numbers, as the editor numbers it (0496): Quarto's labels read from the document, counted by kind,
// a figure's panel's figures lettered, sections by their place; references said as what they refer to.
import { describe, expect, it } from 'vitest';
import { pandocMarkdown as md } from '../src/index.js';
import { CROSSREF_KINDS, crossrefsOf, crossrefText, tableCaption } from '../src/crossrefs.js';
import { citationLabel, Bibliography } from '../src/editor/citations.js';
import { KINDS } from '../../render-pandoc/src/crossrefs.js';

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
