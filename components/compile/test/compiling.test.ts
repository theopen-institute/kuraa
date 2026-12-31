// A folder compiled in Compile's host half (0126), through the feature contract
// alone: here a contract of a few files in memory.
import { describe, expect, it } from 'vitest';
import type { WorkspaceContext } from '@kuraa-writer/host-kit';
import { pandocMarkdown } from '@kuraa-writer/format-pandoc';
import { bookContents, compileFolder, optionsOf } from '../src/compiling.js';

function fakeContext(files: Record<string, string>, live: Record<string, string> = {}, templates: string[] | null = null): WorkspaceContext {
  return {
    list: async () => Object.keys(files).sort(),
    read: async (p: string) => files[p] ?? null,
    live: async (p: string) => live[p] ?? null,
    typeOf: (p: string) => (/\.md$/.test(p) ? pandocMarkdown : undefined),
    belongsTo: (p: string) => (p.includes('.md.files/') ? p.slice(0, p.indexOf('.md.files/') + 3) : null),
    // No feature in use says a folder has text of its own.
    folderText: () => null,
    // Templates in use, or not.
    service: () => templates && { list: async () => templates },
  } as unknown as WorkspaceContext;
}

const files = {
  'novel/b.md': '---\ntitle: Boats\n---\n\nThe boats.\n',
  'novel/a.md': '---\ntitle: Arrival\n---\n\nWe came.\n',
  'novel/a.md.files/map.md': 'Not a chapter.\n',
  'novel/.kuraa-order': '# order\nb.md\na.md\n',
  'novel/coast/cliffs.md': '---\ntitle: Cliffs\n---\n\nHigh.\n',
  'novel/house.docx': 'not really Word',
  'novel/notes.txt': 'not a document',
};

