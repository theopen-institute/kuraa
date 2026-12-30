// A document's comments put into its Word render as Word's own (0216; engine-r's since 0311): each on
// the words it quotes, in the Markdown pandoc reads; and, with the built-in
// pandoc where it has been fetched, a Word file made so read back with its
// comments (0199) on those words.
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pandocRenderer } from '@kuraa-writer/render-pandoc';
import { pandocWasm } from '../../render-pandoc/src/where.js';
import { finishedOutput } from '../src/author.js';
import { withWordComments } from '../src/word-comments.js';

const c = (exact: string | null, text: string, by = 'Ed', more: { prefix?: string; suffix?: string } = {}, replies: { by: string; text: string }[] = []) =>
  ({ quote: exact === null ? null : { exact, ...more }, by, text, replies });

describe('comments put into the Markdown, as Word’s', () => {
  it('on the words they quote, within their formatting', () => {
    const r = withWordComments('We came to the **old harbour** at dawn.\n', [c('old harbour', 'Which one?')]);
    expect(r.text).toBe('We came to the **[Which one\\?]{.comment-start id="0" author="Ed"}old harbour[]{.comment-end id="0"}** at dawn.\n');
    expect(r).toMatchObject({ placed: 1, atStart: 0 });
  });

  it('dated as it was made, its thread said with the ids its comments were given', () => {
    const r = withWordComments('The quay.\n', [
      { ...c('quay', 'Which?', 'Ed', {}, [{ by: 'Ana', text: 'This.' }]), date: '2026-01-02T03:04:05.678Z', resolved: true },
      { ...c('The', 'Hm.'), date: 'no date' },
    ]);
    expect(r.text).toContain('[Which\\?]{.comment-start id="0" author="Ed" date="2026-01-02T03:04:05Z"}[This.]{.comment-start id="1" author="Ana"}quay');
    expect(r.text).toContain('[Hm.]{.comment-start id="2" author="Ed"}The');
    expect(r.threads).toEqual([{ ids: ['0', '1'], resolved: true }, { ids: ['2'], resolved: false }]);
  });

  it('where the words are twice, at the one its prefix and suffix say', () => {
    const r = withWordComments('The sea. Then the sea again.\n', [c('the sea', 'This one.', 'Ed', { prefix: 'Then ', suffix: ' again' })]);
    expect(r.text).toBe('The sea. Then [This one.]{.comment-start id="0" author="Ed"}the sea[]{.comment-end id="0"} again.\n');
  });

  it('its replies comments of their own on the same words; its words escaped for a span and a table', () => {
    const r = withWordComments('| a | the quay |\n|---|---|\n', [c('the quay', 'See [this] | that', 'Ed', {}, [{ by: 'Ana "A"', text: 'Agreed.\n\nYes.' }])]);
    expect(r.text).toBe('| a | [See \\[this\\] \\| that]{.comment-start id="0" author="Ed"}[Agreed. Yes.]{.comment-start id="1" author="Ana \\"A\\""}the quay[]{.comment-end id="1"}[]{.comment-end id="0"} |\n|---|---|\n');
  });

  it('outside code it is on; at the start where its words are not found, or it is on the whole document; a highlight alone left out', () => {
    const text = '---\ntitle: T\n---\n\nRun `make all` now.\n\n```\nin code\n```\n';
    const r = withWordComments(text, [
      c('make', 'Which target?'),
      c('in code', 'In a block.'),
      c('nowhere here at all', 'Gone.'),
      c(null, 'Overall, good.'),
      { quote: { exact: 'now' }, by: 'Ed', text: '', highlightOnly: true, replies: [] },
    ]);
    expect(r.text).toBe([
      '---', 'title: T', '---', '',
      '[On “in code” \\(not found in this version\\)\\: In a block.]{.comment-start id="1" author="Ed"}[]{.comment-end id="1"}'
        + '[On “nowhere here at all” \\(not found in this version\\)\\: Gone.]{.comment-start id="2" author="Ed"}[]{.comment-end id="2"}'
        + '[On the document\\: Overall\\, good.]{.comment-start id="3" author="Ed"}[]{.comment-end id="3"}'
        + 'Run [Which target\\?]{.comment-start id="0" author="Ed"}`make all`[]{.comment-end id="0"} now.',
      '', '```', 'in code', '```', '',
    ].join('\n'));
    expect(r).toMatchObject({ placed: 1, atStart: 3 });
  });

  it('in a heading, writes out the identifier its words gave it; at the start, not in a heading', () => {
    const r = withWordComments('# The *Old* Harbour\n\nText.\n', [c('Old Harbour', 'Rename?'), c(null, 'Overall.')]);
    expect(r.text).toBe('# The *[Rename\\?]{.comment-start id="0" author="Ed"}Old* Harbour[]{.comment-end id="0"} {#the-old-harbour}\n\n[On the document\\: Overall.]{.comment-start id="1" author="Ed"}[]{.comment-end id="1"}Text.\n');
    // One with its own is left alone.
    expect(withWordComments('# Harbour {#h}\n', [c('Harbour', 'Hm.')]).text).toBe('# [Hm.]{.comment-start id="0" author="Ed"}Harbour[]{.comment-end id="0"} {#h}\n');
  });

  it('its words, and its author’s name, as text: no Markdown of theirs, raw Word XML least of all', () => {
    const r = withWordComments('The quay.\n', [c('quay', 'See `<w:r><w:t>X</w:t></w:r>`{=openxml} ![i](http://e.x/i.png) *now*', 'Ed"} x')]);
    expect(r.text).toBe('The [See \\`\\<w\\:r\\>\\<w\\:t\\>X\\<\\/w\\:t\\>\\<\\/w\\:r\\>\\`\\{\\=openxml\\} \\!\\[i\\]\\(http\\:\\/\\/e.x\\/i.png\\) \\*now\\*]{.comment-start id="0" author="Ed\\"} x"}quay[]{.comment-end id="0"}.\n');
  });

  it('in a book, each in its own document’s part; on a whole document at its part’s start; the rest left out (0999)', () => {
    const book = '# Arrival {#kuraa-document-1}\n\nThe sea came in at dawn.\n\n# Departure {#kuraa-document-2}\n\nThe sea went out at dawn.\n';
    const within = (w: string, x: ReturnType<typeof c>) => ({ ...x, within: w });
    const r = withWordComments(book, [
      within('kuraa-document-2', c('at dawn', 'Again?')),
      within('kuraa-document-2', c(null, 'Too short.', 'Ana')),
      within('kuraa-document-1', c('went out', 'Not here.')),
      within('kuraa-document-3', c('The sea', 'Left out.')),
    ], ['kuraa-document-1', 'kuraa-document-2']);
    expect(r.text).toBe('# Arrival {#kuraa-document-1}\n\nThe sea came in at dawn.\n\n# Departure {#kuraa-document-2}\n\n'
      + '[On the document\\: Too short.]{.comment-start id="1" author="Ana"}[]{.comment-end id="1"}The sea went out [Again\\?]{.comment-start id="0" author="Ed"}at dawn[]{.comment-end id="0"}.\n');
    expect(r).toEqual(expect.objectContaining({ placed: 1, atStart: 1, leftOut: 2 }));
  });

  it('keeps an escape with what it escapes', () => {
    expect(withWordComments('A \\*starred\\* word.\n', [c('*starred*', 'Odd.')]).text).toBe('A [Odd.]{.comment-start id="0" author="Ed"}\\*starred\\*[]{.comment-end id="0"} word.\n');
  });
});

