// What the graph draws (0572): the graph of links and the graph of codes, as the filters and the folder shown make them.
import { describe, expect, it } from 'vitest';
import { graphOf } from '../src/index.js';
import { codesGraph, groupColour, linksGraph, localGraph, matches, type Around, type Coding, type Filters, type GraphNode, type Workspace } from '../src/model.js';
import { defaults, LOCAL, localWhich, readView, viewOf, withLocalWhich, withView } from '../src/settings.js';

const LINKS: Filters = defaults('links').filters;
const CODES: Filters = defaults('codes').filters;

const ws: Workspace = {
  documents: [
    { path: 'a.md', title: 'Alpha' },
    { path: 'b.md', title: 'Beta' },
    { path: 'notes/c.md', title: null },
    { path: 'notes/lonely.md', title: 'Lonely' },
  ],
  links: [
    { from: 'a.md', to: 'b.md' },
    { from: 'b.md', to: 'a.md' },
    { from: 'a.md', to: 'notes/c.md' },
    { from: 'a.md', to: 'pic.png' },
    { from: 'b.md', to: 'gone.md' },
    { from: 'b.md', to: 'notes' },
  ],
  files: ['a.md', 'b.md', 'notes/c.md', 'notes/lonely.md', 'pic.png'],
};

const ids = (g: { nodes: { id: string }[] }) => g.nodes.map((n) => n.id).sort();
const weight = (g: { nodes: { id: string; weight: number }[] }, id: string) => g.nodes.find((n) => n.id === id)?.weight;

describe('the graph of links', () => {
  it('shows documents, their links, and what is linked to with nothing there; a folder linked to is no node', () => {
    const g = linksGraph(ws, null, LINKS);
    expect(ids(g)).toEqual(['a.md', 'b.md', 'gone.md', 'notes/c.md', 'notes/lonely.md']);
    expect(g.nodes.find((n) => n.id === 'gone.md')?.kind).toBe('missing');
    // A document with no title is called by its file's name.
    expect(g.nodes.find((n) => n.id === 'notes/c.md')?.label).toBe('c');
    // Its size: the other nodes it links with (a and b link both ways: one neighbour).
    expect(weight(g, 'a.md')).toBe(2);
    expect(weight(g, 'b.md')).toBe(2);
    expect(weight(g, 'notes/lonely.md')).toBe(0);
  });

  it('leaves out orphans, and missing files, and takes in attachments, as asked', () => {
    expect(ids(linksGraph(ws, null, { ...LINKS, orphans: false, existingOnly: true }))).toEqual(['a.md', 'b.md', 'notes/c.md']);
    const g = linksGraph(ws, null, { ...LINKS, attachments: true });
    expect(g.nodes.find((n) => n.id === 'pic.png')?.kind).toBe('file');
  });

  it('shows a folder alone, links out of it left out', () => {
    expect(ids(linksGraph(ws, null, LINKS, { folder: 'notes', selection: null }))).toEqual(['notes/c.md', 'notes/lonely.md']);
    expect(ids(linksGraph(ws, null, { ...LINKS, orphans: false }, { folder: '', selection: ['a.md', 'notes/'] }))).toEqual(['a.md', 'notes/c.md']);
  });

  it('keeps what a search finds, by name or path', () => {
    expect(ids(linksGraph(ws, null, { ...LINKS, search: 'alp' }))).toEqual(['a.md']);
    expect(ids(linksGraph(ws, null, { ...LINKS, search: 'path:notes/' }))).toEqual(['notes/c.md', 'notes/lonely.md']);
    expect(matches({ label: 'Beta', path: 'b.md' }, 'path:beta')).toBe(false);
  });

  it('shows the codes documents are coded with, where asked', () => {
    const coding: Coding = { codes: [{ id: 'k1', label: 'Trust', color: '#ff0000' }], coded: [{ path: 'a.md', codings: [{ code: 'k1', at: { from: 0, to: 4 }, whole: false }, { code: 'k1', at: null, whole: true }] }] };
    const g = linksGraph(ws, coding, { ...LINKS, codes: true });
    expect(g.nodes.find((n) => n.id === 'code:k1')).toMatchObject({ kind: 'code', label: 'Trust', color: '#ff0000' });
    expect(g.links.find((l) => l.target === 'code:k1')).toMatchObject({ source: 'a.md', kind: 'coded', weight: 2 });
    expect(ids(linksGraph(ws, coding, LINKS))).not.toContain('code:k1');
  });
});

