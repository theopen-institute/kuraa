// A Word document's comments kept as it is converted (0199): its changes
// accepted in pandoc's document, its comments marked where they are; and, with
// the built-in pandoc where it has been fetched, a .docx made by pandoc with
// comments and tracked changes read back.
import { beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { docxHasComments, keepComments, takeComments } from '../src/comments.js';
import { pandocRenderer } from '../src/index.js';
import { pandocWasm } from '../src/where.js';
import { localJobs, type LocalJobs } from './local-jobs.js';

const str = (c: string) => ({ t: 'Str', c });
const span = (classes: string[], kv: [string, string][], content: unknown[]) => ({ t: 'Span', c: [['', classes, kv], content] });
const para = (...c: unknown[]) => ({ t: 'Para', c });

describe('keeping comments in pandoc’s document', () => {
  it('accepts the changes Word tracks, and marks each comment where it is', () => {
    const doc = {
      blocks: [
        para(str('We'), span(['insertion'], [['author', 'Ed']], [str('came')]), span(['deletion'], [], [str('went')]), str('to'),
          span(['comment-start'], [['comment-id', '7'], ['author', 'Ada'], ['date', '2024-01-05T10:00:00Z']], [str('Which?')]),
          { t: 'Strong', c: [str('the'), str('harbour')] }, span(['comment-end'], [['comment-id', '7']], [])),
        para(str('Joined'), span(['paragraph-deletion'], [], [])),
        para(str('to this.'), span(['paragraph-insertion'], [], [])),
      ],
    };
    const found = keepComments(doc);
    expect(found).toEqual([{ id: '0', author: 'Ada', date: '2024-01-05T10:00:00Z' }]);
    expect(doc.blocks).toEqual([
      para(str('We'), str('came'), str('to'), str('⟦c:0⟧'), { t: 'Strong', c: [str('the'), str('harbour')] }, str('⟦/c:0⟧')),
      para(str('Joined'), str('to this.')),
      { t: 'Div', c: [['kuraa-comment-0', ['kuraa-comment'], []], [para(str('Which?'))]] },
    ]);
  });

  it('takes the comments’ text out of the Markdown written', () => {
    const md = 'We came to ⟦c:0⟧**the harbour**⟦/c:0⟧.\n\n::: {#kuraa-comment-0 .kuraa-comment}\nWhich *one*?\n:::\n';
    expect(takeComments(md, [{ id: '0', author: 'Ada', date: null }])).toEqual({
      markdown: 'We came to ⟦c:0⟧**the harbour**⟦/c:0⟧.\n',
      comments: [{ id: '0', author: 'Ada', date: null, body: 'Which *one*?' }],
    });
  });

  it('keeps both ends of two comments ending together, the second inside the first as pandoc gives it (0216)', () => {
    const doc = {
      blocks: [para(
        span(['comment-start'], [['comment-id', '0']], [str('A')]), span(['comment-start'], [['comment-id', '1']], [str('B')]), str('words'),
        span(['comment-end'], [['comment-id', '1']], [span(['comment-end'], [['comment-id', '0']], [])]),
      )],
    };
    keepComments(doc);
    expect(doc.blocks[0]).toEqual(para(str('⟦c:0⟧'), str('⟦c:1⟧'), str('words'), str('⟦/c:1⟧'), str('⟦/c:0⟧')));
  });

  it('tells a .docx with comments by the part Word keeps them in', () => {
    expect(docxHasComments(new TextEncoder().encode('PK…word/document.xml…word/comments.xml…'))).toBe(true);
    expect(docxHasComments(new TextEncoder().encode('PK…word/document.xml…'))).toBe(false);
  });
});

// Its programs run here, and handed as jobs to where WebAssembly runs (0300).
describe.skipIf(!pandocWasm()).each(['here', 'there'] as const)('a .docx with comments, converted, pandoc run %s', (where) => {
  const scratch = (p: string) => mkdtempSync(join(tmpdir(), p));
  let jobs: LocalJobs | undefined;
  beforeAll(async () => {
    if (where === 'there') jobs = await localJobs();
  });
  const ctx = (s: string) => ({ scratch: s, workspace: s, read: async () => null, timeLimitMs: 60_000, signal: new AbortController().signal, log: () => {}, status: () => {}, ...(jobs ? { webAssembly: jobs } : {}) });

  it('keeps them, marked, its tracked changes accepted; and leaves them out unasked', async () => {
    jobs?.jobs.splice(0);
    // A .docx made by pandoc from Markdown with comments and a tracked change.
    const s = scratch('kuraa-docx-');
    writeFileSync(join(s, 'in.md'), [
      '# Arrival', '',
      'We came [by sea]{.insertion author="Ed" date="2024-01-05T10:00:00Z"}[ on foot]{.deletion author="Ed" date="2024-01-05T10:00:00Z"} to [Which *one*?]{.comment-start id="0" author="Ada Byron" date="2024-01-05T10:00:00Z"}the **old** harbour[]{.comment-end id="0"}.', '',
    ].join('\n'));
    const made = await pandocRenderer.render(ctx(join(s, 'r')) as never, { input: join(s, 'in.md'), format: 'docx' });
    expect(made.ok).toBe(true);
    const docx = readFileSync(join(s, 'r', made.output!));

    const c = scratch('kuraa-conv-');
    writeFileSync(join(c, 'in.docx'), docx);
    const kept = await pandocRenderer.convert!(ctx(c) as never, { input: join(c, 'in.docx'), comments: true });
    expect(kept.ok).toBe(true);
    expect(kept.markdown).toContain('We came by sea to ⟦c:0⟧the **old** harbour⟦/c:0⟧.');
    expect(kept.comments).toEqual([{ id: '0', author: 'Ada Byron', date: '2024-01-05T10:00:00Z', body: 'Which *one*?' }]);

    const p = scratch('kuraa-conv-');
    writeFileSync(join(p, 'in.docx'), docx);
    const plain = await pandocRenderer.convert!(ctx(p) as never, { input: join(p, 'in.docx') });
    expect(plain.markdown).toContain('We came by sea to the **old** harbour.');
    expect(plain.comments).toBeUndefined();
    // Two runs each: the render (read, write) and each conversion (read into a tree, its tables made the editor's: 0683).
    if (jobs) expect(jobs.jobs.map((j) => j.program)).toEqual(Array(6).fill('pandoc'));
  });
});
