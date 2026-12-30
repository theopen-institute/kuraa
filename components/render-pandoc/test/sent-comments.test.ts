// A book's documents' comments in its Word render (0999, after 0216): each on its words in its own document's part of
// the book, which begins at that document's anchor (0182) and runs to the next one's; one on a whole document at the
// start of its part; one whose words are not in its part (its document left out, or the words not in the book) left
// out, and counted. With the built-in pandoc where it has been fetched, the .docx made so: each comment Word's own, by
// its author, its ids apart, on its words.
import { describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import type { SentComment } from '@kuraa-writer/run-kit';
import { putComments } from '../src/sent-comments.js';
import { pandocRenderer } from '../src/index.js';
import { pandocWasm } from '../src/where.js';

const str = (c: string) => ({ t: 'Str', c });
const sp = { t: 'Space' };
const words = (s: string) => s.split(' ').flatMap((w, i) => (i ? [sp, str(w)] : [str(w)]));
const header = (id: string, s: string) => ({ t: 'Header', c: [1, [id, [], []], words(s)] });
const para = (s: string) => ({ t: 'Para', c: words(s) });
const start = (id: string, author: string, text: string) => ({ t: 'Span', c: [['', ['comment-start'], [['id', id], ['author', author]]], words(text)] });
const end = (id: string) => ({ t: 'Span', c: [['', ['comment-end'], [['id', id]]], []] });

/** A book of two documents (as compile joins them, each beginning at its anchor) whose last words are the same. */
const BOOK = '---\ntitle: "Book"\n---\n\n# Arrival {#kuraa-document-1}\n\nThe sea came in at dawn.\n\n# Departure {#kuraa-document-2}\n\nThe sea went out at dawn.\n';
const PARTS = ['kuraa-document-1', 'kuraa-document-2'];
const COMMENTS: SentComment[] = [
  { quote: { exact: 'at dawn' }, by: 'Ada', text: 'Which dawn?', replies: [], within: 'kuraa-document-1' },
  { quote: null, by: 'Ben', text: 'Too short.', replies: [], within: 'kuraa-document-2' },
  { quote: { exact: 'at dawn' }, by: 'Ben', text: 'Again?', replies: [{ by: 'Ada', text: 'Yes.' }], within: 'kuraa-document-2' },
  // Its words are in the book, but not in its own document: left out.
  { quote: { exact: 'went out' }, by: 'Ada', text: 'Not here.', replies: [], within: 'kuraa-document-1' },
  // Its document is not in the book: left out.
  { quote: { exact: 'The sea' }, by: 'Ada', text: 'Left out.', replies: [], within: 'kuraa-document-3' },
];

describe('a book’s comments put into pandoc’s tree', () => {
  it('each on its words in its own document’s part; on the whole document at its part’s start; the rest left out', () => {
    const tree = { blocks: [header('kuraa-document-1', 'Arrival'), para('The sea came in at dawn.'), header('kuraa-document-2', 'Departure'), para('The sea went out at dawn.')] };
    expect(putComments(tree as never, COMMENTS, PARTS)).toEqual({ placed: 2, atStart: 1, leftOut: 2, threads: [{ ids: ['0'], resolved: false }, { ids: ['1'], resolved: false }, { ids: ['2', '3'], resolved: false }] });
    expect(tree.blocks[1]).toEqual({ t: 'Para', c: [...words('The sea came in'), sp, start('0', 'Ada', 'Which dawn?'), str('at'), sp, str('dawn'), end('0'), str('.')] });
    expect(tree.blocks[3]).toEqual({ t: 'Para', c: [
      start('1', 'Ben', 'On the document: Too short.'), end('1'),
      ...words('The sea went out'), sp, start('2', 'Ben', 'Again?'), start('3', 'Ada', 'Yes.'), str('at'), sp, str('dawn'), end('3'), end('2'), str('.'),
    ] });
  });

  it('a part runs to where the next document begins, though nothing is said of that one', () => {
    const tree = { blocks: [header('kuraa-document-1', 'Arrival'), para('Calm.'), header('kuraa-document-2', 'Departure'), para('The sea went out.')] };
    expect(putComments(tree as never, [{ quote: { exact: 'went out' }, by: 'Ada', text: 'Hm.', replies: [], within: 'kuraa-document-1' }], PARTS)).toEqual({ placed: 0, atStart: 0, leftOut: 1, threads: [] });
  });
});

describe.skipIf(!pandocWasm())('a book’s comments in the Word file pandoc makes', () => {
  it('each Word’s own, by its author, its ids apart, on its words in its own document', async () => {
    const s = mkdtempSync(join(tmpdir(), 'kuraa-book-comments-'));
    writeFileSync(join(s, 'book.md'), BOOK);
    const ctx = { scratch: join(s, 'r'), workspace: s, read: async () => null, timeLimitMs: 60_000, signal: new AbortController().signal, log: () => {}, status: () => {} };
    const made = await pandocRenderer.render(ctx as never, { input: join(s, 'book.md'), format: 'docx', comments: COMMENTS, parts: PARTS });
    expect(made.ok).toBe(true);
    expect(made.comments).toEqual({ placed: 2, atStart: 1, leftOut: 2 });
    const zip = unzipSync(readFileSync(join(s, 'r', made.output!)));
    const comments = strFromU8(zip['word/comments.xml']!);
    const document = strFromU8(zip['word/document.xml']!);
    // Four comments (one a reply), each by its author, each its own id.
    const attr = (attrs: string, name: string) => new RegExp(`w:${name}="([^"]*)"`).exec(attrs)?.[1];
    const said = [...comments.matchAll(/<w:comment ([^>]*)>([\s\S]*?)<\/w:comment>/g)]
      .map((m) => ({ id: attr(m[1]!, 'id'), author: attr(m[1]!, 'author'), text: [...m[2]!.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>/g)].map((t) => t[1]).join('') }));
    expect(said.map((c) => [c.author, c.text])).toEqual([['Ada', 'Which dawn?'], ['Ben', 'On the document: Too short.'], ['Ben', 'Again?'], ['Ada', 'Yes.']]);
    expect(new Set(said.map((c) => c.id)).size).toBe(4);
    // Each on its words: Ada's on the first document's "at dawn", Ben's on the second's.
    const text = (xml: string) => [...xml.matchAll(/<w:t[^>]*>([^<]*)<\/w:t>|<w:comment(Range(?:Start|End)) w:id="(\d+)"/g)]
      .map((m) => (m[1] !== undefined ? m[1] : `[${m[2] === 'RangeStart' ? '' : '/'}${said.findIndex((c) => c.id === m[3])}]`)).join('');
    expect(text(document)).toContain('Arrival');
    expect(text(document)).toContain('The sea came in [0]at dawn[/0].');
    expect(text(document)).toMatch(/\[1\]\[\/1\]The sea went out \[2\]\[3\]at dawn(\[\/3\]\[\/2\]|\[\/2\]\[\/3\])\./);
  });
});

