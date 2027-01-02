// Notion import (0194): an HTML export recognised, its pages, subpages,
// database and links planned and written as Import writes them.
import { describe, expect, it } from 'vitest';
import { zipSync } from 'fflate';
import { parse } from 'yaml';
import { writePlan } from '@kuraa-writer/import';
import type { PlanInput, PlannedFolder, SourceEntry } from '@kuraa-writer/import/contract';
import { pandocRenderer } from '../../render-pandoc/src/index.js';
import { pandocWasm } from '../../render-pandoc/src/where.js';
import { notionColour, pageBody } from '../src/page.js';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cellValue, columnType, dateOrders, DATES_QUESTION, day, guessType, idInUrl, keyFor, localeOrder, notionId, planMarkdownExport, planNotion, readCsv, splitPage, stripId, target, toldOrder } from '../src/index.js';
import { recognizeNotion } from '../src/recognize.js';

const hex = (n: number) => n.toString(16).padStart(32, 'a');
const ROOT = 'Export-0b5c1a2e-1111-2222-3333-444455556666';
const W = hex(1), CH = hex(2), DB = hex(3), FIRST = hex(4), SECOND = hex(5);
const enc = (s: string) => encodeURIComponent(s).replace(/%2F/g, '/');
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** A page as Notion's HTML export writes one. */
const page = (title: string, body: string, props = '', icon = '') =>
  `<html><head><meta http-equiv="Content-Type" content="text/html; charset=utf-8"/><title>${title}</title><style>body{color:red}</style></head><body><article id="x" class="page sans"><header>${title === 'Chapter One' ? `<img class="page-cover-image" src="../${enc(`Writing ${W}/map.png`)}" style="object-position:center 30%"/>` : ''}${icon ? `<div class="page-header-icon undefined">${icon}</div>` : ''}<h1 class="page-title">${title}</h1><p class="page-description"></p>${props ? `<table class="properties"><tbody>${props}</tbody></table>` : ''}</header><div class="page-body">${body}</div></article></body></html>`;
const prop = (type: string, name: string, cell: string) => `<tr class="property-row property-row-${type}"><th><span class="icon property-icon"></span>${name}</th><td>${cell}</td></tr>`;
const row = (status: string, tags: string[], due: string, done: boolean, estimate: number) => [
  prop('status', 'Status', `<span class="status-value select-value-color-green"><div class="status-dot"></div>${status}</span>`.replace('status-value', 'selected-value status-value')),
  prop('multi_select', 'Tags', tags.map((t) => `<span class="selected-value select-value-color-blue">${t}</span>`).join('')),
  prop('date', 'Due date', `<time>@${due}</time>`),
  prop('checkbox', 'Done', `<div class="checkbox checkbox-${done ? 'on' : 'off'}"></div>`),
  prop('number', 'Estimate', String(estimate)),
].join('');

/** A small workspace's export: a page with a subpage, an image, a database of two rows, and a file no page shows. */
function exportFiles(): Map<string, Uint8Array> {
  const t = new TextEncoder();
  const w = `Writing ${W}`;
  const files: Record<string, string | Uint8Array> = {
    'index.html': '<html><body>the workspace’s pages</body></html>',
    [`${w}.html`]: page('Writing', [
      `<p id="b1" class="">Start with <a href="${enc(`${w}/Chapter One ${CH}.html`)}">the first chapter</a> and <span class="notion-text-equation-token"><span class="katex"><annotation encoding="application/x-tex">x^2</annotation></span></span>.</p>`,
      `<figure id="b2" class="image"><a href="${enc(`${w}/map.png`)}"><img style="width:100px" src="${enc(`${w}/map.png`)}"/></a><figcaption>The map</figcaption></figure>`,
      `<figure class="block-color-gray_background callout"><div style="font-size:1.5em"><span class="icon">💡</span></div><div style="width:100%"><p>Remember this.</p></div></figure>`,
      `<ul class="to-do-list"><li><div class="checkbox checkbox-on"></div> <span class="to-do-children-checked">Outline</span></li></ul><ul class="to-do-list"><li><div class="checkbox checkbox-off"></div> <span class="to-do-children-unchecked">Draft</span></li></ul>`,
      `<figure class="link-to-page"><a href="${enc(`${w}/Tasks ${DB}.html`)}">Tasks</a></figure>`,
      `<p>Elsewhere: <a href="https://example.org/">a site</a>, and <a href="https://www.notion.so/Chapter-One-${CH}?pvs=21">a link copied in Notion</a>.</p>`,
    ].join('')),
    [`${w}/Chapter One ${CH}.html`]: page('Chapter One', `<h2 id="h" class="">The quay</h2><p class="block-color-red">Low tide.</p><p>Boats, back to <a href="../${enc(`${w}.html`)}">the start</a>, or <a href="#h">up</a>.</p>`, '', '<span class="icon">🌊</span>'),
    [`${w}/map.png`]: PNG,
    [`${w}/stray.pdf`]: PNG,
    [`${w}/Tasks ${DB}.html`]: page('Tasks', `<table class="collection-content"><thead><tr><th>Name</th></tr></thead><tbody><tr id="r2"><td class="cell-title"><a href="${enc(`Tasks ${DB}/Second ${SECOND}.html`)}">Second</a></td></tr><tr id="r1"><td class="cell-title"><a href="${enc(`Tasks ${DB}/First ${FIRST}.html`)}">First</a></td></tr></tbody></table>`),
    [`${w}/Tasks ${DB}/First ${FIRST}.html`]: page('First', '<p>The first task.</p>', row('Done', ['a', 'b'], 'January 5, 2024', true, 3), '<img class="icon" src="picture.png"/>'),
    [`${w}/Tasks ${DB}/Second ${SECOND}.html`]: page('Second', '', row('Not started', ['b'], 'January 8, 2024', false, 5)),
  };
  return new Map(Object.entries(files).map(([p, v]) => [`${ROOT}/${p}`, typeof v === 'string' ? t.encode(v) : v]));
}

