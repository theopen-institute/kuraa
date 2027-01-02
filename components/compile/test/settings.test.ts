import { describe, expect, it } from 'vitest';
import { emptyCompile, afterDelete, afterRename, compileFolder, excludedBy, frontMatterPaths, noHeadingPaths, noTitlesPaths, readCompile, styleIdOf, styleName, withFrontMatter, withIncluded, wordsADay, writeCompile, type FolderCompile } from '../src/settings.js';

const folder = (f: string, more: Partial<FolderCompile> = {}): FolderCompile => ({ ...emptyCompile(f), ...more });

describe('the export styles a book may take (0471)', () => {
  it('are the workspace’s style files, each by its id, named as it says', () => {
    expect(styleIdOf('.kuraa/styles/book/style.yml')).toBe('book');
    expect(styleIdOf('.kuraa/styles/Book/style.yml')).toBeNull();
    expect(styleIdOf('.kuraa/styles/book/fonts/style.yml')).toBeNull();
    expect(styleIdOf('styles/book/style.yml')).toBeNull();
    expect(styleName('book', 'name: Our book\n')).toBe('Our book');
    expect(styleName('book', 'fontsize: 11\n')).toBe('book');
    expect(styleName('book', 'name: [\n')).toBe('book');
  });
});

describe('Compile’s file in a folder (0093)', () => {
  it('says the book’s title and format, whether its name is a heading, and what in it is left out, by name', () => {
    const c = readCompile('novel', 'title: The Coast\nformat: pdf\nheading: false\nexclude:\n  - notes.md\n  - research\n  - a/b.md\n  - 3\n');
    expect(c).toEqual(folder('novel', { title: 'The Coast', format: 'pdf', heading: false, exclude: ['notes.md', 'research'] }));
    expect(readCompile('novel', writeCompile(c)!)).toEqual(c);
    expect(writeCompile(folder(''))).toBeNull();
    expect(writeCompile(folder('drafts', { heading: false }))).toMatch(/\nheading: false\n$/);
    expect(readCompile('', 'format: odt\n').format).toBeNull();
    expect(readCompile('', 'heading: no\n').heading).toBe(true);
    expect(compileFolder('novel/.kuraa-compile.yml')).toBe('novel');
    expect(compileFolder('.kuraa-compile.yml')).toBe('');
  });

  it('leaves a path out where it, or a folder it is in, is named; and says the folders with no heading', () => {
    const all = [folder('novel', { exclude: ['research'] }), folder('', { exclude: ['loose.md'] }), folder('novel/drafts', { heading: false })];
    expect(excludedBy(all, 'novel/research/sources.md')).toBe('novel/research');
    expect(excludedBy(all, 'loose.md')).toBe('loose.md');
    expect(excludedBy(all, 'novel/a.md')).toBeNull();
    expect(withIncluded(all[0]!, 'research', true).exclude).toEqual([]);
    expect(noHeadingPaths(all)).toEqual(['novel/drafts']);
  });

  it('keeps what is left out left out under its new name, in its new folder, and forgets it when deleted', () => {
    const byFolder = new Map([['novel', folder('novel', { title: 'T', exclude: ['notes.md'] })]]);
    expect(afterRename(byFolder, 'novel/notes.md', 'novel/old.md')).toEqual([folder('novel', { title: 'T', exclude: ['old.md'] })]);
    expect(afterRename(byFolder, 'novel/notes.md', 'notes.md')).toEqual([folder('novel', { title: 'T' }), folder('', { exclude: ['notes.md'] })]);
    expect(afterRename(byFolder, 'novel/a.md', 'novel/b.md')).toEqual([]);
    expect(afterDelete(byFolder, 'novel/notes.md')).toEqual([folder('novel', { title: 'T' })]);
  });
});

