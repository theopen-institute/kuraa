// A folder compiled (0093): its folders and documents in the file tree's order,
// those left out skipped, how deep each is its heading's level; joined under
// the book's title.
import { describe, expect, it } from 'vitest';
import { anchored, bookItems, chapters, documentsInOrder, headingsDown, inWords, joinBook, NUMBER_LINE, PART, roman, separatorBlock, withoutHeader, type BookPart } from '../src/book.js';

describe('a folder’s book', () => {
  const entries = [
    { path: 'novel/b.md', title: 'Boats', book: true },
    { path: 'novel/a.md', title: 'Arrival', book: true },
    { path: 'novel/notes.md', title: null, book: true },
    { path: 'novel/map.png' },
    { path: 'novel/.kuraa-order' },
    { path: 'novel/.kuraa-compile.yml' },
    { path: 'novel/coast/cliffs.md', title: 'Cliffs', book: true },
    { path: 'novel/coast/beach.Rmd', title: 'Beach', book: true },
    { path: 'novel/research/sources.md', title: 'Sources', book: true },
    { path: 'novel/pictures/map.png' },
    { path: 'elsewhere.md', title: 'Elsewhere', book: true },
  ];

  it('is in the tree’s order: by name (folders first, then the untitled, then titles: 0270), or as arranged', () => {
    expect(documentsInOrder('novel', entries, new Map(), [])).toEqual(['novel/coast/beach.Rmd', 'novel/coast/cliffs.md', 'novel/research/sources.md', 'novel/notes.md', 'novel/a.md', 'novel/b.md']);
    const orders = new Map([['novel', ['b.md', 'coast', 'a.md']], ['novel/coast', ['cliffs.md']]]);
    // What an order does not name first, by name; then what it names (0306).
    expect(documentsInOrder('novel', entries, orders, [])).toEqual(['novel/research/sources.md', 'novel/notes.md', 'novel/b.md', 'novel/coast/beach.Rmd', 'novel/coast/cliffs.md', 'novel/a.md']);
  });

  it('leaves out what is left out, a folder with all in it', () => {
    expect(documentsInOrder('novel', entries, new Map(), ['novel/coast', 'novel/notes.md'])).toEqual(['novel/research/sources.md', 'novel/a.md', 'novel/b.md']);
    expect(documentsInOrder('', entries, new Map(), ['novel'])).toEqual(['elsewhere.md']);
  });

  it('gives each its level: folders’ headings one deeper each folder down; a folder with no heading adds none; a folder with no documents, nothing', () => {
    const levels = (noHeading: string[] = []) => bookItems('novel', entries, new Map([['novel', ['coast', 'a.md', 'research']]]), ['novel/b.md', 'novel/notes.md'], noHeading).map((i) => `${i.level} ${i.path}`);
    expect(levels()).toEqual(['1 novel/coast', '2 novel/coast/beach.Rmd', '2 novel/coast/cliffs.md', '1 novel/a.md', '1 novel/research', '2 novel/research/sources.md']);
    expect(levels(['novel/coast'])).toEqual(['1 novel/coast/beach.Rmd', '1 novel/coast/cliffs.md', '1 novel/a.md', '1 novel/research', '2 novel/research/sources.md']);
  });
});

describe('a folder with text of its own (0147)', () => {
  const entries = [
    { path: 'novel/one/index.md', title: 'Part One', book: true },
    { path: 'novel/one/a.md', title: 'Arrival', book: true },
    { path: 'novel/two/b.md', title: 'Boats', book: true },
    { path: 'novel/intro/index.md', title: 'Before', book: true },
  ];
  const texts = (_folder: string, names: readonly string[]) => (names.includes('index.md') ? 'index.md' : null);

  it('is headed by its text’s title, its text first under it, with no heading of its own', () => {
    const items = bookItems('novel', entries, new Map([['novel', ['intro', 'one', 'two']]]), [], [], texts);
    expect(items).toEqual([
      { kind: 'folder', path: 'novel/intro', name: 'Before', level: 1 },
      { kind: 'document', path: 'novel/intro/index.md', level: 2, text: true },
      { kind: 'folder', path: 'novel/one', name: 'Part One', level: 1 },
      { kind: 'document', path: 'novel/one/index.md', level: 2, text: true },
      { kind: 'document', path: 'novel/one/a.md', level: 2 },
      { kind: 'folder', path: 'novel/two', name: 'two', level: 1 },
      { kind: 'document', path: 'novel/two/b.md', level: 2 },
    ]);
    // Its text left out of the book: the folder is still headed by its text's title, as the tree shows it.
    expect(bookItems('novel', entries, new Map(), ['novel/one/index.md'], [], texts).find((i) => i.path === 'novel/one')).toMatchObject({ name: 'Part One' });
    const book = joinBook('Novel', [
      { kind: 'folder', name: 'Part One', level: 1 },
      { kind: 'document', level: 2, title: null, text: '---\ntitle: Part One\n---\n\nIt began.\n\n# A part of the part\n' },
    ]);
    expect(book).toContain('# Part One\n\nIt began.\n\n## A part of the part');
  });
});