/** The host's convert: the built-in pandoc where it has been fetched, else a stand-in that keeps links, images' tokens and words. */
const convert: PlanInput['convert'] = async (name, bytes) => {
  if (pandocWasm()) {
    const s = mkdtempSync(join(tmpdir(), 'kuraa-notion-'));
    writeFileSync(join(s, name), bytes);
    const r = await pandocRenderer.convert!({ scratch: s, workspace: s, read: async () => null, timeLimitMs: 60_000, signal: new AbortController().signal, log: () => {}, status: () => {} } as never, { input: join(s, name) });
    return r.ok ? { ok: true, markdown: r.markdown!, media: [] } : { ok: false, message: r.message };
  }
  const html = new TextDecoder().decode(bytes);
  const md = html
    .replace(/<a href="([^"]*)">(.*?)<\/a>/g, '[$2]($1)')
    .replace(/<\/(p|h\d|li|blockquote)>/g, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n');
  return { ok: true, markdown: md, media: [] };
};

const ids = () => {
  let n = 0;
  return () => `id${String(++n).padStart(5, '0')}`;
};

describe('names and values', () => {
  it('reads ids from names and addresses, and names without them', () => {
    expect(notionId(`Plans ${W}.html`)).toBe(W);
    expect(notionId(`a/Plans ${W}`)).toBe(W);
    expect(notionId('Plans.html')).toBeNull();
    expect(stripId(`Plans and more ${W}.html`)).toBe('Plans and more');
    expect(idInUrl(`https://www.notion.so/Plans-${W}?pvs=4`)).toBe(W);
    expect(idInUrl('https://www.notion.so/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')).toBe('a'.repeat(32));
  });
  it('resolves addresses within the export', () => {
    expect(target('Sub%20page%20x.html#h', 'A/B.html')).toEqual({ path: 'A/Sub page x.html', anchor: 'h' });
    expect(target('../Top.html', 'A/B.html')).toEqual({ path: 'Top.html', anchor: null });
    expect(target('mailto:a@b.c', 'A.html')).toEqual({ url: 'mailto:a@b.c' });
  });
  it('reads dates as Notion writes them, as days', () => {
    expect(day('@January 5, 2024')).toBe('2024-01-05');
    expect(day('Jan 5, 2024 3:14 PM')).toBe('2024-01-05');
    expect(day('2024/01/05')).toBe('2024-01-05');
    expect(day('2024-01-05T10:00:00.000Z')).toBe('2024-01-05');
    expect(day('Next week')).toBeNull();
  });
  it('gives properties header fields and columns their kinds', () => {
    const used = new Set<string>();
    expect(keyFor('Due date', used)).toBe('due-date');
    expect(keyFor('Due date', used)).toBe('due-date-2');
    expect(keyFor('Title', used)).toBe('notion-title');
    expect(keyFor('✨', used)).toBe('property');
    expect(keyFor('Срок сдачи', used)).toBe('срок-сдачи');
    expect(columnType('date', ['2024-01-05'])).toBe('date');
    expect(columnType('date', ['2024-01-05 → 2024-01-08'])).toBe('text');
    expect(columnType('number', [3, '12%'])).toBe('text');
    expect(columnType('status', ['Done'])).toBe('select');
    expect(columnType('multi_select', [['a']])).toBe('tags');
  });
});