describe.skipIf(!pandocWasm())('a Word file made with them', () => {
  it('is read back with each comment on its words', async () => {
    const md = '# Arrival\n\nWe came to the **old harbour** at dawn, and waited.\n';
    const { text } = withWordComments(md, [c('old harbour', 'Which one?', 'Ed', {}, [{ by: 'Ana', text: 'The north one.' }]), c(null, 'Overall, good.', 'Ana')]);
    const s = mkdtempSync(join(tmpdir(), 'kuraa-wc-'));
    writeFileSync(join(s, 'in.md'), text);
    const ctx = (dir: string) => ({ scratch: dir, workspace: s, read: async () => null, timeLimitMs: 60_000, signal: new AbortController().signal, log: () => {}, status: () => {} });
    const made = await pandocRenderer.render(ctx(join(s, 'r')) as never, { input: join(s, 'in.md'), format: 'docx' });
    expect(made.ok).toBe(true);
    const c2 = mkdtempSync(join(tmpdir(), 'kuraa-wc-'));
    writeFileSync(join(c2, 'in.docx'), readFileSync(join(s, 'r', made.output!)));
    const back = await pandocRenderer.convert!(ctx(c2) as never, { input: join(c2, 'in.docx'), comments: true });
    // Word's range around the bold words, as Word gives it; the comment on the document at the text's start.
    expect(back.markdown).toContain('⟦c:0⟧⟦/c:0⟧We came to the ⟦c:1⟧⟦c:2⟧**old harbour**⟦/c:2⟧⟦/c:1⟧ at dawn, and waited.');
    expect(back.comments?.map((x) => [x.author, x.body])).toEqual([['Ana', 'On the document: Overall, good.'], ['Ed', 'Which one?'], ['Ana', 'The north one.']]);
  });

  // Since 0242 pandoc's renderer takes the comments itself (RenderRequest.comments), put into its tree; the host's
  // markup above is for a renderer that does not. Both make the same Word file, read back.
  it('the same when the renderer puts them in itself (0242) as when the host did', async () => {
    const ctx = (scratch: string, workspace: string) => ({ scratch, workspace, read: async () => null, timeLimitMs: 60_000, signal: new AbortController().signal, log: () => {}, status: () => {} });
    const wordOf = async (md: string, comments: Parameters<typeof withWordComments>[1], by: 'host' | 'renderer') => {
      const s = mkdtempSync(join(tmpdir(), 'kuraa-wc-'));
      const put = withWordComments(md, comments);
      writeFileSync(join(s, 'in.md'), by === 'host' ? put.text : md);
      const made = await pandocRenderer.render(ctx(join(s, 'r'), s) as never, { input: join(s, 'in.md'), format: 'docx', ...(by === 'renderer' ? { comments: [...comments] } : {}) });
      expect(made.ok).toBe(true);
      const file = join(s, 'r', by === 'host' ? await finishedOutput(join(s, 'r'), made.output!, 'docx', { threads: put.threads }) : made.output!);
      const c2 = mkdtempSync(join(tmpdir(), 'kuraa-wc-'));
      writeFileSync(join(c2, 'in.docx'), readFileSync(file));
      const back = await pandocRenderer.convert!(ctx(c2, c2) as never, { input: join(c2, 'in.docx'), comments: true });
      const xml = execFileSync('unzip', ['-p', file, 'word/comments.xml'], { encoding: 'utf8' });
      return { markdown: back.markdown, comments: back.comments, xml, put: made.comments };
    };
    const cases: [string, Parameters<typeof withWordComments>[1]][] = [
      ['# Arrival\n\nWe came to the **old harbour** at dawn, and waited.\n', [{ ...c('old harbour', 'Which one?', 'Ed', {}, [{ by: 'Ana', text: 'The north one.' }]), date: '2026-01-02T03:04:05.678Z', resolved: true }, c(null, 'Overall, good.', 'Ana')]],
      ['The sea. Then the sea again.\n', [c('the sea', 'This one.', 'Ed', { prefix: 'Then ', suffix: ' again' })]],
      ['| a | the quay |\n|---|---|\n', [c('the quay', 'See [this] | that', 'Ed', {}, [{ by: 'Ana "A"', text: 'Agreed.\n\nYes.' }])]],
      ['---\ntitle: T\n---\n\nRun `make all` now.\n\n```\nin code\n```\n', [
        c('make', 'Which target?'), c('in code', 'In a block.'), c('nowhere here at all', 'Gone.'), c(null, 'Overall, good.'),
        { quote: { exact: 'now' }, by: 'Ed', text: '', highlightOnly: true, replies: [] },
      ]],
      ['# The *Old* Harbour\n\nText, with [a link](https://example.com/x) in it.\n', [c('Old Harbour', 'Rename?'), c('a link in', 'Where?'), c(null, 'Overall.')]],
      ['A \\*starred\\* word.\n', [c('*starred*', 'Odd.')]],
      ['He said "the tide -- it turns" and left. The tide turned at dusk, slowly.\n', [c('the tide - it turns', 'Quote?'), c('The tide turnd at dusk, slowly', 'Typo here.')]],
      ['The quay.\n', [c('quay', 'See `<w:r><w:t>X</w:t></w:r>`{=openxml} ![i](http://e.x/i.png) *now*', 'Ed"} x')]],
    ];
    for (const [md, comments] of cases) {
      const before = await wordOf(md, comments, 'host');
      const now = await wordOf(md, comments, 'renderer');
      expect({ md, ...now, put: undefined }).toEqual({ md, ...before, put: undefined });
      const counted = withWordComments(md, comments);
      expect(now.put).toEqual({ placed: counted.placed, atStart: counted.atStart });
    }
  });

  it('carries what a comment says as its text, raw Word XML and all', async () => {
    const raw = '`<w:r><w:t>INJECTED</w:t></w:r>`{=openxml}';
    const { text } = withWordComments('We came to the quay.\n', [c('quay', `See ${raw} and *this*`, 'Ed"} x')]);
    const s = mkdtempSync(join(tmpdir(), 'kuraa-wc-'));
    writeFileSync(join(s, 'in.md'), text);
    const ctx = (dir: string) => ({ scratch: dir, workspace: s, read: async () => null, timeLimitMs: 60_000, signal: new AbortController().signal, log: () => {}, status: () => {} });
    const made = await pandocRenderer.render(ctx(join(s, 'r')) as never, { input: join(s, 'in.md'), format: 'docx' });
    expect(made.ok).toBe(true);
    // Word's comments as Word keeps them: the XML in them as text.
    const xml = execFileSync('unzip', ['-p', join(s, 'r', made.output!), 'word/comments.xml'], { encoding: 'utf8' });
    expect(xml).toContain('&lt;w:t&gt;INJECTED&lt;/w:t&gt;');
    expect(xml).not.toContain('<w:t>INJECTED</w:t>');
    const c2 = mkdtempSync(join(tmpdir(), 'kuraa-wc-'));
    writeFileSync(join(c2, 'in.docx'), readFileSync(join(s, 'r', made.output!)));
    const back = await pandocRenderer.convert!(ctx(c2) as never, { input: join(c2, 'in.docx'), comments: true });
    // Read back as Markdown: what was written, as text.
    expect(back.comments?.map((x) => [x.author, x.body])).toEqual([['Ed"} x', 'See \\`\\<w:r\\>\\<w:t\\>INJECTED\\</w:t\\>\\</w:r\\>\\`{=openxml} and \\*this\\*']]);
  });
});