describe.skipIf(!pandocWasm())('a document’s comments’ threads in the Word file, read back as it is imported', () => {
  const ctx = (scratch: string) => ({ scratch, workspace: scratch, read: async () => null, timeLimitMs: 60_000, signal: new AbortController().signal, log: () => {}, status: () => {} });
  const wordOf = async (comments: SentComment[]) => {
    const s = mkdtempSync(join(tmpdir(), 'kuraa-threads-'));
    writeFileSync(join(s, 'in.md'), 'The sea came in at dawn.\n\nNobody watched.\n');
    const made = await pandocRenderer.render({ ...ctx(join(s, 'r')), workspace: s } as never, { input: join(s, 'in.md'), format: 'docx', comments });
    expect(made.ok).toBe(true);
    return new Uint8Array(readFileSync(join(s, 'r', made.output!)));
  };
  const readBack = async (docx: Uint8Array) => {
    const s = mkdtempSync(join(tmpdir(), 'kuraa-threads-'));
    writeFileSync(join(s, 'in.docx'), docx);
    return pandocRenderer.convert!(ctx(s) as never, { input: join(s, 'in.docx'), comments: true });
  };

  it('replies under what they answer, by whom and when, and those resolved marked so', async () => {
    const back = await readBack(await wordOf([
      { quote: { exact: 'at dawn' }, by: 'Ada', text: 'Which dawn?', date: '2026-01-02T03:04:05.678Z', resolved: true, replies: [{ by: 'Ben', text: 'The first.', date: '2026-01-03T00:00:00.000Z' }, { by: 'Ada', text: 'Thanks.' }] },
      { quote: { exact: 'at dawn' }, by: 'Ben', text: 'Too early?', replies: [] },
      { quote: { exact: 'Nobody' }, by: 'Ben', text: 'Nobody?', replies: [{ by: 'Ada', text: 'No one.' }] },
    ]));
    expect(back.markdown).toMatch(/The sea came in (⟦c:\d⟧){4}at dawn(⟦\/c:\d⟧){4}\./);
    expect(back.comments).toEqual([
      { id: '0', author: 'Ada', date: '2026-01-02T03:04:05Z', body: 'Which dawn?', resolved: true },
      { id: '1', author: 'Ben', date: '2026-01-03T00:00:00Z', body: 'The first.', replyTo: '0' },
      { id: '2', author: 'Ada', date: null, body: 'Thanks.', replyTo: '0' },
      { id: '3', author: 'Ben', date: null, body: 'Too early?' },
      { id: '4', author: 'Ben', date: null, body: 'Nobody?' },
      { id: '5', author: 'Ada', date: null, body: 'No one.', replyTo: '4' },
    ]);
  });

  it('a file without them, or that says them oddly, gives each comment on its own', async () => {
    const docx = await wordOf([{ quote: { exact: 'at dawn' }, by: 'Ada', text: 'Which dawn?', resolved: true, replies: [{ by: 'Ben', text: 'The first.' }] }]);
    const own = [{ id: '0', author: 'Ada', date: null, body: 'Which dawn?' }, { id: '1', author: 'Ben', date: null, body: 'The first.' }];
    const { 'word/commentsExtended.xml': _, ...without } = unzipSync(docx);
    expect((await readBack(zipSync(without))).comments).toEqual(own);
    expect((await readBack(zipSync({ ...without, 'word/commentsExtended.xml': strToU8('<w15:commentsEx><w15:commentEx w15:paraId="4B550001" w15:paraIdParent=') }))).comments).toEqual(own);
  });
});