describe('a book’s own settings (0106)', () => {
  it('says its title page, table of contents, numbering, separator, export style (0471), Word template and cover; and whether a folder’s documents have titles', () => {
    const c = readCompile('novel', [
      'subtitle: A novel', 'author: Ada Byron', 'toc: true', 'numbering: chapters', 'separator: "#"', 'style: manuscript',
      'reference-doc: templates/manuscript.docx', 'cover-image: art/cover.JPG', 'titles: false', 'format: epub',
    ].join('\n'));
    expect(c).toEqual(folder('novel', {
      subtitle: 'A novel', author: 'Ada Byron', toc: true, numbering: 'chapters', separator: '#', style: 'manuscript',
      referenceDoc: 'templates/manuscript.docx', cover: 'art/cover.JPG', titles: false, format: 'epub',
    }));
    expect(readCompile('novel', writeCompile(c)!)).toEqual(c);
    // What it does not say well is passed over.
    const bad = readCompile('', 'numbering: roman\nreference-doc: notes.md\ncover-image: ../cover.png\ntoc: yes\nsubtitle: 1984\nstyle: ../My Style\n');
    expect([bad.numbering, bad.referenceDoc, bad.cover, bad.toc, bad.subtitle, bad.style]).toEqual([null, null, null, false, '1984', null]);
    expect(noTitlesPaths([c, folder('', { titles: false }), folder('other')])).toEqual(['novel', '']);
  });

  it('says whether its figures are numbered by chapter, and which documents are front matter, followed as they are renamed, moved and deleted (1115)', () => {
    const c = readCompile('novel', 'numbering: chapters\nfigures-by-chapter: true\nfront-matter:\n  - dedication.md\n  - a/b.md\n');
    expect(c).toEqual(folder('novel', { numbering: 'chapters', figuresByChapter: true, frontMatter: ['dedication.md'] }));
    expect(readCompile('novel', writeCompile(c)!)).toEqual(c);
    expect(frontMatterPaths([c, folder('', { frontMatter: ['epigraph.md'] })])).toEqual(['novel/dedication.md', 'epigraph.md']);
    expect(withFrontMatter(c, 'dedication.md', false).frontMatter).toEqual([]);
    const byFolder = new Map([['novel', folder('novel', { frontMatter: ['dedication.md'], exclude: ['dedication.md', 'notes.md'] })]]);
    expect(afterRename(byFolder, 'novel/dedication.md', 'novel/for-m.md')).toEqual([folder('novel', { frontMatter: ['for-m.md'], exclude: ['for-m.md', 'notes.md'] })]);
    expect(afterRename(byFolder, 'novel/dedication.md', 'dedication.md')).toEqual([folder('novel', { exclude: ['notes.md'] }), folder('', { frontMatter: ['dedication.md'], exclude: ['dedication.md'] })]);
    expect(afterDelete(byFolder, 'novel/dedication.md')).toEqual([folder('novel', { exclude: ['notes.md'] })]);
  });

  it('says how its chapters’ numbers are written, and whether its top folders are parts (1116)', () => {
    const c = readCompile('novel', 'numbering: chapters\nchapter-words: true\nchapter-line: true\nparts: true\n');
    expect(c).toEqual(folder('novel', { numbering: 'chapters', chapterWords: true, chapterLine: true, parts: true }));
    expect(readCompile('novel', writeCompile(c)!)).toEqual(c);
    expect(writeCompile({ ...c, parts: false }, 'parts: true\nmine: 1\nnumbering: chapters\nchapter-words: true\nchapter-line: true\n')).toBe('mine: 1\nnumbering: chapters\nchapter-words: true\nchapter-line: true\n');
  });

  it('follows a template or cover renamed or moved, or the folder it is in; forgets it when deleted', () => {
    const byFolder = new Map([
      ['novel', folder('novel', { referenceDoc: 'templates/manuscript.docx', cover: 'novel/art/cover.png', exclude: ['notes.md'] })],
      ['poems', folder('poems', { referenceDoc: 'templates/manuscript.docx' })],
    ]);
    expect(afterRename(byFolder, 'templates/manuscript.docx', 'templates/book.docx')).toEqual([
      folder('novel', { referenceDoc: 'templates/book.docx', cover: 'novel/art/cover.png', exclude: ['notes.md'] }),
      folder('poems', { referenceDoc: 'templates/book.docx' }),
    ]);
    expect(afterRename(byFolder, 'novel/art', 'novel/pictures')).toEqual([folder('novel', { referenceDoc: 'templates/manuscript.docx', cover: 'novel/pictures/cover.png', exclude: ['notes.md'] })]);
    // Left out, and renamed in the same folder: one change to it.
    expect(afterRename(new Map([['novel', folder('novel', { cover: 'novel/notes.md.png', exclude: ['notes.md'] })]]), 'novel/notes.md', 'novel/old.md')).toEqual([folder('novel', { cover: 'novel/notes.md.png', exclude: ['old.md'] })]);
    expect(afterDelete(byFolder, 'templates')).toEqual([
      folder('novel', { cover: 'novel/art/cover.png', exclude: ['notes.md'] }),
      folder('poems'),
    ]);
    expect(afterDelete(byFolder, 'elsewhere.md')).toEqual([]);
  });
});