describe('recognising an export', () => {
  const entries = (files: Map<string, Uint8Array>): SourceEntry[] => [...files].map(([path, b]) => ({ path, size: b.length, bytes: async () => b }));

  it('takes an HTML export, without its Export- folder or the workspace’s list, named by its one page at the top', async () => {
    const r = await recognizeNotion({ name: 'abc_Export-0b5c1a2e-1111', from: 'zip', entries: entries(exportFiles()) });
    expect(r && 'files' in r).toBe(true);
    if (!r || !('files' in r)) return;
    expect(r.name).toBe('Writing');
    expect(r.files.map((f) => f.path)).toContain(`Writing ${W}.html`);
    expect(r.files.some((f) => f.path === 'index.html' || f.path.startsWith('Export-'))).toBe(false);
  });

  it('takes a newer export without the sidebar’s section it is in (`Private & Shared/`), a Mac’s leavings beside it no matter', async () => {
    const t = new TextEncoder();
    const files = new Map([
      [`Private & Shared/Slipbox ${DB}.csv`, t.encode('Name\nKriya\n')],
      [`Private & Shared/Slipbox/Kriya ${W}.md`, t.encode('# Kriya')],
      ['__MACOSX/Private & Shared/._Slipbox', new Uint8Array()],
    ]);
    const r = await recognizeNotion({ name: 'abc_ExportBlock-4fcde706', from: 'zip', entries: entries(files) });
    expect(r && 'files' in r && r.files.map((f) => f.path).sort()).toEqual([`Slipbox ${DB}.csv`, `Slipbox/Kriya ${W}.md`]);
    // A folder named with an id is a page's: kept.
    const page = new Map([[`Plans ${W}/Kriya ${CH}.md`, t.encode('# Kriya')]]);
    const p = await recognizeNotion({ name: 'x', from: 'zip', entries: entries(page) });
    expect(p && 'files' in p && p.files.map((f) => f.path)).toEqual([`Plans ${W}/Kriya ${CH}.md`]);
  });

  it('unpacks a large export’s parts', async () => {
    const inner = zipSync(Object.fromEntries([...exportFiles()].map(([p, b]) => [p, b])));
    const r = await recognizeNotion({ name: 'big', from: 'zip', entries: [{ path: `${ROOT}-Part-1.zip`, size: inner.length, bytes: async () => inner }] });
    expect(r && 'files' in r && r.files.some((f) => f.path === `Writing ${W}/Chapter One ${CH}.html`)).toBe(true);
  });

  it('takes a Markdown & CSV export too (0200), and one page’s .md', async () => {
    const md = new Map([[`Plans ${W}.md`, new TextEncoder().encode('# Plans')], [`Tasks ${DB}.csv`, new Uint8Array()]]);
    const r = await recognizeNotion({ name: 'x', from: 'folder', entries: entries(md) });
    expect(r && 'files' in r && r.name).toBe('Plans');
    expect(await recognizeNotion({ name: 'x', from: 'file', entries: entries(new Map([[`Plans ${W}.md`, new Uint8Array()]])) })).toMatchObject({ name: 'Plans' });
    expect(await recognizeNotion({ name: 'x', from: 'file', entries: entries(new Map([['notes.md', new Uint8Array()]])) })).toBeNull();
  });

  it('passes over what is not Notion’s', async () => {
    expect(await recognizeNotion({ name: 'x', from: 'folder', entries: entries(new Map([['notes.html', new Uint8Array()]])) })).toBeNull();
    expect(await recognizeNotion({ name: 'x', from: 'file', entries: entries(new Map([['report.html', new Uint8Array()]])) })).toBeNull();
  });
});

