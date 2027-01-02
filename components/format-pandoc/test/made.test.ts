// What a document makes where it is written (0499): its contents, its lists of figures and tables, its references,
// listed in the editor as renders list them; a glossary's terms, referred to as `@gls-term`; definition lists typed as
// Pandoc writes them.
import { describe, expect, it } from 'vitest';
import type { Node as PMNode } from 'prosemirror-model';
import { EditorState, TextSelection, type Command, type Transaction } from 'prosemirror-state';
import { pandocMarkdown as md } from '../src/index.js';
import { CROSSREF_KINDS, crossrefsOf, crossrefText, glossaryId } from '../src/crossrefs.js';
import { madeKind } from '../src/divs.js';
import { citedKeys, madeEntries, madeSignature, untitled } from '../src/editor/made.js';
import { definitionEnter, definitionRule } from '../src/editor/deflists.js';
import { divOnEnter } from '../src/editor/blockdivs.js';
import { toggleIndexed } from '../src/editor/looks.js';
import { citationLabel, type Bibliography } from '../src/editor/citations.js';
import { glossaryId as renderGlossaryId, KINDS } from '../../render-pandoc/src/crossrefs.js';

const parse = (src: string) => md.parse(src).doc;
const out = (doc: PMNode) => md.serialize(doc);

function divAt(doc: PMNode, attrs: string): number {
  let at = -1;
  doc.descendants((n, pos) => {
    if (at < 0 && n.type.name === 'fenced_div' && n.attrs.attrs === attrs) at = pos;
    return at < 0;
  });
  return at;
}

/** A state with the cursor at the end of the textblock holding `text`. */
function at(src: string, text: string): EditorState {
  const doc = parse(src);
  let pos = -1;
  doc.descendants((n, p) => {
    if (pos < 0 && n.isTextblock && n.textContent.includes(text)) pos = p + n.nodeSize - 1;
    return pos < 0;
  });
  return EditorState.create({ doc, selection: TextSelection.create(doc, pos) });
}

function run(state: EditorState, cmd: Command): EditorState {
  let next = state;
  expect(cmd(state, (tr) => (next = state.apply(tr)))).toBe(true);
  return next;
}

const DOC = [
  '::: toc', ':::', '',
  '# Arrival', '', 'As [@doe; @fig-a] and @hall, and @doe again.', '',
  '![A](a.png){#fig-a}', '',
  '## Boats {.unlisted}', '',
  '::: {.callout-note}', '## Aside', 'Not listed.', ':::', '',
  '::: {#thm-a}', '## Line', 'A line.', ':::', '',
  '### Deep', '', '#### Too deep', '',
  '# References', '', '::: {#refs}', ':::', '',
  '::: lof', ':::', '',
].join('\n');

describe('what the document makes', () => {
  it('reads which kind a div is', () => {
    expect(madeKind('{#refs}')).toBe('refs');
    expect(madeKind('toc')).toBe('toc');
    expect(madeKind('{.lot}')).toBe('lot');
    expect(madeKind('glossary')).toBe('glossary');
    expect(madeKind('{#thm-a}')).toBeNull();
  });

  it('lists the contents as renders do: levels 1 to 3, not unlisted, not a callout’s nor a theorem’s name', () => {
    const doc = parse(DOC);
    expect(madeEntries(doc, 'toc').map((e) => [e.level, e.text])).toEqual([[1, 'Arrival'], [3, 'Deep'], [1, 'References']]);
    expect(madeEntries(doc, 'lof').map((e) => e.text)).toEqual(['Figure 1: A']);
    expect(madeEntries(doc, 'lot')).toEqual([]);
  });

  it('lists the works cited, by author, those not in the bibliography after them', () => {
    const doc = parse(DOC);
    expect(citedKeys(doc)).toEqual(['doe', 'hall']);
    const bib = { entries: new Map([['hall', { key: 'hall', authors: ['Hall'], year: '2017', title: 'Refuge' }], ['zed', { key: 'zed', authors: ['Zed'], year: '1', title: 'Z' }]]), loaded: true } as unknown as Bibliography;
    expect(madeEntries(doc, 'refs', bib).map((e) => e.text)).toEqual(['Hall (2017) Refuge', '@doe']);
  });

  it('has a title of its own when it holds one or a heading is before it, and changes its signature as its list does', () => {
    const doc = parse(DOC);
    expect(untitled(doc, divAt(doc, 'toc'))).toBe(true);
    expect(untitled(doc, divAt(doc, '{#refs}'))).toBe(false);
    expect(untitled(parse('::: toc\n## Contents\n:::\n'), 0)).toBe(false);
    const before = madeSignature(doc, 'toc', divAt(doc, 'toc'));
    const more = parse(`${DOC}\n# Later\n`);
    expect(madeSignature(more, 'toc', divAt(more, 'toc'))).not.toBe(before);
    expect(madeSignature(parse(DOC.replace('Not listed.', 'Still not listed.')), 'toc', divAt(doc, 'toc'))).toBe(before);
  });

  it('`::: references`, `::: contents`, `::: figures` and Enter: made where they are', () => {
    expect(out(run(at('::: references\n', '::: references'), divOnEnter).doc)).toBe('::: {#refs}\n\n:::\n');
    expect(out(run(at('::: contents\n', '::: contents'), divOnEnter).doc)).toBe('::: toc\n\n:::\n');
    expect(out(run(at('::: figures\n', '::: figures'), divOnEnter).doc)).toBe('::: lof\n\n:::\n');
  });
});

