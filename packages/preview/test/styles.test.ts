// Export styles as the Export panel chooses and edits them (0471, step 3): a style's file read and written with what
// else it says kept, ids made from names, and Preview's routes against a workspace in memory: the styles listed with
// the starting ones not yet taken, a starting style copied in when it is chosen, made the default or changed, the
// document's header naming the style, and settings a style may not have refused.
import { describe, expect, it } from 'vitest';
import { parse, stringify } from 'yaml';
import type { DocumentType } from '@kuraa-writer/feature-kit';
import { callRoute } from '@kuraa-writer/host-kit';
import { fakeHostContext } from '@kuraa-writer/component-fakes';
import { previewFeature } from '../src/index.js';
import { CHOOSE, DEFAULT, SAVE, STYLES } from '../src/routes.js';
import { freeId, headerStyle, NO_FIELDS, readDefault, readStyleFile, STARTERS, starterFile, writeDefault, writeStyleFile } from '../src/styles.js';

describe('a style’s file', () => {
  const file = [
    '# House style',
    'name: House',
    'mainfont: Literata # the body',
    'fontsize: 12pt',
    'margin: { top: 2cm, bottom: 3cm }',
    'fonts: [fonts/Literata.ttf]',
    'format:',
    '  docx: { reference-doc: house.docx }',
    '',
  ].join('\n');

  it('is read for the editor, a margin of sides of its own said as such', () => {
    const s = readStyleFile('house', file);
    expect(s).toMatchObject({ id: 'house', name: 'House', description: null });
    expect(s.fields).toEqual({ ...NO_FIELDS, mainfont: 'Literata', fontsize: 12, sides: true });
    expect(readStyleFile('broken', 'name: [').name).toBe('broken');
  });

  it('is written with what else it says, and its comments, kept; a setting taken away where none is given', () => {
    const s = readStyleFile('house', file);
    const out = writeStyleFile(file, { name: 'House', description: 'Ours', fields: { ...s.fields, mainfont: 'Georgia', fontsize: null, linestretch: 1.5 } });
    expect(out).toContain('# House style');
    expect(parse(out)).toEqual({
      name: 'House',
      description: 'Ours',
      mainfont: 'Georgia',
      linestretch: 1.5,
      margin: { top: '2cm', bottom: '3cm' },
      fonts: ['fonts/Literata.ttf'],
      format: { docx: { 'reference-doc': 'house.docx' } },
    });
    // A margin for every side given replaces the sides.
    expect(parse(writeStyleFile(out, { name: 'House', description: null, fields: { ...s.fields, margin: '1in' } })).margin).toBe('1in');
  });

  it('starts as Kuraa’s starting style, as render-pandoc reads it', () => {
    const book = STARTERS.find((s) => s.id === 'book')!;
    const out = starterFile(book);
    expect(out).toMatch(/^# Kuraa’s Book style/);
    expect(parse(out)).toEqual({ name: 'Book', description: book.description, mainfont: 'Libertinus Serif', monofont: 'DejaVu Sans Mono', fontsize: 11, linestretch: 1.3, papersize: 'a5', margin: '2cm', 'page-numbering': '1', toc: true });
    expect(readStyleFile('book', out)).toEqual(book);
  });

  it('names the workspace’s default in .kuraa/styles.yml', () => {
    expect(readDefault(writeDefault(null, 'book'))).toBe('book');
    expect(parse(writeDefault('default: book\nother: 1\n', null))).toEqual({ other: 1 });
    expect(readDefault('default: Not An Id\n')).toBeNull();
  });

  it('is given an id from its name that no style has', () => {
    expect(freeId('Thesis — Draft', [])).toBe('thesis-draft');
    expect(freeId('Book', ['book', 'book-2'])).toBe('book-3');
    expect(freeId('None', [])).toBe('style-none');
    expect(freeId('???', [])).toBe('style');
  });

  it('is named in a document’s header', () => {
    expect(headerStyle('---\ntitle: A\nstyle: book\n---\n\nText.\n')).toBe('book');
    expect(headerStyle('---\ntitle: A\n---\n\nstyle: book\n')).toBeNull();
    expect(headerStyle('No header.\n')).toBeNull();
  });
});

/** Markdown's header, as YAML between `---` lines: null, undefined or '' takes a field away. */
const markdown = {
  header: {
    read: (text: string) => parse(/^---\n([\s\S]*?)\n---\n/.exec(text)?.[1] ?? '') ?? {},
    write: (text: string, fields: Record<string, unknown>) => {
      const m = /^---\n([\s\S]*?)\n---\n/.exec(text);
      const header = { ...((m ? parse(m[1]!) : null) ?? {}), ...fields } as Record<string, unknown>;
      for (const k of Object.keys(header)) if (header[k] === null || header[k] === undefined || header[k] === '') delete header[k];
      return `---\n${stringify(header)}---\n${m ? text.slice(m[0].length) : `\n${text}`}`;
    },
  },
} as unknown as DocumentType;

describe('Preview’s style routes', () => {
  const start = async (files: Record<string, string> = {}) => {
    const ctx = fakeHostContext({ feature: previewFeature, files: { 'a.md': '---\ntitle: A\n---\n\nThe boat.\n', ...files }, typeOf: (p) => (p.endsWith('.md') ? markdown : undefined) });
    const open = await previewFeature.workspace!(ctx);
    return { ctx, routes: open!.routes! };
  };

  it('lists the workspace’s styles and the starting ones it has not taken, its default and the document’s', async () => {
    const { routes } = await start({
      '.kuraa/styles/book/style.yml': 'name: Our book\nfontsize: 10\n',
      '.kuraa/styles/zine/style.yml': 'name: A zine\n',
      '.kuraa/styles.yml': 'default: zine\n',
      'b.md': '---\nstyle: book\n---\n',
    });
    const r = await callRoute(routes, STYLES, { query: { path: 'b.md' } });
    expect(r.styles.map((s) => [s.id, s.name])).toEqual([['zine', 'A zine'], ['book', 'Our book']]);
    expect(r.starters.map((s) => s.id)).toEqual(['manuscript', 'article', 'plain']);
    expect(r.default).toBe('zine');
    expect(r.named).toBe('book');
    expect((await callRoute(routes, STYLES, { query: { path: 'a.md' } })).named).toBeNull();
  });

  it('writes the style chosen in the document’s header, a starting style copied in first; none and the default too', async () => {
    const { ctx, routes } = await start();
    await callRoute(routes, CHOOSE, { body: { path: 'a.md', style: 'manuscript' } });
    expect(ctx.files.get('a.md')).toContain('style: manuscript');
    expect(ctx.files.get('.kuraa/styles/manuscript/style.yml')).toBe(starterFile(STARTERS[0]!));
    expect(ctx.commits.map((c) => c.message)).toEqual(['Add Kuraa’s Manuscript style', 'Export a.md in the style manuscript']);

    await callRoute(routes, CHOOSE, { body: { path: 'a.md', style: 'none' } });
    expect(ctx.files.get('a.md')).toContain('style: none');
    await callRoute(routes, CHOOSE, { body: { path: 'a.md', style: null } });
    expect(ctx.files.get('a.md')).not.toContain('style:');
    // Copied once: chosen again, the workspace's copy as it is.
    ctx.files.set('.kuraa/styles/manuscript/style.yml', 'name: Changed\n');
    await callRoute(routes, CHOOSE, { body: { path: 'a.md', style: 'manuscript' } });
    expect(ctx.files.get('.kuraa/styles/manuscript/style.yml')).toBe('name: Changed\n');

    await expect(callRoute(routes, CHOOSE, { body: { path: 'a.md', style: 'nowhere' } })).rejects.toThrow(/no style nowhere/);
    await expect(callRoute(routes, CHOOSE, { body: { path: 'gone.md', style: null } })).rejects.toThrow(/No gone.md/);
  });

  it('offers the styles components bring, copies one in when chosen (its folder’s name its id where free), then offers it no more', async () => {
    const enc = (s: string) => new TextEncoder().encode(s);
    const font = new Uint8Array([0, 1, 0, 0]);
    const ctx = fakeHostContext({
      feature: previewFeature,
      files: { 'a.md': '---\ntitle: A\n---\n', 'b.md': '---\ntitle: B\n---\n', '.kuraa/styles/book/style.yml': 'name: Ours\n' },
      typeOf: (p) => (p.endsWith('.md') ? markdown : undefined),
      exportStyles: [
        { component: 'acme.house', label: 'Acme House', id: 'memo', files: [{ name: 'style.yml', bytes: enc('name: Memo\nfontsize: 11\n') }, { name: 'fonts/Memo.ttf', bytes: font }] },
        { component: 'acme.house', label: 'Acme House', id: 'book', files: [{ name: 'style.yml', bytes: enc('name: House book\n') }] },
        { component: 'acme.house', label: 'Acme House', id: 'bad', files: [{ name: 'style.yml', bytes: enc('name: Bad\n') }, { name: 'run.sh', bytes: enc('x') }] },
      ],
    });
    const routes = (await previewFeature.workspace!(ctx))!.routes!;
    const listed = await callRoute(routes, STYLES, { query: { path: 'a.md' } });
    expect(listed.brought.map((s) => [s.id, s.name, s.from])).toEqual([['acme.house/memo', 'Memo', 'Acme House'], ['acme.house/book', 'House book', 'Acme House'], ['acme.house/bad', 'Bad', 'Acme House']]);
    expect(listed.brought[0]!.fields.fontsize).toBe(11);

    expect(await callRoute(routes, CHOOSE, { body: { path: 'a.md', style: 'acme.house/memo' } })).toEqual({ style: 'memo' });
    expect(ctx.files.get('a.md')).toContain('style: memo');
    expect(ctx.files.get('.kuraa/styles/memo/style.yml')).toBe('# Acme House’s style (acme.house/memo), copied into this workspace when it was first used: yours to change (0471).\nname: Memo\nfontsize: 11\n');
    expect(ctx.fileBytes.get('.kuraa/styles/memo/fonts/Memo.ttf')).toEqual(font);
    expect(ctx.commits.at(-2)!.message).toBe('Add Acme House’s style Memo');
    // Copied once: offered no more, and chosen again, the workspace's copy.
    expect((await callRoute(routes, STYLES, {})).brought.map((s) => s.id)).toEqual(['acme.house/book', 'acme.house/bad']);
    expect(await callRoute(routes, CHOOSE, { body: { path: 'b.md', style: 'acme.house/memo' } })).toEqual({ style: 'memo' });
    // A folder's name the workspace has: an id from its name. One that is not a style: refused, nothing written.
    expect(await callRoute(routes, DEFAULT, { body: { style: 'acme.house/book' } })).toEqual({ default: 'house-book' });
    await expect(callRoute(routes, CHOOSE, { body: { path: 'a.md', style: 'acme.house/bad' } })).rejects.toThrow(/Acme House’s style bad cannot be used: run.sh is not a file a style brings/);
    await expect(callRoute(routes, CHOOSE, { body: { path: 'a.md', style: 'acme.gone/memo' } })).rejects.toThrow(/No component on this host brings the style acme.gone\/memo/);
    expect(ctx.files.has('.kuraa/styles/bad/style.yml')).toBe(false);
  });

  it('makes a style the workspace’s default, or none', async () => {
    const { ctx, routes } = await start({ '.kuraa/styles.yml': '# ours\ndefault: plain\n' });
    await callRoute(routes, DEFAULT, { body: { style: 'article' } });
    expect(ctx.files.get('.kuraa/styles.yml')).toBe('# ours\ndefault: article\n');
    expect(ctx.files.has('.kuraa/styles/article/style.yml')).toBe(true);
    await callRoute(routes, DEFAULT, { body: { style: null } });
    expect(readDefault(ctx.files.get('.kuraa/styles.yml')!)).toBeNull();
    await expect(callRoute(routes, DEFAULT, { body: { style: 'none' } })).rejects.toThrow();
  });

  it('saves a style’s settings into its file, a starting one copied in first, a new one named from its name', async () => {
    const { ctx, routes } = await start({ '.kuraa/styles/house/style.yml': 'name: House\nfonts: [f.ttf]\n' });
    const fields = { ...NO_FIELDS, mainfont: 'Georgia', fontsize: 13, margin: '2cm' };
    expect(await callRoute(routes, SAVE, { body: { id: 'house', name: 'House', description: null, fields } })).toEqual({ id: 'house' });
    expect(parse(ctx.files.get('.kuraa/styles/house/style.yml')!)).toEqual({ name: 'House', mainfont: 'Georgia', fontsize: 13, margin: '2cm', fonts: ['f.ttf'] });

    await callRoute(routes, SAVE, { body: { id: 'book', name: 'Book', description: null, fields } });
    expect(ctx.commits.map((c) => c.message).slice(-2)).toEqual(['Add Kuraa’s Book style', 'Change the style Book']);

    // A new style's id is none of the workspace's, nor a starting style's.
    expect(await callRoute(routes, SAVE, { body: { id: null, name: 'Manuscript', description: null, fields } })).toEqual({ id: 'manuscript-2' });
    expect(parse(ctx.files.get('.kuraa/styles/manuscript-2/style.yml')!).name).toBe('Manuscript');

    await expect(callRoute(routes, SAVE, { body: { id: 'house', name: 'House', description: null, fields: { ...fields, margin: 'wide' } } })).rejects.toThrow(/a length/);
    await expect(callRoute(routes, SAVE, { body: { id: 'house', name: 'House', description: null, fields: { ...fields, fontsize: 200 } } })).rejects.toThrow(/5pt to 72pt/);
  });
});