describe('planning an export', async () => {
  const r = await planNotion({ files: exportFiles(), name: 'Notion', convert }, ids());
  if (!r.ok) throw new Error(r.message);
  const written = writePlan(r.folder, 'imports', []);
  const file = (p: string) => written.files.find((f) => f.path === p);
  const text = (p: string) => file(p)?.text ?? '';
  const header = (p: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text(p))?.[1] ?? '{}') as Record<string, unknown>;

  it('makes the page with pages in it a folder with its own text, its pages in the order it shows them', () => {
    expect(written.root).toBe('imports/Writing');
    expect(header('imports/Writing/index.md')).toMatchObject({ title: 'Writing', 'kuraa-document-id': 'id00001' });
    expect(text('imports/Writing/.kuraa-order')).toMatch(/chapter-one\.md\nTasks\n$/);
    expect(header('imports/Writing/chapter-one.md')).toMatchObject({ title: 'Chapter One', 'kuraa-document-id': 'id00002' });
  });

  it('keeps a page’s icon where it is an emoji, not a picture', () => {
    expect(header('imports/Writing/chapter-one.md').icon).toBe('🌊');
    expect(header('imports/Writing/chapter-one.md')).toMatchObject({ cover: 'chapter-one.md.files/map.png', 'cover-position': 30 });
    expect(written.files.some((f) => f.path === 'imports/Writing/chapter-one.md.files/map.png')).toBe(true);
    expect('icon' in header('imports/Writing/Tasks/first.md')).toBe(false);
  });

  it('makes links between pages Kuraa’s, a link to a database its words, and keeps others', () => {
    const start = text('imports/Writing/index.md');
    expect(start).toContain('[the first chapter](doc:id00002)');
    expect(start).toContain('[a link copied in Notion](doc:id00002)');
    expect(start).toContain('[a site](https://example.org/)');
    expect(start).not.toMatch(/\]\([^)]*Tasks/);
    expect(start).toContain('Tasks');
    expect(text('imports/Writing/chapter-one.md')).toContain('[the start](doc:id00001), or up.');
  });

  it('keeps images among the document’s files, and math', () => {
    const start = text('imports/Writing/index.md');
    const img = /!\[The map\]\(([^)]+)\)/.exec(start)?.[1];
    expect(img).toMatch(/map\.png$/);
    expect(file(`imports/Writing/${img}`)?.bytes).toEqual(PNG);
    expect(start).toContain('$x^2$');
    // The page's, and the other's cover.
    expect(written.images).toBe(2);
  });

  it('makes the database a document set, each row a document whose header holds its properties, in the database’s order', () => {
    const set = parse(text('imports/Writing/Tasks/.kuraa-set.yml')) as { properties: { key: string; name: string; type: string; options?: string[] }[]; views: unknown[] };
    expect(set.properties.map((p) => [p.key, p.name, p.type])).toEqual([
      ['status', 'Status', 'select'], ['tags', 'Tags', 'tags'], ['due-date', 'Due date', 'date'], ['done', 'Done', 'checkbox'], ['estimate', 'Estimate', 'number'],
    ]);
    expect(set.properties[0]!.options).toEqual(['Not started', 'Done']);
    expect(set.views).toEqual([{ type: 'list' }]);
    expect(text('imports/Writing/Tasks/.kuraa-order')).toMatch(/second\.md\nfirst\.md\n$/);
    expect(header('imports/Writing/Tasks/first.md')).toMatchObject({ title: 'First', status: 'Done', tags: ['a', 'b'], 'due-date': '2024-01-05', done: true, estimate: 3 });
    const second = header('imports/Writing/Tasks/second.md');
    expect(second).toMatchObject({ status: 'Not started', 'due-date': '2024-01-08', estimate: 5 });
    expect('done' in second).toBe(false);
    expect(text('imports/Writing/Tasks/first.md')).toContain('The first task.');
  });

  it('says what no page shows', () => {
    expect(r.left).toEqual(['Writing/stray.pdf: no page shows or links to it']);
  });

  it.skipIf(!pandocWasm())('converts Notion’s blocks into pandoc’s Markdown', () => {
    const start = text('imports/Writing/index.md');
    expect(start).toContain('> 💡 Remember this.');
    // Notion's one list per item, one list again.
    expect(start).toMatch(/^- \[x\] Outline\n- \[ \] Draft$/m);
    expect(start).not.toContain('<!-- -->');
    expect(text('imports/Writing/chapter-one.md')).toMatch(/^## The quay$/m);
    // Notion's ids and classes not carried into the text.
    expect(start).not.toMatch(/\{#|\.block-color|:::/);
  });
});

describe('a single page', () => {
  it('is a folder with that document', async () => {
    const t = new TextEncoder();
    const r = await planNotion({ files: new Map([[`Note ${W}.html`, t.encode(page('A note', '<p>Hello.</p>'))]]), name: 'x', convert }, ids());
    expect(r.ok && r.folder.title).toBe('A note');
    expect(r.ok && (r.folder as PlannedFolder).items.map((i) => i.kind)).toEqual(['document']);
  });
  it('refuses what has no pages', async () => {
    const r = await planNotion({ files: new Map([['a.txt', new Uint8Array()]]), name: 'x', convert });
    expect(r.ok).toBe(false);
  });
});

describe('the Markdown & CSV export (0200)', () => {
  const FIRST = hex(4), SECOND = hex(5);
  const CSV = [
    'Name,Status,Tags,Due date,Done,Estimate,Related',
    `Second,Not started,b,"January 8, 2024",No,5,"Chapter One (../Chapter%20One%20${CH}.md)"`,
    'First,Done,"a, b","January 5, 2024",Yes,3,',
    'Third,Done,a,"January 9, 2024",No,8,',
  ];
  function exportMd(): Map<string, Uint8Array> {
    const t = new TextEncoder();
    const w = `Writing ${W}`;
    const files: Record<string, string | Uint8Array> = {
      [`${w}.md`]: [
        '# Writing', '',
        `Start with [the first chapter](${enc(`${w}/Chapter One ${CH}.md`)}).`, '',
        '<aside>', '💡 Remember this.', '', '</aside>', '',
        `![map.png](${enc(`${w}/map.png`)})`, '',
        `[Tasks](${enc(`${w}/Tasks ${DB}.csv`)})`, '',
        `Elsewhere: [a site](https://example.org/) and [a link copied](https://www.notion.so/Chapter-One-${CH}?pvs=21).`, '',
        '`[code](not-a-link.md)` and $x^2$.', '',
      ].join('\n'),
      [`${w}/Chapter One ${CH}.md`]: `# Chapter One\n\n## The quay\n\nBoats, back to [the start](../${enc(`${w}.md`)}).\n`,
      [`${w}/map.png`]: PNG,
      [`${w}/Tasks ${DB}.csv`]: `\uFEFF${CSV.join('\n')}\n`,
      // Every row, those a view's filter hid too: read in its place.
      [`${w}/Tasks ${DB}_all.csv`]: `\uFEFF${[...CSV, 'Hidden,Done,a,"January 10, 2024",No,1,'].join('\n')}\n`,
      [`${w}/Tasks ${DB}/First ${FIRST}.md`]: '# First\n\nStatus: Done\nTags: a, b\nDue date: January 5, 2024\nDone: Yes\nEstimate: 3\n\nThe first task.\n',
      [`${w}/Tasks ${DB}/Second ${SECOND}.md`]: '# Second\n\nStatus: Not started\nTags: b\nDue date: January 8, 2024\nDone: No\nEstimate: 5\n',
    };
    return new Map(Object.entries(files).map(([p, v]) => [`${ROOT}/${p}`, typeof v === 'string' ? t.encode(v) : v]));
  }

  it('reads a page’s title and its properties’ lines, and a CSV with commas and quotes in its cells', () => {
    expect(splitPage('# Plans\n\nStatus: Done\nNote: kept\n\nText.', new Set(['Status']))).toEqual({ title: 'Plans', props: [['Status', 'Done']], body: 'Note: kept\n\nText.' });
    expect(splitPage('# Plans\n\nNote: kept as text.')).toEqual({ title: 'Plans', props: [], body: 'Note: kept as text.' });
    expect(readCsv('\uFEFFName,Tags\n"A, b","x, ""y"""\n')).toEqual({ names: ['Name', 'Tags'], rows: [['A, b', 'x, "y"']] });
  });

  it('guesses each column’s kind from all its values', () => {
    expect(guessType('Done', ['Yes', 'No', ''])).toEqual({ type: 'checkbox', options: [] });
    expect(guessType('N', ['1,200', '3.5'])).toEqual({ type: 'number', options: [] });
    expect(guessType('Due', ['January 5, 2024', 'Jan 8, 2024 3:14 PM'])).toEqual({ type: 'date', options: [] });
    expect(guessType('Due', ['January 5, 2024 → January 8, 2024'])).toEqual({ type: 'text', options: [] });
    expect(guessType('Labels', ['a, b', 'b'])).toEqual({ type: 'tags', options: [] });
    expect(guessType('Tags', ['solo'])).toEqual({ type: 'tags', options: [] });
    expect(guessType('Status', ['Done', 'Doing', 'Done'])).toEqual({ type: 'select', options: ['Done', 'Doing'] });
    expect(guessType('Notes', ['Met at noon.', 'Called, no answer.'])).toEqual({ type: 'text', options: [] });
    expect(guessType('Kind', ['One', 'Two'])).toEqual({ type: 'text', options: [] });
  });

  describe('planned', async () => {
    const r = await planMarkdownExport({ files: exportMd(), name: 'Notion', convert }, ids());
    if (!r.ok) throw new Error(r.message);
    const written = writePlan(r.folder, 'imports', []);
    const file = (p: string) => written.files.find((f) => f.path === p);
    const text = (p: string) => file(p)?.text ?? '';
    const header = (p: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text(p))?.[1] ?? '{}') as Record<string, unknown>;

    it('makes pages documents, a page with pages a folder with its text, links Kuraa’s', () => {
      expect(written.root).toBe('imports/Writing');
      expect(text('imports/Writing/.kuraa-order')).toMatch(/\nchapter-one\.md\nTasks\n$/);
      expect(header('imports/Writing/index.md')).toMatchObject({ title: 'Writing', 'kuraa-document-id': 'id00001' });
      expect(text('imports/Writing/index.md')).toContain([
        'Start with [the first chapter](doc:id00002).', '',
        '> 💡 Remember this.', '',
        '![map.png](index.md.files/map.png)', '',
        'Tasks', '',
        'Elsewhere: [a site](https://example.org/) and [a link copied](doc:id00002).', '',
        '`[code](not-a-link.md)` and $x^2$.',
      ].join('\n'));
      expect(file('imports/Writing/index.md.files/map.png')?.bytes).toEqual(PNG);
      expect(text('imports/Writing/chapter-one.md')).toBe('---\ntitle: Chapter One\nkuraa-document-id: id00002\n---\n\n## The quay\n\nBoats, back to [the start](doc:id00001).\n');
    });

    it('makes a database a set from its every-row CSV: its rows in order, their values in their headers, its columns’ kinds guessed', () => {
      const set = parse(text('imports/Writing/Tasks/.kuraa-set.yml')) as { properties: { key: string; type: string; options?: string[] }[] };
      expect(set.properties.map((p) => [p.key, p.type])).toEqual([['status', 'select'], ['tags', 'tags'], ['due-date', 'date'], ['done', 'checkbox'], ['estimate', 'number'], ['related', 'text']]);
      expect(set.properties[0]!.options).toEqual(['Not started', 'Done']);
      expect(text('imports/Writing/Tasks/.kuraa-order')).toMatch(/\nsecond\.md\nfirst\.md\nthird\.md\nhidden\.md\n$/);
      expect(text('imports/Writing/Tasks/first.md')).toBe('---\ntitle: First\nkuraa-document-id: id00003\nstatus: Done\ntags:\n  - a\n  - b\ndue-date: 2024-01-05\ndone: true\nestimate: 3\n---\n\nThe first task.\n');
      expect(header('imports/Writing/Tasks/second.md')).toEqual({ title: 'Second', 'kuraa-document-id': 'id00004', status: 'Not started', tags: ['b'], 'due-date': '2024-01-08', estimate: 5, related: 'Chapter One' });
      // A row with no page: its values alone.
      expect(header('imports/Writing/Tasks/third.md')).toMatchObject({ title: 'Third', status: 'Done', tags: ['a'], 'due-date': '2024-01-09', estimate: 8 });
      expect(header('imports/Writing/Tasks/hidden.md')).toMatchObject({ title: 'Hidden', estimate: 1 });
    });

    it('leaves nothing out', () => {
      expect(r.left).toEqual([]);
    });
  });

  it('takes a newer export’s folders named without their ids: a database’s rows and a page’s pictures, a title with a link in it', async () => {
    const t = new TextEncoder();
    const files: Record<string, string | Uint8Array> = {
      [`Shared/Slipbox ${DB}.csv`]: '﻿Name,Status\n"Ba’s words (https://app.notion.com/p/Ba-s-words-' + CH + '?pvs=21) ",Done\nKriya,Not started\nNo page,Done\n',
      [`Shared/Slipbox/@Ba’s words ${FIRST}.md`]: '# @Ba’s words\n\nStatus: Done\n\nThe first time.\n',
      [`Shared/Slipbox/Kriya ${SECOND}.md`]: `# Kriya\n\nStatus: Not started\n\n![a.png](Kriya/a.png)\n`,
      'Shared/Slipbox/Kriya/a.png': PNG,
    };
    const r = await planMarkdownExport({ files: new Map(Object.entries(files).map(([p, v]) => [p, typeof v === 'string' ? t.encode(v) : v])), name: 'Notion', convert }, ids());
    if (!r.ok) throw new Error(r.message);
    // One set, not a folder of the pages beside a set of their values; not in the sidebar's section (`Shared/`) either.
    const set = r.folder;
    expect(set).toMatchObject({ kind: 'folder', title: 'Slipbox', own: [{ name: '.kuraa-set.yml' }] });
    const rows = (set as { items: { title?: string; body?: string; media?: unknown[]; header?: Record<string, unknown> }[] }).items;
    expect(rows.map((x) => [x.title, x.header?.status, x.body?.trim(), x.media?.length])).toEqual([
      ['@Ba’s words', 'Done', 'The first time.', 0],
      ['Kriya', 'Not started', '![a.png](⟦f0⟧/a.png)', 1],
      ['No page', 'Done', '', 0],
    ]);
    expect(r.left).toEqual([]);
  });
});