describe('Compile’s file written into as it is (0136)', () => {
  const HAND = [
    '# The house style: ask Ana before changing.',
    'title: "The Coast"  # the working title',
    'publisher: Lighthouse Press',
    'exclude:',
    '  - notes.md',
    '# Not a setting of Kuraa’s:',
    'isbn: 978-0-00-000000-0',
    '',
  ].join('\n');

  it('keeps the keys it does not know, and the comments, changing only what changed', () => {
    const was = readCompile('novel', HAND);
    // Nothing changed: the file as it was, to the letter.
    expect(writeCompile(was, HAND)).toBe(HAND);
    // A format, a target, one more left out: those lines alone.
    const now = writeCompile({ ...withIncluded(was, 'research', false), format: 'pdf', target: 80000 }, HAND)!;
    expect(now).toContain('# The house style: ask Ana before changing.\n');
    expect(now).toContain('title: "The Coast" # the working title\n');
    expect(now).toContain('publisher: Lighthouse Press\n');
    expect(now).toContain('# Not a setting of Kuraa’s:\nisbn: 978-0-00-000000-0\n');
    expect(now).toContain('exclude:\n  - notes.md\n  - research\n');
    expect(readCompile('novel', now)).toEqual(folder('novel', { title: 'The Coast', format: 'pdf', target: 80000, exclude: ['notes.md', 'research'] }));
    // A title changed where it is, its comment kept; one taken away, its line gone and no other.
    expect(writeCompile({ ...was, title: 'The Shore' }, HAND)).toContain('title: "The Shore" # the working title\n');
    const untitled = writeCompile({ ...was, title: null, exclude: [] }, HAND)!;
    expect(untitled).not.toMatch(/^title:|^exclude:/m);
    expect(untitled).toContain('publisher: Lighthouse Press\n');
    expect(untitled).toContain('isbn: 978-0-00-000000-0\n');
  });

  it('is no file once nothing is said in it at all; and a file that is no mapping is written afresh', () => {
    const mine = writeCompile(folder('novel', { title: 'T' }))!;
    expect(writeCompile(folder('novel'), mine)).toBeNull();
    expect(writeCompile(folder('novel'), 'publisher: Lighthouse Press\ntitle: T\n')).toBe('publisher: Lighthouse Press\n');
    expect(writeCompile(folder('novel', { title: 'T' }), '- a list\n')).toBe(mine);
    expect(writeCompile(folder('novel', { title: 'T' }), 'title: [unclosed\n')).toBe(mine);
    expect(writeCompile(folder('novel', { title: 'T' }), null)).toBe(mine);
  });
});

describe('the day a book’s target is to be reached by (1159)', () => {
  it('is kept beside the target, and only where it is a day', () => {
    const c = readCompile('novel', 'target-words: 80000\ntarget-date: 2027-06-30\n');
    expect(c).toMatchObject({ target: 80000, targetDate: '2027-06-30' });
    expect(readCompile('novel', writeCompile(c, null)!)).toEqual(c);
    expect(readCompile('novel', 'target-date: 2027-02-30\n').targetDate).toBeNull();
    expect(readCompile('novel', 'target-date: in June\n').targetDate).toBeNull();
  });

  it('says the words a day that reach it, today’s among them', () => {
    expect(wordsADay(70000, 80000, '2027-01-10', '2027-01-01')).toBe(1000);
    expect(wordsADay(79999, 80000, '2027-01-01', '2027-01-01')).toBe(1);
    expect(wordsADay(80000, 80000, '2027-01-10', '2027-01-01')).toBeNull();
    expect(wordsADay(0, 80000, '2026-12-31', '2027-01-01')).toBeNull();
  });
});
