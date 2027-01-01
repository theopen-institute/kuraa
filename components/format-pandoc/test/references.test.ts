// A Pandoc document's references (0109): images, links and definitions, with
// where each target is written; nothing in code; and written again when files move.
import { describe, expect, it } from 'vitest';
import { movedBy, rewriteReferences } from '@kuraa-writer/kernel';
import { pandocReferences } from '../src/references.js';
import { pandocMarkdown as md } from '../src/index.js';
import { displayWidth, writeGrid } from '../src/grid.js';
import { corpusFiles, hasPandoc, pandocAst } from '../../../dev/tests/format-helpers.js';

const targets = (text: string) => pandocReferences(text).map((r) => [r.kind, r.target, text.slice(r.from, r.to)]);

describe('pandoc references', () => {
  it('finds images, links and definitions, each where its target is written', () => {
    const text = [
      '---',
      'title: "A [trip](not-a-link.md)"',
      '---',
      '',
      'The ![bay [at dawn]](report.md.files/bay.jpg "The bay"){width=50%} and [notes](notes.md#day-2).',
      '',
      '![](<report.md.files/a b.png>) and [nested](a_(b).md) and <https://example.org>.',
      '',
      '[ref]: ../data/table.csv "A table"',
      '',
      'Use [the table][ref].',
    ].join('\n');
    expect(targets(text)).toEqual([
      ['image', 'report.md.files/bay.jpg', 'report.md.files/bay.jpg'],
      ['link', 'notes.md#day-2', 'notes.md#day-2'],
      ['image', 'report.md.files/a b.png', '<report.md.files/a b.png>'],
      ['link', 'a_(b).md', 'a_(b).md'],
      // The autolink names an address, written without `](…)`: not a target to write again.
      ['definition', '../data/table.csv', '../data/table.csv'],
    ]);
  });

  it('writes the bibliographies of the header again, in the quotes they had (1149)', () => {
    const moved = movedBy([['refs.bib', 'sources/all refs.bib'], ['ch/a.md', 'ch/deep/a.md']]);
    const again = (header: string) => {
      const text = `---\ntitle: A # kept\n${header}\n---\n\nText.\n`;
      return rewriteReferences(text, pandocReferences(text), 'ch/a.md', 'ch/deep/a.md', moved)?.replace(/^---\ntitle: A # kept\n|\n---\n\nText\.\n$/g, '') ?? null;
    };
    expect(again('bibliography: ../refs.bib # ours')).toBe('bibliography: ../../sources/all refs.bib # ours');
    expect(again('bibliography: "../refs.bib"')).toBe('bibliography: "../../sources/all refs.bib"');
    expect(again("bibliography: ['../refs.bib', own.bib]")).toBe("bibliography: ['../../sources/all refs.bib', ../own.bib]");
    expect(again('bibliography:\n  - ../refs.bib\n  - https://example.org/b.bib')).toBe('bibliography:\n  - ../../sources/all refs.bib\n  - https://example.org/b.bib');
    expect(again('other: ../refs.bib')).toBeNull();
    // Lines ended as Windows ends them, and a name that needs quotes.
    const text = '---\r\ntitle: A\r\nbibliography: refs.bib\r\n---\r\n\r\nText.\r\n';
    expect(rewriteReferences(text, pandocReferences(text), 'a.md', 'a.md', movedBy([['refs.bib', 'a, b: c.bib']]))).toBe(text.replace('refs.bib', '"a, b: c.bib"'));
  });

  it('counts nothing in code', () => {
    expect(targets('```\n![x](a.png)\n```\n\nAnd `[y](b.md)` too.\n')).toEqual([]);
  });

  it('writes them again when a document and its files move', () => {
    const text = '# Trip\n\n![The bay](report.md.files/bay.jpg){width=50%}\n\nSee [data](../data.csv) and `![code](report.md.files/x.png)`.\n';
    const moved = movedBy([['ch/report.md', 'ch/deep/trip.md'], ['ch/report.md.files', 'ch/deep/trip.md.files']]);
    expect(rewriteReferences(text, pandocReferences(text), 'ch/report.md', 'ch/deep/trip.md', moved)).toBe(
      '# Trip\n\n![The bay](trip.md.files/bay.jpg){width=50%}\n\nSee [data](../../data.csv) and `![code](report.md.files/x.png)`.\n',
    );
  });

  it('writes them again within a grid table, whose lines stay as wide as each other', () => {
    const rows = [['Figure', 'Source'], ['![bay](report.md.files/bay.jpg)', '[data](../data.csv)'], ['湾 ![b](report.md.files/b.png)', 'none\n[notes](notes.md)']];
    const tableOf = (t: string) => t.split('\n\n')[1]!.split('\n');
    const moving = (widths: number[], to: string, files: string, expected: string[]) => {
      const text = `Before.\n\n${writeGrid(rows, '-c', widths)}\n\nAfter [l](x.md).\n`;
      expect(md.parse(text).doc.child(1).type.name).toBe('table');
      const out = rewriteReferences(text, pandocReferences(text), 'ch/report.md', to, movedBy([['ch/report.md', to], ['ch/report.md.files', files]]))!;
      // Every line as wide as the first, and the table a table still, with each target written anew.
      expect(new Set(tableOf(out).map(displayWidth)).size).toBe(1);
      const parsed = md.parse(out).doc;
      expect(parsed.child(1).type.name).toBe('table');
      const found: string[] = [];
      parsed.descendants((node) => {
        if (node.type.name === 'image') found.push(String(node.attrs.src));
        for (const m of node.marks) if (m.type.name === 'link' && !found.includes(String(m.attrs.href))) found.push(String(m.attrs.href));
      });
      expect(found).toEqual(expected);
      return { was: tableOf(text), now: tableOf(out) };
    };
    const deeper = ['trip-report.md.files/bay.jpg', '../../../../../data.csv', 'trip-report.md.files/b.png', '../../../../notes.md', '../../../../x.md'];
    const shorter = ['r.md.files/bay.jpg', 'data.csv', 'r.md.files/b.png', 'ch/notes.md', 'ch/x.md'];
    // Longer targets: each column is widened, on every line of the table, by what its longest line lacks.
    const wider = moving([], 'ch/a/long/way/down/trip-report.md', 'ch/a/long/way/down/trip-report.md.files', deeper);
    expect(wider.was[0]).toBe(`+${'-'.repeat(33)}+${'-'.repeat(21)}+`);
    expect(wider.now[0]).toBe(`+${'-'.repeat(38)}+${'-'.repeat(33)}+`);
    expect(wider.now[2]).toMatch(/^\+=+\+:=+:\+$/);
    // Where a column has room, its width is kept; and so with shorter targets, the cell padded (the first column;
    // a target of the second is longer from the folder above, by one more than its cell has to spare).
    const roomy = moving([60, 60], 'ch/a/long/way/down/trip-report.md', 'ch/a/long/way/down/trip-report.md.files', deeper);
    expect(roomy.now[0]).toBe(roomy.was[0]);
    const less = moving([], 'r.md', 'r.md.files', shorter);
    expect(less.now[0]).toBe(`+${'-'.repeat(33)}+${'-'.repeat(22)}+`);
  });

  it('writes them again within a grid table in a list, and in one with a cell across columns', () => {
    const table = (width: number, a: string, image: string) => `- item\n\n  +${'-'.repeat(width)}+-----+\n  | ${a.padEnd(width - 2)} | b   |\n  +${'='.repeat(width)}+=====+\n  | ${image.padEnd(width - 2)} | 2   |\n  +${'-'.repeat(width)}+-----+\n`;
    const moved = movedBy([['f', 'figures/2024']]);
    const inList = table(16, 'a', '![x](f/a.png)');
    expect(rewriteReferences(inList, pandocReferences(inList), 'd.md', 'd.md', moved)).toBe(table(26, 'a', '![x](figures/2024/a.png)'));
    const crlf = inList.replace(/\n/g, '\r\n');
    expect(rewriteReferences(crlf, pandocReferences(crlf), 'd.md', 'd.md', moved)).toBe(table(26, 'a', '![x](figures/2024/a.png)').replace(/\n/g, '\r\n'));
    // A cell across two columns ends where the last of them does.
    const spanning = '+-------+-------+\n| a     | b     |\n+=======+=======+\n| ![x](f/a.png) |\n+-------+-------+\n';
    expect(rewriteReferences(spanning, pandocReferences(spanning), 'd.md', 'd.md', moved))
      .toBe('+-------+------------------+\n| a     | b                |\n+=======+==================+\n| ![x](figures/2024/a.png) |\n+-------+------------------+\n');
    // A line of the table with no edge where the column ends (a cell across the columns, above): nothing is known to keep.
    const under = '+------------+----+\n| a long cell     |\n+============+====+\n| [x](f/a.x) | 2  |\n+------------+----+\n';
    expect(pandocReferences(under)[0]!.column).toBeUndefined();
    // A pipe table's lines are as long as they are.
    const pipe = '| a | b |\n|---|---|\n| ![x](f/a.png) | 2 |\n';
    expect(pandocReferences(pipe)[0]!.column).toBeUndefined();
    expect(rewriteReferences(pipe, pandocReferences(pipe), 'd.md', 'd.md', moved)).toBe(pipe.replace('f/a.png', 'figures/2024/a.png'));
  });

  describe('within a simple or a multiline table, whose columns are where their dashes are (0136)', () => {
    const simple = [
      '  Name    Link                  Note',
      '-------  --------------------  -----',
      '  one    [a](f/a.md)           x',
      '  two    ![b](f/b.png) and c   y',
      '  three                        z',
      '  four   [d](f/d.md)',
      '',
      'Table: With a [caption](f/c.md).',
      '',
    ].join('\n');
    // What is wide (a character of Chinese is two columns) counts as it is shown.
    const wide = 'Name     Link          Note\n-------  ------------  -----\none      [a](f/a.md)   x\n湾       [b](f/b.md)   y\n湾湾湾湾 [c](f/c.md)   湾\n';
    const multiline = [
      '--------------------------------------',
      'Name     Link             Note',
      '-------  ---------------  -----------',
      'one      [a](f/a.md)      x and',
      '         more             words',
      '',
      'two      ![b](f/b.png)    y',
      '--------------------------------------',
      '',
    ].join('\n');
    const inDiv = `::: note\n${wide}:::\n`;
    const last = '  a     b\n-----  -----\n  1    [l](f/a.md) more\n';
    /** What Pandoc reads, the targets as they will be once moved, and without the widths of columns (a multiline table's change as it widens). */
    const read = (text: string, from: string, to: string) => JSON.parse(JSON.stringify(pandocAst(text), (key, value: unknown) => {
      if (value && typeof value === 'object' && (value as { t?: string }).t === 'ColWidth') return 'width';
      return from && typeof value === 'string' && value.startsWith(from) ? to + value.slice(from.length) : value;
    }));
    const moving = (text: string, from: string, to: string) => {
      const out = rewriteReferences(text, pandocReferences(text), 'd.md', 'd.md', movedBy([[from, to]]))!;
      expect(out).not.toBeNull();
      expect(md.serialize(md.parse(out).doc)).toBe(out.replace(/\n*$/, '\n'));
      if (hasPandoc) expect(read(out, '', '')).toEqual(read(text, `${from}/`, `${to}/`));
      return out;
    };

    it('keeps each cell in its column as a target grows or shrinks: room in the cell first, then the column widened before the next', () => {
      for (const text of [simple, wide, multiline, inDiv, last]) {
        const longer = moving(text, 'f', 'figures/2024');
        moving(longer, 'figures/2024', 'f');
        moving(text, 'f', 'g');
      }
      expect(moving(simple, 'f', 'figures/2024').split('\n')).toEqual([
        '  Name    Link                           Note',
        '-------  --------------------           -----',
        '  one    [a](figures/2024/a.md)         x',
        '  two    ![b](figures/2024/b.png) and c y',
        '  three                                 z',
        '  four   [d](figures/2024/d.md)',
        '',
        'Table: With a [caption](figures/2024/c.md).',
        '',
      ]);
      // A rule of dashes alone is longer by as much; what has room keeps its width.
      expect(moving(multiline, 'f', 'figures/2024').split('\n')[0]).toBe('-'.repeat(46));
      expect(moving(multiline, 'f', 'g').split('\n')).toEqual([
        '--------------------------------------',
        'Name     Link             Note',
        '-------  ---------------  -----------',
        'one      [a](g/a.md)      x and',
        '         more             words',
        '',
        'two      ![b](g/b.png)    y',
        '--------------------------------------',
        '',
      ]);
    });

    it('says nothing of a column for a target in the last, which ends where its line does', () => {
      expect(pandocReferences(last)[0]!.column).toBeUndefined();
      expect(pandocReferences(simple).map((r) => r.column === undefined)).toEqual([false, false, false, true]);
    });
  });
});

describe('a reference written for a new path by itself (0428, F2: Reference.write)', () => {
  const text = [
    'The ![bay](report.md.files/bay.jpg "The bay") and [notes](notes.md#day-2) and [spaced](<my notes.md>).',
    '',
    '![encoded](figures/a%20b.png?raw=1) and [plain](a.md).',
    '',
    '[ref]: ../data/table.csv "A table"',
    '',
    'Use [the table][ref].',
  ].join('\r\n');
  const paths = ['x.png', 'deep/new name (2).png', 'a/b<c>.md', 'files/über.md'];

  it('writes what the kernel writes for it, for each path', () => {
    let compared = 0;
    for (const source of [text, ...corpusFiles(/\.(md|rmd)$/i).map((f) => f.text)]) {
      for (const ref of pandocReferences(source)) {
        if (ref.column) continue;
        for (const path of paths) {
          // The document at the top: the path is written as it is, relative to it.
          const kernel = rewriteReferences(source, [ref], 'd.md', 'd.md', () => path);
          if (kernel === null) continue;
          expect(source.slice(0, ref.from) + ref.write!(path) + source.slice(ref.to), `${ref.target} → ${path}`).toBe(kernel);
          compared++;
        }
      }
    }
    expect(compared).toBeGreaterThan(20);
  });
});