describe('a book joined', () => {
  it('has its title as its header, folders’ names and documents’ titles as headings at their levels, and documents’ own headings below them', () => {
    const book = joinBook('The "Coast"', [
      { kind: 'document', level: 1, title: 'Arrival', text: '---\ntitle: Arrival\n---\n\nWe came.\n\n# The quay\n\nBoats.\n' },
      { kind: 'folder', level: 1, name: 'The North' },
      { kind: 'document', level: 2, title: 'Cliffs', text: '# Cliffs\n\nHigh.\n\n## Gulls\n' },
      { kind: 'document', level: 2, title: null, text: 'Untitled words.\n\n# Its own\n' },
    ]);
    expect(book).toBe('---\ntitle: "The \\"Coast\\""\n---\n\n# Arrival\n\nWe came.\n\n## The quay\n\nBoats.\n\n# The North\n\n## Cliffs\n\nHigh.\n\n#### Gulls\n\nUntitled words.\n\n## Its own\n');
  });

  it('gives a document’s heading its anchor, for links to it (0182), even as a chapter', () => {
    const parts = [
      { kind: 'document' as const, level: 1, title: 'Arrival', text: '# Arrival\n\nWe came.\n', anchor: 'kuraa-document-1' },
      { kind: 'document' as const, level: 1, title: null, text: 'Untitled words.\n' },
    ];
    expect(joinBook('B', parts)).toContain('# Arrival {#kuraa-document-1}\n\nWe came.\n\nUntitled words.\n');
    expect(joinBook({ title: 'B', numbering: 'chapters' }, parts)).toContain('# Chapter 1: Arrival {#kuraa-document-1}\n');
  });

  it('keeps a title marked unnumbered so with its anchor, in the same braces, as Pandoc reads the last alone (1115)', () => {
    const book = joinBook({ title: 'B', numbering: 'chapters' }, [
      { kind: 'document', level: 1, title: 'Preface {-}', text: 'Before.\n', anchor: 'kuraa-document-1' },
      { kind: 'document', level: 1, title: 'Arrival', text: 'We came.\n', anchor: 'kuraa-document-2' },
    ]);
    expect(book).toContain('# Preface {#kuraa-document-1 -}\n\nBefore.\n\n# Chapter 1: Arrival {#kuraa-document-2}\n');
  });

  it('anchors a document with no heading of its own where it begins, and a folder’s own text at its folder’s heading (0182)', () => {
    expect(anchored('Untitled words.\n\n# Its own\n', 'a')).toBe('[]{#a}Untitled words.\n\n# Its own\n');
    expect(anchored('## Its own\n\nWords.\n', 'a')).toBe('## Its own {#a}\n\nWords.\n');
    // A heading with an identifier of its own, a list, a quotation: an anchor of its own before them.
    expect(anchored('## Its own {#mine}\n', 'a')).toBe('[]{#a}\n\n## Its own {#mine}\n');
    expect(anchored('- one\n- two\n', 'a')).toBe('[]{#a}\n\n- one\n- two\n');
    expect(anchored('> said\n', 'a')).toBe('[]{#a}\n\n> said\n');
    const book = joinBook('B', [
      { kind: 'folder', name: 'Part One', level: 1, anchor: 'kuraa-document-1' },
      { kind: 'document', level: 2, title: null, text: 'It began.\n' },
      { kind: 'document', level: 2, title: null, text: 'Untitled.\n', anchor: 'kuraa-document-2' },
    ]);
    expect(book).toContain('# Part One {#kuraa-document-1}\n\nIt began.\n\n[]{#kuraa-document-2}Untitled.\n');
  });

  it('makes its top folders parts where asked, what is in them a level up; not one with no heading, nor a folder in a part (1116)', () => {
    const entries = ['a.md', 'one/b.md', 'one/deep/c.md', 'plain/two/d.md', 'plain/e.md'].map((path) => ({ path, title: path, book: true }));
    const items = bookItems('', entries, new Map([['', ['a.md', 'one', 'plain']], ['plain', ['two', 'e.md']]]), [], ['plain'], undefined, true);
    expect(items.map((i) => `${i.level} ${i.path}${i.kind === 'folder' && i.part ? ' part' : ''}`)).toEqual([
      '1 a.md', '1 one part', '1 one/deep', '2 one/deep/c.md', '1 one/b.md', '1 plain/two part', '1 plain/two/d.md', '1 plain/e.md',
    ]);
  });

  it('keeps headings at ###### at most', () => {
    const deep = joinBook('B', [{ kind: 'folder', level: 7, name: 'Deep' }, { kind: 'document', level: 6, title: 'Six', text: '# Seven\n' }]);
    expect(deep).toContain('###### Deep\n\n###### Six\n\n###### Seven\n');
  });

  it('moves headings down outside code only, and takes a header off', () => {
    expect(headingsDown('# A\n```\n# not a heading\n```\n## B\n###### six stays\n#hashtag')).toBe('## A\n```\n# not a heading\n```\n### B\n###### six stays\n#hashtag');
    expect(headingsDown('# A', 3)).toBe('#### A');
    expect(withoutHeader('---\ntitle: X\n---\nBody\n')).toBe('Body\n');
    expect(withoutHeader('No header\n---\n')).toBe('No header\n---\n');
  });
});