describe('the graph of codes', () => {
  const coding: Coding = {
    codes: [
      { id: 'top', label: 'Themes' },
      { id: 'k1', label: 'Trust', broader: 'top' },
      { id: 'k2', label: 'Doubt', broader: 'top' },
      { id: 'k3', label: 'Care' },
      { id: 'unused', label: 'Unused' },
    ],
    coded: [
      {
        path: 'a.md',
        codings: [
          { code: 'k1', at: { from: 0, to: 10 }, whole: false },
          { code: 'k2', at: { from: 5, to: 15 }, whole: false },
          { code: 'k3', at: { from: 20, to: 30 }, whole: false },
        ],
      },
      { path: 'notes/c.md', codings: [{ code: 'k1', at: null, whole: true }, { code: 'k3', at: { from: 1, to: 2 }, whole: false }, { code: 'gone', at: null, whole: true }] },
    ],
  };

  it('links documents to their codes, and each code to the one it is under', () => {
    const g = codesGraph(ws, coding, CODES);
    expect(ids(g)).toEqual(['a.md', 'code:k1', 'code:k2', 'code:k3', 'code:top', 'notes/c.md']);
    // A code's size: its codings.
    expect(weight(g, 'code:k1')).toBe(2);
    expect(g.links.filter((l) => l.kind === 'broader').map((l) => `${l.source}>${l.target}`).sort()).toEqual(['code:k1>code:top', 'code:k2>code:top']);
    expect(ids(codesGraph(ws, coding, { ...CODES, tree: false }))).not.toContain('code:top');
  });

  it('shows unused codes with orphans', () => {
    expect(ids(codesGraph(ws, coding, { ...CODES, tree: false, orphans: true }))).toContain('code:unused');
  });

  it('links codes used together, in one passage or one document, without documents', () => {
    const passage = codesGraph(ws, coding, { ...CODES, documents: false, tree: false });
    const pairs = (g: typeof passage) => Object.fromEntries(g.links.map((l) => [`${l.source}+${l.target}`, l.weight]));
    // k1 and k2 overlap in a.md; c.md coded k1 as a whole, so k1 is with k3 there.
    expect(pairs(passage)).toEqual({ 'code:k1+code:k2': 1, 'code:k1+code:k3': 1 });
    const document = codesGraph(ws, coding, { ...CODES, documents: false, tree: false, together: 'document' });
    expect(pairs(document)).toEqual({ 'code:k1+code:k2': 1, 'code:k1+code:k3': 2, 'code:k2+code:k3': 1 });
  });

  it('keeps, for a search, the documents coded with a code found, and a document found’s codes', () => {
    expect(ids(codesGraph(ws, coding, { ...CODES, tree: false, search: 'doubt' }))).toEqual(['a.md', 'code:k2']);
    expect(ids(codesGraph(ws, coding, { ...CODES, tree: false, search: 'path:notes' }))).toEqual(['code:k1', 'code:k3', 'notes/c.md']);
  });

  it('shows a document’s codes, and the other documents coded with them, around it', () => {
    const g = localGraph(codesGraph(ws, coding, { ...CODES, tree: false }), { id: 'a.md', kind: 'document', label: 'Alpha', path: 'a.md', color: null, weight: 0 }, { depth: 2, incoming: false, outgoing: false, neighbours: false });
    expect(ids(g)).toEqual(['a.md', 'code:k1', 'code:k2', 'code:k3', 'notes/c.md']);
    expect(g.links.filter((l) => l.source === 'notes/c.md').map((l) => l.target).sort()).toEqual(['code:k1', 'code:k3']);
  });

  it('shows a folder’s codings alone', () => {
    expect(ids(codesGraph(ws, coding, { ...CODES, tree: false }, { folder: 'notes', selection: null }))).toEqual(['code:k1', 'code:k3', 'notes/c.md']);
  });
});

