// The threads of a Word document's comments read as Word keeps them, and put into the parts pandoc writes.
import { describe, expect, it } from 'vitest';
import { readWordThreads, wordDate, writeWordThreads } from '../src/word-threads.js';

const bytes = (s: string) => new TextEncoder().encode(s);
const text = (b: Uint8Array | undefined) => new TextDecoder().decode(b);
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';

describe('the threads read', () => {
  /** A comment as Word writes one, of these paragraphs. */
  const comment = (id: number, ...paragraphs: string[]) => `<w:comment w:id="${id}" w:author="A &lt;w:p&gt; > B" w:date="2024-01-05T10:00:00Z" w:initials="A">${paragraphs.map((p) => `<w:p w14:paraId="${p}" w14:textId="77777777" w:rsidR="00A1"><w:pPr><w:pStyle w:val="CommentText"/></w:pPr><w:r><w:t>w14:paraId="0000000A"</w:t></w:r></w:p>`).join('')}</w:comment>`;
  const read = (comments: string, entries: string) => readWordThreads({
    'word/comments.xml': bytes(`<w:comments ${W}>${comments}</w:comments>`),
    'word/commentsExtended.xml': bytes(`<w15:commentsEx>${entries}</w15:commentsEx>`),
  });
  const entry = (id: string, parent: string | null, done = '0') => `<w15:commentEx w15:paraId="${id}"${parent ? ` w15:paraIdParent="${parent}"` : ''} w15:done="${done}"/>`;

  it('by each comment’s last paragraph; a reply to a reply the thread’s', () => {
    expect(read(
      comment(4, '0A', '0B') + comment(5, '0C') + comment(6, '0D') + comment(7, '0E'),
      entry('0B', null, '1') + entry('0c', '0b', '1') + entry('0D', '0C') + entry('0E', null),
    )).toEqual([{ ids: ['4', '5', '6'], resolved: true }, { ids: ['7'], resolved: false }]);
  });

  it('none where the file says none; what answers a comment that is not there, on its own; a ring of answers read once', () => {
    expect(readWordThreads({ 'word/comments.xml': bytes(comment(1, '0A')) })).toEqual([]);
    expect(read(comment(1, '0A') + comment(2, '0B'), entry('0A', '0F') + entry('0F', '0A') + '<w15:commentEx w15:done="1"/>'))
      .toEqual([{ ids: ['1'], resolved: false }, { ids: ['2'], resolved: false }]);
    expect(read(comment(1, '0A') + comment(2, '0B'), entry('0A', '0B') + entry('0B', '0A'))).toEqual([{ ids: ['1', '2'], resolved: false }]);
  });
});

describe('the threads written', () => {
  const comment = (id: string) => `<w:comment w:id="${id}" w:author="Ed"><w:p><w:pPr><w:pStyle w:val="CommentText" /></w:pPr></w:p></w:comment>`;
  /** The parts as pandoc writes them. */
  const parts = (comments = comment('0') + comment('1') + comment('2'), root = '') => ({
    'word/comments.xml': bytes(`<?xml version="1.0" encoding="UTF-8"?><w:comments ${W}${root}>${comments}</w:comments>`),
    '[Content_Types].xml': bytes('<Types><Override PartName="/word/comments.xml" ContentType="c" /></Types>'),
    'word/_rels/document.xml.rels': bytes('<Relationships><Relationship Type="t" Id="rId1" Target="comments.xml" /></Relationships>'),
  }) as Record<string, Uint8Array>;
  const THREADS = [{ ids: ['0', '1'], resolved: true }];

  it('as Word keeps them, every comment named, and read back', () => {
    const p = parts();
    expect(writeWordThreads(p, THREADS)).toBe(true);
    expect(text(p['word/comments.xml'])).toBe(`<?xml version="1.0" encoding="UTF-8"?><w:comments xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" mc:Ignorable="w14" ${W}>`
      + ['0', '1', '2'].map((n) => comment(n).replace('<w:p>', `<w:p w14:paraId="4B55000${n}">`)).join('') + '</w:comments>');
    expect(text(p['word/commentsExtended.xml'])).toBe('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w15:commentsEx xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml" mc:Ignorable="w15">'
      + '<w15:commentEx w15:paraId="4B550000" w15:done="1"/><w15:commentEx w15:paraId="4B550001" w15:paraIdParent="4B550000" w15:done="1"/><w15:commentEx w15:paraId="4B550002" w15:done="0"/></w15:commentsEx>');
    expect(text(p['[Content_Types].xml'])).toContain('<Override PartName="/word/commentsExtended.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.commentsExtended+xml" /></Types>');
    expect(text(p['word/_rels/document.xml.rels'])).toContain('<Relationship Type="http://schemas.microsoft.com/office/2011/relationships/commentsExtended" Id="rIdKuraaCommentThreads" Target="commentsExtended.xml" /></Relationships>');
    expect(readWordThreads(p)).toEqual([...THREADS, { ids: ['2'], resolved: false }]);
  });

  it('not where there is nothing to say, nor where the parts are not as pandoc writes them: left as they were', () => {
    const left = (p: Record<string, Uint8Array>, threads = THREADS) => {
      const was = { ...p };
      expect(writeWordThreads(p, threads)).toBe(false);
      expect(p).toEqual(was);
    };
    left(parts(), [{ ids: ['0'], resolved: false }]);
    left(parts(comment('0')));
    left(parts(comment('0') + comment('1') + comment('0')));
    left(parts(`${comment('0')}<w:comment w:id="1"></w:comment>`));
    left(parts(undefined, ' xmlns:w14="x"'));
    left({ ...parts(), 'word/commentsExtended.xml': bytes('<w15:commentsEx/>') });
    left({ ...parts(), '[Content_Types].xml': bytes('') });
    left({});
  });

  it('a date to the second, or none', () => {
    expect(wordDate('2026-01-02T03:04:05.678+01:00')).toBe('2026-01-02T02:04:05Z');
    expect([wordDate(undefined), wordDate(''), wordDate('soon'), wordDate('+020000-01-01T00:00:00Z')]).toEqual([null, null, null, null]);
  });
});