describe('Notion’s colours (0439)', () => {
  it('become Kuraa’s classes: text colours and backgrounds, its teal green, one span of both where one is in another', () => {
    expect(notionColour('highlight-red')).toBe('red');
    expect(notionColour('highlight-teal_background')).toBe('green-background');
    expect(notionColour('highlight-default')).toBeNull();
    const html = '<div class="page-body"><p>A <mark class="highlight-red">red</mark>, <mark class="highlight-yellow_background">marked</mark>, '
      + '<mark class="highlight-default">plain</mark> and <mark class="highlight-blue_background"><mark class="highlight-red">both</mark></mark>.</p></div>';
    const body = pageBody(html, 'Page.html', { link: () => null, file: () => null }).html;
    expect(body).toBe('<p>A <span class="red">red</span>, <span class="yellow-background">marked</span>, plain and <span class="red blue-background">both</span>.</p>');
  });
});

describe('dates written with slashes (0957)', () => {
  it('are read by hand, day or month first, never as the system would', () => {
    expect(day('05/01/2024', 'dmy')).toBe('2024-01-05');
    expect(day('13/01/2024', 'dmy')).toBe('2024-01-13');
    expect(day('@05/01/2024 3:14 PM', 'mdy')).toBe('2024-05-01');
    expect(day('13/01/2024', 'mdy')).toBeNull();
    expect(day('31/02/2024', 'dmy')).toBeNull();
    expect(day('2024/1/5')).toBe('2024-01-05');
    expect(day('05/01/2024 and more')).toBeNull();
  });
  it('guess a column’s order from its values', () => {
    expect(toldOrder(['05/01/2024', '13/01/2024'])).toBe('dmy');
    expect(toldOrder(['05/01/2024', '01/13/2024'])).toBe('mdy');
    expect(toldOrder(['05/01/2024', '06/01/2024'])).toBeNull();
    expect(guessType('Due', ['05/01/2024', '13/01/2024'])).toEqual({ type: 'date', options: [] });
    expect(cellValue('date', '05/01/2024', 'dmy')).toBe('2024-01-05');
    expect(localeOrder('en-GB')).toBe('dmy');
    expect(localeOrder('en-US')).toBe('mdy');
  });
  it('take the rest of the export’s order where a column’s cannot tell, else ask', () => {
    const cols = (...cs: string[][]) => new Map(cs.map((c, i) => [i, c]));
    expect(dateOrders(cols(['05/01/2024', '13/01/2024'], ['05/01/2024'])).orders).toEqual(new Map([[0, 'dmy'], [1, 'dmy']]));
    expect(dateOrders(cols(['05/01/2024'], ['06/01/2024']))).toEqual({ orders: new Map(), unclear: '05/01/2024' });
    expect(dateOrders(cols(['05/01/2024', '01/13/2024'], ['13/01/2024'], ['06/01/2024'])).unclear).toBe('06/01/2024');
    expect(dateOrders(cols(['06/01/2024']), 'dmy').orders).toEqual(new Map([[0, 'dmy']]));
    // Where the order changes nothing, nothing is asked.
    expect(dateOrders(cols(['05/05/2024'])).unclear).toBeNull();
  });

  const csvExport = (...columns: [string, string[]][]) => {
    const head = ['Name', ...columns.map(([n]) => n)].join(',');
    const rows = columns[0]![1].map((_, i) => [`Row ${i + 1}`, ...columns.map(([, v]) => v[i])].join(','));
    return new Map([[`Tasks ${DB}.csv`, new TextEncoder().encode(`${head}\n${rows.join('\n')}\n`)]]);
  };
  const headers = (r: Awaited<ReturnType<typeof planMarkdownExport>>) => {
    if (!r.ok) throw new Error(r.message ?? 'asked');
    return (r.folder.items as { header?: Record<string, unknown> }[]).map((x) => x.header);
  };

  it('in a CSV: each column in its own order', async () => {
    const r = await planMarkdownExport({ files: csvExport(['Due', ['05/01/2024', '13/01/2024']], ['Start', ['05/01/2024', '01/13/2024']]), name: 'x', convert }, ids());
    expect(headers(r).map((h) => [h?.due, h?.start])).toEqual([['2024-01-05', '2024-05-01'], ['2024-01-13', '2024-01-13']]);
  });

  it('in a CSV that cannot tell: asked, the locale’s order suggested, and the answer taken', async () => {
    const files = csvExport(['Due', ['05/01/2024', '06/01/2024']]);
    const asked = await planMarkdownExport({ files, name: 'x', convert, locale: 'en-GB' }, ids());
    expect(asked).toEqual({ ok: false, ask: [{ id: DATES_QUESTION, text: 'Dates like 05/01/2024: day or month first?', choices: [{ value: 'dmy', label: 'Day first (5 January 2024)' }, { value: 'mdy', label: 'Month first (May 1, 2024)' }], suggested: 'dmy' }] });
    const r = await planMarkdownExport({ files, name: 'x', convert, answers: { [DATES_QUESTION]: 'dmy' } }, ids());
    expect(headers(r).map((h) => h?.due)).toEqual(['2024-01-05', '2024-01-06']);
    const set = parse(writePlan((r as { folder: PlannedFolder }).folder, '', []).files.find((f) => f.path === 'Tasks/.kuraa-set.yml')!.text!) as { properties: { key: string; type: string }[] };
    expect(set.properties).toMatchObject([{ key: 'due', type: 'date' }]);
  });

  it('in the HTML export: a database’s dates asked about where none tells, then read in the answer’s order', async () => {
    const t = new TextEncoder();
    const files = new Map([
      [`Tasks ${DB}.html`, t.encode(page('Tasks', `<table class="collection-content"><tbody><tr><td class="cell-title"><a href="${enc(`Tasks ${DB}/First ${FIRST}.html`)}">First</a></td></tr></tbody></table>`))],
      [`Tasks ${DB}/First ${FIRST}.html`, t.encode(page('First', '', prop('date', 'Due', '<time>@05/01/2024 → 06/01/2024</time>')))],
    ]);
    const asked = await planNotion({ files, name: 'x', convert, locale: 'en-US' }, ids());
    expect(asked).toMatchObject({ ok: false, ask: [{ id: DATES_QUESTION, suggested: 'mdy' }] });
    const r = await planNotion({ files, name: 'x', convert, answers: { [DATES_QUESTION]: 'dmy' } }, ids());
    if (!r.ok) throw new Error(r.message ?? 'asked');
    expect((r.folder.items[0] as { header?: Record<string, unknown> }).header?.due).toBe('2024-01-05 → 2024-01-06');
  });
});

