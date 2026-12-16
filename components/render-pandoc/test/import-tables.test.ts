// A document's tables as the editor can have them, where it is imported (0683).
import { describe, expect, it } from 'vitest';
import { editorTables } from '../src/import-tables.js';

const A = ['', [], []];
const plain = (s: string) => ({ t: 'Plain', c: [{ t: 'Str', c: s }] });
const para = (s: string) => ({ t: 'Para', c: [{ t: 'Str', c: s }] });
const cell = (blocks: unknown[], span = 1) => [A, { t: 'AlignDefault' }, 1, span, blocks];
const row = (...cells: unknown[]) => [A, cells];
const table = (head: unknown[], body: unknown[]) => ({
  t: 'Table',
  c: [A, [null, []], [[{ t: 'AlignDefault' }, { t: 'ColWidthDefault' }], [{ t: 'AlignDefault' }, { t: 'ColWidthDefault' }]], [A, head], [[A, 0, [], body]], [A, []]],
});
/** Each block's kind and the words in it. */
const words = (v: unknown): string[] => (Array.isArray(v) ? v.flatMap(words) : v && typeof v === 'object' ? ((v as { t?: string }).t === 'Str' ? [String((v as { c: unknown }).c)] : words((v as { c?: unknown }).c)) : []);
const texts = (blocks: { t: string; c?: unknown }[]) => blocks.map((b) => `${b.t}: ${words(b.c).join(' / ')}`);

describe('tables made ones the editor holds, as a document is imported (0683)', () => {
  it('keeps a table of one header row and a paragraph in each cell', () => {
    const t = table([row(cell([plain('Year')]), cell([plain('What')]))], [row(cell([plain('2026')]), cell([plain('Founded')]))]);
    expect(editorTables([t as never])).toEqual([t]);
  });

  it('gives a table with no header row its first row as one', () => {
    const t = table([], [row(cell([plain('Year')]), cell([plain('What')])), row(cell([plain('2026')]), cell([plain('Founded')]))]);
    const [kept] = editorTables([t as never]) as { c: unknown[] }[];
    expect((kept!.c[3] as unknown[])[1]).toHaveLength(1);
    expect((kept!.c[4] as unknown[][])[0]![3]).toHaveLength(1);
  });

  it('lays out a table it cannot hold (a cell spanning columns, a list in a cell) as what its cells hold, row after row', () => {
    const list = { t: 'BulletList', c: [[plain('Secured First Rank')], [plain('Studied Linguistics')]] };
    const t = table([], [row(cell([plain('Educational Qualifications')], 2)), row(cell([para('PhD, 2026'), list]), cell([plain('Pune')]))]);
    expect(texts(editorTables([para('Before') as never, t as never, para('After') as never]))).toEqual([
      'Para: Before',
      'Para: Educational Qualifications',
      'Para: PhD, 2026',
      'BulletList: Secured First Rank / Studied Linguistics',
      'Para: Pune',
      'Para: After',
    ]);
  });

  it('looks within lists and quotes, and lays out a table inside one laid out', () => {
    const inner = table([], [row(cell([plain('a')], 2))]);
    const outer = table([], [row(cell([inner], 2))]);
    const quote = { t: 'BlockQuote', c: [outer] };
    expect(texts(editorTables([quote as never]))).toEqual(['BlockQuote: a']);
  });
});
