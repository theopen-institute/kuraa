// Comments for you, as notifications (1113 §2, step 5): what is new in what comes in, each raised by its own id and
// time; one taken back, withdrawn.
import { describe, expect, it } from 'vitest';
import { EXTENSION, SUFFIX, writePage, type Item } from '@kuraa-writer/annotations/contract';
import { FAKE_ME, fakeHostContext } from '@kuraa-writer/component-fakes';
import { commentsFeature } from '../src/index.js';
import { added, keyOf, notificationFor, watchComments } from '../src/notices.js';

const ANA = '0'.repeat(63) + '2';
const comment = (id: string, created: string, by: string, value: string): Item => ({ id, type: 'Annotation', motivation: 'commenting', created, creator: { name: by }, body: { type: 'TextualBody', value }, target: '../a.md' });
/** A comment on a passage of the document: its words quoted. */
const on = (item: Item, exact: string): Item => ({ ...item, target: { source: '../a.md', selector: { type: 'TextQuoteSelector', exact } } });
const reply = (id: string, created: string, by: string, value: string, to: string): Item => ({ id, type: 'Annotation', motivation: 'replying', created, creator: { name: by }, body: { type: 'TextualBody', value }, target: to });

describe('comments’ notifications (1113)', () => {
  it('finds what is new by id', () => {
    expect(added([{ id: 'a' }], [{ id: 'a' }, { id: 'b' }])).toEqual([{ id: 'b' }]);
    expect(added([], [])).toEqual([]);
  });

  it('gives each its comment’s id as its key and its time as its own, with who, on what, and its words', () => {
    expect(keyOf('urn:uuid:81f2-ab')).toBe('c/81f2-ab');
    expect(keyOf('a b#c')).toBe('c/a-b-c');
    expect(notificationFor('Book/Chapter 1.md', reply('urn:uuid:r1', '2026-12-30T10:00:00Z', 'Ana', ' Agreed. ', 'urn:uuid:c1'), 'reply', ANA, 5)).toEqual({
      key: 'c/r1',
      kind: 'comments',
      at: Date.parse('2026-12-30T10:00:00Z'),
      title: 'Ana replied to your comment on Chapter 1',
      together: { who: 'Ana', said: '{who} replied to you' },
      body: 'Agreed.',
      about: { path: 'Book/Chapter 1.md' },
      by: ANA,
    });
    // No name written in it, no words, no time of its own: someone, and now.
    expect(notificationFor('a.md', { id: 'x', motivation: 'commenting' }, 'comment', null, 5)).toEqual({ key: 'c/x', kind: 'comments', at: 5, title: 'Someone commented on a', together: { who: 'Someone', said: '{who} commented' }, about: { path: 'a.md' } });
  });

  it('raises others’ comments on a document of yours and replies to yours as a merge brings them, the oldest first; one taken back is withdrawn', async () => {
    // The files as they were before each merge, by path: what the history gives.
    const pages: { [path: string]: string | null } = {};
    const host = fakeHostContext({
      feature: { ...commentsFeature, companions: [SUFFIX] },
      noticeKinds: ['comments'],
      files: { 'a.md': 'The tide.', 'b.md': 'Other.' },
      history: { log: async () => [], changes: async () => ({}), read: async (at) => at.map((a) => pages[a.path] ?? null) },
    });
    const file = (doc: string, person: string) => host.companionOf(doc, { person, suffix: SUFFIX, extension: EXTENSION });
    // A comment of yours on a.md: a document of yours. Ana had one there before; nothing on b.md.
    host.files.set(file('a.md', FAKE_ME), writePage([on(comment('urn:uuid:m1', '2026-12-29T09:00:00Z', 'Ada', 'Why?'), 'The')], FAKE_ME)!);
    pages[file('a.md', ANA)] = writePage([comment('urn:uuid:old', '2026-12-28T09:00:00Z', 'Ana', 'Earlier.')], ANA)!;
    const stop = watchComments(host);
    // The merge: a later comment and a reply to yours on a.md; a comment on b.md, never worked on here, so not yours.
    host.files.set(file('a.md', ANA), writePage([
      comment('urn:uuid:old', '2026-12-28T09:00:00Z', 'Ana', 'Earlier.'),
      on(comment('urn:uuid:c2', '2026-12-30T11:00:00Z', 'Ana', 'And here?'), 'tide'),
      reply('urn:uuid:r1', '2026-12-30T10:00:00Z', 'Ana', 'Because.', 'urn:uuid:m1'),
    ], ANA)!);
    host.files.set(file('b.md', ANA), writePage([comment('urn:uuid:c3', '2026-12-30T12:00:00Z', 'Ana', 'Not for you.')], ANA)!);
    await host.emit('merge', { from: 'x', to: 'y', paths: [file('a.md', ANA), file('b.md', ANA), 'a.md'] });
    expect(host.raised.map((n) => [n.key, n.title, n.at])).toEqual([
      ['c/r1', 'Ana replied to your comment on a', Date.parse('2026-12-30T10:00:00Z')],
      ['c/c2', 'Ana commented on a', Date.parse('2026-12-30T11:00:00Z')],
    ]);
    // Each with its place in the document, for the row to open it at: a comment's passage, a reply's the comment's.
    expect(host.raised.map((n) => n.about)).toEqual([{ path: 'a.md', anchor: { line: 1, at: 0, query: 'The', caseSensitive: true } }, { path: 'a.md', anchor: { line: 1, at: 4, query: 'tide', caseSensitive: true } }]);
    // The first sync of a workspace brings everything: none of it is news.
    await host.emit('merge', { from: null, to: 'y', paths: [file('b.md', ANA)] });
    expect(host.raised).toHaveLength(2);
    // A comment taken back there: withdrawn here.
    pages[file('a.md', ANA)] = host.files.get(file('a.md', ANA))!;
    host.files.set(file('a.md', ANA), writePage([reply('urn:uuid:r1', '2026-12-30T10:00:00Z', 'Ana', 'Because.', 'urn:uuid:m1')], ANA)!);
    await host.emit('merge', { from: 'y', to: 'z', paths: [file('a.md', ANA)] });
    expect(host.raised.map((n) => n.key)).toEqual(['c/r1']);
    stop();
  });
});