describe('a book’s own settings (0106)', () => {
  const scenes: BookPart[] = [
    { kind: 'folder', level: 1, name: 'Arrival' },
    { kind: 'document', level: 2, title: null, text: 'The boat.\n' },
    { kind: 'document', level: 2, title: null, text: '---\ntitle: Quay\n---\nThe quay.\n' },
    { kind: 'folder', level: 1, name: 'Departure' },
    { kind: 'document', level: 2, title: null, text: 'The tide.\n' },
  ];

  it('gives its title page, table of contents, numbered sections, export style (0471), Word template and cover in its header', () => {
    const book = joinBook({ title: 'The Coast', subtitle: 'A "novel"', author: 'Ada Byron', toc: true, numbering: 'sections', style: 'manuscript', referenceDoc: 'reference.docx', cover: 'cover.png' }, []);
    expect(book).toBe('---\ntitle: "The Coast"\nsubtitle: "A \\"novel\\""\nauthor: "Ada Byron"\ntoc: true\nnumber-sections: true\nstyle: "manuscript"\nreference-doc: "reference.docx"\ncover-image: "cover.png"\n---\n\n\n');
  });

  it('puts the separator between documents with no heading between them: a rule, or the text centred', () => {
    expect(joinBook({ title: 'B', separator: '* * *' }, scenes)).toContain('# Arrival\n\nThe boat.\n\n* * *\n\nThe quay.\n\n# Departure\n\nThe tide.\n');
    expect(joinBook({ title: 'B' }, scenes)).toContain('# Arrival\n\nThe boat.\n\nThe quay.\n\n# Departure');
    expect(separatorBlock('---')).toBe('* * *');
    expect(separatorBlock('#')).toBe('::: {.scene-break custom-style="Scene break" style="text-align: center"}\n\\#\n:::');
    expect(separatorBlock('~ * ~')).toContain('\n\\~ \\* \\~\n');
  });

  it('puts its front matter before all else, each without its title, its headings below any chapter’s, and never a chapter (1115)', () => {
    const book = joinBook({ title: 'B', numbering: 'chapters', separator: '#' }, [
      { kind: 'document', level: 1, title: 'Dedication', text: '---\ntitle: Dedication\n---\n\n# Dedication\n\nFor M.\n', anchor: 'kuraa-document-1', front: true },
      { kind: 'document', level: 2, title: null, text: '# Its own\n\nAll alike.\n', front: true },
      ...scenes,
    ]);
    expect(book).toBe('---\ntitle: "B"\n---\n\n::: {#kuraa-document-1 .kuraa-front-matter}\nFor M.\n:::\n\n::: {.kuraa-front-matter}\n## Its own\n\nAll alike.\n:::\n\n'
      + `# Chapter 1: Arrival\n\nThe boat.\n\n${separatorBlock('#')}\n\nThe quay.\n\n# Chapter 2: Departure\n\nThe tide.\n`);
  });

  it('asks for its figures by chapter only where its chapters are numbered (1115)', () => {
    expect(joinBook({ title: 'B', numbering: 'chapters', figuresByChapter: true }, scenes)).toContain('\ncrossref:\n  chapters: true\n');
    expect(joinBook({ title: 'B', numbering: 'sections', figuresByChapter: true }, scenes)).toContain('\ncrossref:\n  chapters: true\n');
    expect(joinBook({ title: 'B', figuresByChapter: true }, scenes)).not.toContain('crossref');
  });

  it('writes its chapters’ numbers in words and on a line of their own (1116)', () => {
    expect(chapters('# A\n# B {-}\n# C', { words: true })).toBe('# Chapter One: A\n# B {-}\n# Chapter Two: C');
    expect(chapters('# A', { line: true })).toBe(`# Chapter 1[: ]{.${NUMBER_LINE}}A`);
    expect(joinBook({ title: 'B', numbering: 'chapters', chapterWords: true, chapterLine: true }, scenes)).toContain(`# Chapter Two[: ]{.${NUMBER_LINE}}Departure\n`);
    // Only where it numbers its chapters.
    expect(joinBook({ title: 'B', numbering: 'sections', chapterWords: true, chapterLine: true }, scenes)).toContain('\n# Departure\n');
    expect([1, 12, 20, 21, 99, 100, 105, 321, 1000].map(inWords)).toEqual(['One', 'Twelve', 'Twenty', 'Twenty-One', 'Ninety-Nine', 'One Hundred', 'One Hundred Five', 'Three Hundred Twenty-One', '1000']);
  });

  it('heads its parts apart from its chapters, which are numbered on through them (1116)', () => {
    const book = joinBook({ title: 'B', numbering: 'chapters' }, [
      { kind: 'document', level: 1, title: 'Prologue', text: 'Before.\n' },
      { kind: 'folder', level: 1, name: 'The Shore', part: true, anchor: 'kuraa-document-1' },
      { kind: 'document', level: 1, title: null, text: 'Of the shore.\n' },
      { kind: 'document', level: 1, title: 'Arrival', text: '# The boat\n' },
      { kind: 'folder', level: 1, name: 'Interlude {-}', part: true },
      { kind: 'folder', level: 1, name: 'The Sea', part: true },
      { kind: 'document', level: 1, title: 'Departure', text: 'We left.\n' },
    ]);
    expect(book).toBe('---\ntitle: "B"\n---\n\n# Chapter 1: Prologue\n\nBefore.\n\n'
      + `# Part I[: ]{.${NUMBER_LINE}}The Shore {#kuraa-document-1 .${PART} .unnumbered}\n\nOf the shore.\n\n# Chapter 2: Arrival\n\n## The boat\n\n`
      + `# Interlude {.${PART} .unnumbered -}\n\n# Part II[: ]{.${NUMBER_LINE}}The Sea {.${PART} .unnumbered}\n\n# Chapter 3: Departure\n\nWe left.\n`);
    // As render-pandoc's parts.ts looks for them.
    expect([PART, NUMBER_LINE]).toEqual(['kuraa-part', 'kuraa-number-line']);
    expect([1, 4, 9, 14, 40].map(roman)).toEqual(['I', 'IV', 'IX', 'XIV', 'XL']);
  });

  it('numbers its top-level headings as chapters, outside code, but those marked unnumbered', () => {
    const book = joinBook({ title: 'B', numbering: 'chapters' }, [
      { kind: 'document', level: 1, title: 'Dedication {-}', text: 'For M.\n' },
      ...scenes,
      { kind: 'document', level: 1, title: 'Notes', text: '```\n# not a heading\n```\n# Its own {#own .unnumbered}\n' },
    ]);
    expect(book).toContain('# Dedication {-}\n\nFor M.\n\n# Chapter 1: Arrival\n');
    expect(book).toContain('# Chapter 2: Departure\n');
    expect(book).toContain('# Chapter 3: Notes\n\n```\n# not a heading\n```\n## Its own {#own .unnumbered}\n');
    expect(chapters('# A\n## B\n# C {.unnumbered}\n#D')).toBe('# Chapter 1: A\n## B\n# C {.unnumbered}\n#D');
  });
});