describe('the local graph', () => {
  // w → x → y → z; x → v → y; alone links with nothing.
  const chain: Workspace = {
    documents: ['x', 'y', 'z', 'w', 'v', 'alone'].map((d) => ({ path: `${d}.md`, title: d.toUpperCase() })),
    links: [
      { from: 'x.md', to: 'y.md' },
      { from: 'y.md', to: 'z.md' },
      { from: 'w.md', to: 'x.md' },
      { from: 'x.md', to: 'v.md' },
      { from: 'v.md', to: 'y.md' },
    ],
    files: ['x.md', 'y.md', 'z.md', 'w.md', 'v.md', 'alone.md'],
  };
  const whole = linksGraph(chain, null, { ...LINKS, orphans: true });
  const node = (path: string): GraphNode => ({ id: path, kind: 'document', label: path, path, color: null, weight: 0 });
  const around = (o: Partial<Around> = {}): Around => ({ depth: 1, incoming: true, outgoing: true, neighbours: false, ...o });
  const pairs = (g: { links: { source: string; target: string }[] }) => g.links.map((l) => `${l.source}>${l.target}`).sort();

  it('shows a document and what it links with, by the links it was reached by', () => {
    const g = localGraph(whole, node('x.md'), around());
    expect(ids(g)).toEqual(['v.md', 'w.md', 'x.md', 'y.md']);
    expect(pairs(g)).toEqual(['w.md>x.md', 'x.md>v.md', 'x.md>y.md']);
    // Each keeps its size in the whole graph.
    expect(weight(g, 'y.md')).toBe(3);
  });

  it('draws the links between its neighbours too, where asked', () => {
    expect(pairs(localGraph(whole, node('x.md'), around({ neighbours: true })))).toEqual(['v.md>y.md', 'w.md>x.md', 'x.md>v.md', 'x.md>y.md']);
  });

  it('follows links out of it, or into it, as asked', () => {
    expect(ids(localGraph(whole, node('x.md'), around({ incoming: false })))).toEqual(['v.md', 'x.md', 'y.md']);
    expect(ids(localGraph(whole, node('x.md'), around({ outgoing: false })))).toEqual(['w.md', 'x.md']);
  });

  it('reaches further with depth, and keeps the document through a search', () => {
    const g = localGraph(whole, node('x.md'), around({ depth: 2 }));
    expect(ids(g)).toEqual(['v.md', 'w.md', 'x.md', 'y.md', 'z.md']);
    expect(pairs(g)).toContain('y.md>z.md');
    expect(ids(localGraph(whole, node('x.md'), around({ depth: 2 }), 'Z'))).toEqual(['x.md', 'z.md']);
  });

  it('shows a document alone where nothing links with it, or the graph has it not', () => {
    expect(localGraph(whole, node('alone.md'), around())).toEqual({ nodes: [{ ...whole.nodes.find((n) => n.id === 'alone.md')! }], links: [] });
    expect(localGraph(whole, node('elsewhere.md'), around())).toEqual({ nodes: [node('elsewhere.md')], links: [] });
  });
});

describe('the host’s graph', () => {
  it('follows doc: links to the document carrying the id, each link once, none to itself', () => {
    const doc = (path: string, id: string | null, links: { href: string; id: string | null; path: string | null }[]) => ({ path, id, title: path, fields: {}, headings: [], links });
    const g = graphOf(
      [
        doc('a.md', 'aaa', [{ href: 'doc:bbb', id: 'bbb', path: null }, { href: 'b.md', id: null, path: 'b.md' }, { href: 'doc:aaa', id: 'aaa', path: null }, { href: 'doc:nope', id: 'nope', path: null }, { href: 'https://x', id: null, path: null }]),
        doc('b.md', 'bbb', []),
      ],
      ['a.md', 'b.md'],
    );
    expect(g.links).toEqual([{ from: 'a.md', to: 'b.md' }]);
  });

  it('follows a header’s links too (Khaani’s from:), and sends its fields as words', () => {
    const doc = (path: string, id: string | null, fields: Record<string, unknown>, links: { href: string; id: string | null; path: string | null }[] = []) => ({ path, id, title: path, fields: fields as never, headings: [], links });
    const g = graphOf(
      [
        doc('memo.md', 'mmm', { 'khaani-type': 'field-memo', from: ['doc:obs1', '<doc:obs2>', 'doc:gone', 'doc:mmm'], 'kuraa-document-id': 'mmm' }, [{ href: 'doc:obs1', id: 'obs1', path: null }]),
        doc('obs/one.md', 'obs1', { 'khaani-type': 'observation', source: 'papers/x.pdf', note: 'just words', rating: 3, nested: { a: 'doc:obs2' } }),
        doc('obs/two.md', 'obs2', { 'khaani-type': 'observation', see: 'obs/one.md' }),
      ],
      ['memo.md', 'obs/one.md', 'obs/two.md', 'papers/x.pdf'],
    );
    expect(g.links).toEqual([
      { from: 'memo.md', to: 'obs/one.md' },
      { from: 'memo.md', to: 'obs/two.md' },
      { from: 'obs/one.md', to: 'papers/x.pdf' },
      { from: 'obs/two.md', to: 'obs/one.md' },
    ]);
    expect(g.documents[1]!.fields).toEqual({ 'khaani-type': ['observation'], source: ['papers/x.pdf'], note: ['just words'], rating: ['3'] });
  });
});