describe('a glossary', () => {
  const GLOSSARY = 'See @gls-mean-free-path and [-@gls-entropy].\n\n::: glossary\nMean free path\n: How far.\n\nEntropy\n: Disorder.\n:::\n';

  it('makes each term a label, referred to by its words, as renders label it', () => {
    const refs = crossrefsOf(parse(GLOSSARY));
    expect(refs.get('gls-mean-free-path')).toMatchObject({ kind: 'gls', caption: 'Mean free path' });
    expect(crossrefText(refs.get('gls-entropy')!)).toBe('Entropy');
    expect(citationLabel('@gls-mean-free-path', { entries: new Map(), loaded: true } as unknown as Bibliography, refs).label).toBe('Mean free path');
    for (const term of ['Mean free path', 'Élan vital', 'p-value', '  ']) expect(glossaryId(term)).toBe(renderGlossaryId(term));
    expect(glossaryId('Élan vital')).toBe('gls-elan-vital');
    expect(KINDS).toEqual(CROSSREF_KINDS);
  });
});

describe('definition lists, typed', () => {
  const rule = definitionRule(md.schema)!;
  /** `: ` typed at the start of the paragraph holding `:`. */
  const typeColon = (s: EditorState): EditorState => {
    const end = s.selection.from;
    const tr = (rule as unknown as { handler: (st: EditorState, m: RegExpMatchArray, a: number, b: number) => Transaction | null }).handler(s, ': '.match(/^:\s$/)!, end - 1, end);
    expect(tr).not.toBeNull();
    return s.apply(tr!);
  };

  it('a term, then `: `: the term and its meaning; another joins the list', () => {
    // As typed: two paragraphs (the file's `Term` / `:` would be read as a list already).
    const p = (text: string) => md.schema.nodes.paragraph!.create(null, md.schema.text(text));
    const doc = md.schema.nodes.doc!.create(null, [p('Entropy'), p(':')]);
    const s = typeColon(EditorState.create({ doc, selection: TextSelection.create(doc, doc.content.size - 1) }));
    expect(out(s.doc)).toBe('Entropy\n:   \n');
    const typed = s.apply(s.tr.insertText('Disorder.'));
    expect(out(typed.doc)).toBe('Entropy\n:   Disorder.\n');
    const more = typed.apply(typed.tr.insert(typed.doc.content.size, [p('Atom'), p(':')]));
    const again = typeColon(more.apply(more.tr.setSelection(TextSelection.create(more.doc, more.doc.content.size - 1))));
    expect(again.doc.childCount).toBe(1);
    expect(out(again.doc)).toBe('Entropy\n:   Disorder.\n\nAtom\n:   \n');
  });

  it('Enter: from a term to its meaning, from an empty line to the next term, out from an empty term', () => {
    const s = at('Entropy\n:   Disorder.\n', 'Entropy');
    const inDef = run(s, definitionEnter);
    expect(inDef.selection.$from.node(inDef.selection.$from.depth - 1).type.name).toBe('dl_def');
    const end = at('Entropy\n:   Disorder.\n', 'Disorder.');
    const split = end.apply(end.tr.split(end.selection.from));
    const next = run(split, definitionEnter);
    expect(next.selection.$from.parent.type.name).toBe('dl_term');
    const typed = next.apply(next.tr.insertText('Atom'));
    expect(out(run(run(typed, definitionEnter), (st, d) => (d?.(st.tr.insertText('Small.')), true)).doc)).toBe('Entropy\n:   Disorder.\n\nAtom\n:   Small.\n');
    const left = run(next, definitionEnter);
    expect(left.selection.$from.parent.type.name).toBe('paragraph');
    expect(left.selection.$from.depth).toBe(1);
    expect(out(left.doc)).toBe('Entropy\n:   Disorder.\n');
  });
});

describe('an index of the terms marked (1159)', () => {
  const src = 'The [harbour]{.index}, an [old **boat**]{.index entry="Boats, old"}.\n\nThe [Harbour]{.index} again.\n\n::: index\n\n:::\n';

  it('lists each once, in order, and how many times it is marked', () => {
    const doc = parse(src);
    expect(madeKind('index')).toBe('index');
    expect(madeEntries(doc, 'index').map((e) => e.text)).toEqual(['Boats, old', 'harbour (2)']);
    expect(doc.textBetween(madeEntries(doc, 'index')[1]!.pos!, madeEntries(doc, 'index')[1]!.pos! + 7)).toBe('harbour');
    expect(out(doc)).toBe(src);
  });

  it('marks the words selected, and unmarks them, the span’s other classes kept', () => {
    let state = EditorState.create({ doc: parse('A [lamp]{.red} here.\n') });
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 3, 7)));
    state = run(state, toggleIndexed);
    expect(out(state.doc)).toBe('A [lamp]{.red .index} here.\n');
    expect(out(run(state, toggleIndexed).doc)).toBe('A [lamp]{.red} here.\n');
  });
});