describe('a folder compiled through the contract (0126)', () => {
  it('joins its documents in the order the tree shows them, as they are now, with the folders they are in', async () => {
    const ctx = fakeContext(files, { 'novel/b.md': '---\ntitle: Boats\n---\n\nThe boats, typed a moment ago.\n' });
    const book = await compileFolder(ctx, 'novel', { title: 'The Coast' }, 'html');
    if (typeof book === 'string') throw new Error(book);
    // What the order file does not name (the folder coast) first, then as it says (b.md, a.md) (0306). What is kept beside a document is not in it.
    const order = ['# coast', '## Cliffs', '# Boats', '# Arrival'].map((h) => book.text.indexOf(h));
    expect(order.every((at, i) => at >= 0 && (i === 0 || at > order[i - 1]!))).toBe(true);
    expect(book.text).toContain('typed a moment ago');
    expect(book.text).not.toContain('Not a chapter');
    expect(book.text).toMatch(/^---\ntitle: "The Coast"\n---/);
    expect(book.folders.sort()).toEqual(['novel', 'novel/coast']);
    expect(book.files).toEqual([]);
    // Where each document with a heading begins (0182): links to it go there.
    expect(book.anchors).toEqual({ 'novel/coast/cliffs.md': 'kuraa-document-1', 'novel/b.md': 'kuraa-document-2', 'novel/a.md': 'kuraa-document-3' });
    expect(book.text).toContain('# Boats {#kuraa-document-2}');
  });

  it('leaves out a templates folder in it (0211), but compiles one asked for itself', async () => {
    const ctx = fakeContext(files, {}, ['novel/coast']);
    expect((await bookContents(ctx, 'novel')).map((c) => c.path)).toEqual(['novel/b.md', 'novel/a.md']);
    const book = await compileFolder(ctx, 'novel', {}, 'html');
    expect(typeof book === 'string' ? book : book.text).not.toContain('Cliffs');
    const templates = await compileFolder(ctx, 'novel/coast', {}, 'html');
    expect(typeof templates === 'string' ? templates : templates.text).toContain('# Cliffs');
  });

  it('leaves out what is asked, puts a Word template beside a Word book, and says why there is nothing', async () => {
    const ctx = fakeContext(files);
    const book = await compileFolder(ctx, 'novel', { exclude: ['novel/coast', 'novel/b.md'], referenceDoc: 'novel/house.docx' }, 'docx');
    if (typeof book === 'string') throw new Error(book);
    expect(book.text).not.toContain('Cliffs');
    expect(book.text).not.toContain('Boats');
    expect(book.files).toEqual([{ name: 'reference.docx', path: 'novel/house.docx' }]);
    expect(await compileFolder(ctx, 'novel', { referenceDoc: 'novel/gone.docx' }, 'docx')).toMatch(/not there/);
    expect(await compileFolder(ctx, 'novel', { exclude: ['novel'] }, 'html')).toMatch(/no documents to compile that are not left out/);
  });

  it('takes only documents of the statuses asked for, a folder with none of them giving no heading (1132)', async () => {
    const ctx = fakeContext({ ...files, 'novel/a.md': '---\ntitle: Arrival\nstatus: Final draft\n---\n\nWe came.\n', 'novel/coast/cliffs.md': '---\ntitle: Cliffs\nstatus: To do\n---\n\nHigh.\n' });
    expect((await bookContents(ctx, 'novel')).map((c) => [c.title, c.status])).toEqual([['coast', undefined], ['Cliffs', 'To do'], ['Boats', undefined], ['Arrival', 'Final draft']]);
    const book = await compileFolder(ctx, 'novel', { statuses: ['Final draft'] }, 'html');
    expect(typeof book === 'string' ? book : book.text).toBe('---\ntitle: "novel"\n---\n\n# Arrival {#kuraa-document-1}\n\nWe came.\n');
    expect(await compileFolder(ctx, 'novel', { statuses: ['Revised'] }, 'html')).toMatch(/no documents to compile that are not left out/);
  });

  it('puts the documents that are front matter first, wherever they are, in the tree’s order, and a folder of nothing else gives no heading (1115)', async () => {
    const book = await compileFolder(fakeContext(files), 'novel', { frontMatter: ['novel/a.md', 'novel/coast/cliffs.md'] }, 'html');
    if (typeof book === 'string') throw new Error(book);
    expect(book.text).toBe('---\ntitle: "novel"\n---\n\n::: {#kuraa-document-1 .kuraa-front-matter}\nHigh.\n:::\n\n::: {#kuraa-document-2 .kuraa-front-matter}\nWe came.\n:::\n\n# Boats {#kuraa-document-3}\n\nThe boats.\n');
    expect(book.anchors).toEqual({ 'novel/coast/cliffs.md': 'kuraa-document-1', 'novel/a.md': 'kuraa-document-2', 'novel/b.md': 'kuraa-document-3' });
    const without = await compileFolder(fakeContext(files), 'novel', { frontMatter: ['novel/a.md'], exclude: ['novel/a.md'] }, 'html');
    expect(typeof without === 'string' ? without : without.text).not.toContain('We came');
  });

  it('makes its top folders parts where asked, a document outside them a chapter still (1116)', async () => {
    const book = await compileFolder(fakeContext(files), 'novel', { parts: true, numbering: 'chapters', chapterWords: true }, 'html');
    if (typeof book === 'string') throw new Error(book);
    expect(book.text).toMatch(/\n# Part I\[: \]\{[^}]+\}coast \{[^}]+\}\n\n# Chapter One: Cliffs [^]*\n# Chapter Two: Boats [^]*\n# Chapter Three: Arrival /);
  });

  it('asks for its documents’ comments for a Word book where asked, and for no other (0999)', async () => {
    const ctx = fakeContext(files);
    const word = await compileFolder(ctx, 'novel', { comments: 'everyone' }, 'docx');
    const html = await compileFolder(ctx, 'novel', { comments: 'mine' }, 'html');
    const plain = await compileFolder(ctx, 'novel', {}, 'docx');
    if (typeof word === 'string' || typeof html === 'string' || typeof plain === 'string') throw new Error('not compiled');
    expect(word.comments).toBe(true);
    expect(((await compileFolder(ctx, 'novel', { comments: 'mine' }, 'docx')) as typeof word).comments).toBe('mine');
    expect(html.comments).toBeUndefined();
    expect(plain.comments).toBeUndefined();
  });

  it('takes the request as it comes: anything else is as if not asked, its title the folder’s name', () => {
    expect(optionsOf('novel', null)).toMatchObject({ title: 'novel', exclude: [], toc: false, numbering: null });
    expect(optionsOf('', { exclude: ['/a/', 3], numbering: 'pages', toc: 'yes' } as never)).toMatchObject({ title: 'Book', exclude: ['a'], numbering: null, toc: false });
  });

  it('gives what a folder’s book could have, each with its words', async () => {
    expect(await bookContents(fakeContext(files), 'novel')).toEqual([
      { kind: 'folder', path: 'novel/coast', title: 'coast', depth: 1 },
      { kind: 'document', path: 'novel/coast/cliffs.md', title: 'Cliffs', depth: 2, words: 1 },
      { kind: 'document', path: 'novel/b.md', title: 'Boats', depth: 1, words: 2 },
      { kind: 'document', path: 'novel/a.md', title: 'Arrival', depth: 1, words: 2 },
    ]);
  });

  it('reads the folder’s own documents, each once, and none of the rest of the workspace (0136)', async () => {
    const all = { ...files, 'essays/one.md': '---\ntitle: One\n---\n\nAn essay.\n', 'essays/.kuraa-order': 'one.md\n', 'readme.md': 'About.\n', 'novella/x.md': 'Not in novel/.\n' };
    const read: string[] = [];
    const counting = (): WorkspaceContext => {
      const ctx = fakeContext(all);
      return { ...ctx, live: async (p: string) => (read.push(p), null) } as unknown as WorkspaceContext;
    };
    const book = await compileFolder(counting(), 'novel', {}, 'html');
    if (typeof book === 'string') throw new Error(book);
    expect(read.sort()).toEqual(['novel/a.md', 'novel/b.md', 'novel/coast/cliffs.md']);
    expect(book.text).not.toContain('An essay');
    read.length = 0;
    expect(await bookContents(counting(), 'novel')).toHaveLength(4);
    expect(read.sort()).toEqual(['novel/a.md', 'novel/b.md', 'novel/coast/cliffs.md']);
    // The top level: the whole workspace is its book.
    read.length = 0;
    expect((await bookContents(counting(), '')).filter((c) => c.kind === 'document')).toHaveLength(6);
    expect(read).toHaveLength(6);
  });
});