describe('a relation (1160)', () => {
  const ids = () => {
    let n = 0;
    return () => `id${String(++n).padStart(5, '0')}`;
  };
  const textsOf = (r: Awaited<ReturnType<typeof planNotion>>) => {
    if (!r.ok) throw new Error(r.message);
    return new Map(writePlan(r.folder, '', []).files.map((f) => [f.path.slice(f.path.lastIndexOf('/') + 1), f.text ?? '']));
  };
  it('of an HTML export: its titles in the header, and a link to each page at the text’s end', async () => {
    const t = new TextEncoder();
    const files = new Map([
      [`Tasks ${DB}/First ${FIRST}.html`, t.encode(page('First', '<p>One.</p>', prop('relation', 'After', `<a href="${enc(`Second ${SECOND}.html`)}">Second</a>, <a href="https://www.notion.so/Gone-${hex(9)}">Gone</a>`)))],
      [`Tasks ${DB}/Second ${SECOND}.html`, t.encode(page('Second', '<p>Two.</p>', prop('relation', 'After', '')))],
    ]);
    const made = textsOf(await planNotion({ files, name: 'x', convert }, ids()));
    const id = /kuraa-document-id: (\w+)/.exec(made.get('second.md')!)![1];
    expect(made.get('first.md')).toContain('after: Second, Gone\n');
    expect(made.get('first.md')).toContain(`After: [Second](doc:${id})`);
    expect(made.get('second.md')).not.toContain('After:');
  });
  it('of a Markdown & CSV export likewise, a row with no page of its own too', async () => {
    const t = new TextEncoder();
    const to = `Second (Tasks/${enc(`Second ${SECOND}.md`)})`;
    const files = new Map([
      [`Tasks ${DB}.csv`, t.encode(`Name,After\nFirst,${to}\nSecond,\nThird,${to}\n`)],
      [`Tasks/First ${FIRST}.md`, t.encode(`# First\n\nAfter: ${to}\n\nOne.`)],
      [`Tasks/Second ${SECOND}.md`, t.encode('# Second\n\nTwo.')],
    ]);
    const made = textsOf(await planMarkdownExport({ files, name: 'x', convert }, ids()));
    const id = /kuraa-document-id: (\w+)/.exec(made.get('second.md')!)![1];
    expect(made.get('first.md')).toMatch(new RegExp(`after: Second\\n[\\s\\S]*One\\.\\n\\nAfter: \\[Second\\]\\(doc:${id}\\)\\n$`));
    expect(made.get('third.md')).toContain(`After: [Second](doc:${id})`);
  });
});