describe('a header’s fields in a search', () => {
  const memo = { label: 'The market', path: 'k/memo.md', fields: { 'khaani-type': ['field-memo'], Status: ['Draft', 'Late'] } };
  it('finds [field] and [field:words], case aside, a document’s alone', () => {
    expect(matches(memo, '[khaani-type]')).toBe(true);
    expect(matches(memo, '[khaani-type:field-memo]')).toBe(true);
    expect(matches(memo, '[KHAANI-TYPE:memo]')).toBe(true);
    expect(matches(memo, '[khaani-type:observation]')).toBe(false);
    expect(matches(memo, '[status:late]')).toBe(true);
    expect(matches(memo, '[status:"draft"]')).toBe(true);
    expect(matches(memo, '[code]')).toBe(false);
    expect(matches({ label: 'Trust', path: null }, '[khaani-type]')).toBe(false);
  });
  it('joins a field in brackets with words or a path', () => {
    expect(matches(memo, '[khaani-type:memo] market')).toBe(true);
    expect(matches(memo, '[khaani-type:memo] harbour')).toBe(false);
    expect(matches(memo, '[khaani-type:memo] path:k/')).toBe(true);
    expect(groupColour([{ query: '[khaani-type:observation]', color: '#111111' }, { query: '[khaani-type:memo]', color: '#222222' }], memo)).toBe('#222222');
  });
  it('lets the graph of links be searched by kind', () => {
    const kinds: Workspace = { documents: [{ path: 'o.md', title: 'O', fields: { 'khaani-type': ['observation'] } }, { path: 'm.md', title: 'M', fields: { 'khaani-type': ['field-memo'] } }], links: [{ from: 'm.md', to: 'o.md' }], files: ['o.md', 'm.md'] };
    expect(ids(linksGraph(kinds, null, { ...LINKS, search: '[khaani-type:observation]' }))).toEqual(['o.md']);
  });
});

describe('groups and settings', () => {
  it('colours a node by the first group that finds it', () => {
    const groups = [{ query: 'path:notes', color: '#111111' }, { query: 'c', color: '#222222' }, { query: '', color: '#333333' }];
    expect(groupColour(groups, { label: 'c', path: 'notes/c.md' })).toBe('#111111');
    expect(groupColour(groups, { label: 'Care', path: null })).toBe('#222222');
    expect(groupColour(groups, { label: 'Alpha', path: 'a.md' })).toBeNull();
  });

  it('reads what is kept, anything missing or wrong its default', () => {
    expect(readView(undefined, 'codes')).toEqual(defaults('codes'));
    const v = readView({ filters: { orphans: false, together: 'nonsense' }, display: { nodeSize: 99 }, groups: [{ query: 'x', color: 'red' }], open: ['forces', 'bogus'] }, 'links');
    expect(v.filters.orphans).toBe(false);
    expect(v.filters.together).toBe('passage');
    expect(v.display.nodeSize).toBe(3);
    expect(v.groups).toEqual([{ query: 'x', color: '#8a7cf6' }]);
    expect(v.open).toEqual(['forces']);
  });

  it('keeps the local graph’s apart, with its own defaults, and which graph it shows', () => {
    const local = readView(undefined, 'codes', true);
    expect(local.around).toEqual({ depth: 2, incoming: true, outgoing: true, neighbours: false });
    expect(local.filters.tree).toBe(false);
    expect(readView({ around: { depth: 9 } }, 'links', true).around.depth).toBe(5);
    expect(readView({ around: { depth: 2.6, incoming: 'no' } }, 'links', true).around).toMatchObject({ depth: 3, incoming: true });
    let yours = withView({}, LOCAL, 'links', { ...defaults('links', true), around: { ...defaults('links', true).around, depth: 4 } });
    yours = withLocalWhich(yours, 'codes');
    expect(localWhich(yours)).toBe('codes');
    expect(viewOf(yours, LOCAL, 'links').around.depth).toBe(4);
    expect(viewOf(yours, LOCAL, 'codes').around.depth).toBe(2);
    expect(localWhich({})).toBe('links');
  });
});
