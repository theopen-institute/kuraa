// A Pandoc document's references (0109): images, links and definitions, with
// where each target is written; nothing in code; and written again when files move.
import { describe, expect, it } from 'vitest';
import { movedBy, rewriteReferences } from '@kuraa/kernel';
import { pandocReferences } from '../src/references.js';
import { pandocMarkdown as md } from '../src/index.js';
import { displayWidth, writeGrid } from '../src/grid.js';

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
});
