// Links to documents in a render (0182): to a document's section of a book where it is in it, else its words alone,
// an autolink reading as the document's title as it is now; one no document here has the id of, as written.
import { describe, expect, it } from 'vitest';
import { resolvedLinks } from '../src/index.js';

const lookup = {
  ids: { a1: 'novel/storm.md', b2: 'notes/harbour.md', c3: 'untitled.md' },
  titles: { 'novel/storm.md': 'The Storm', 'notes/harbour.md': 'The Harbour', 'untitled.md': null },
};

describe('links to documents in a render', () => {
  it('in a document: each its words alone, an autolink its document’s title', () => {
    const text = 'See <doc:a1> and [the quay](doc:b2), <doc:c3>, <doc:zz9>; `doc:a1` in code.';
    expect(resolvedLinks({ text, path: 'notes/day.md', anchors: {} }, lookup)).toEqual({
      'doc:a1': { to: null, text: 'The Storm' },
      'doc:b2': { to: null, text: 'The Harbour' },
      'doc:c3': { to: null, text: 'untitled.md' },
      'doc:zz9': { to: null, text: null },
    });
  });

  it('in a book: to the section of each document in it, the rest their words alone', () => {
    const text = '# The Storm {#kuraa-document-1}\n\nSee <doc:a1> and <doc:b2>.\n';
    expect(resolvedLinks({ text, path: null, anchors: { 'novel/storm.md': 'kuraa-document-1' } }, lookup)).toEqual({
      'doc:a1': { to: '#kuraa-document-1', text: 'The Storm' },
      'doc:b2': { to: null, text: 'The Harbour' },
    });
  });
});

describe('links to a heading in a render', () => {
  const withHeadings = {
    ...lookup,
    headings: { 'novel/storm.md': [{ anchor: 'the-old-harbour', text: 'The Old Harbour', line: 5 }] },
    aliases: { 'novel/storm.md': { 'the-harbour': 'the-old-harbour' } },
  };

  it('in a book, to the heading, followed through what it was renamed from; otherwise its words with the document’s', () => {
    const text = 'See [doc:a1#the-harbour](doc:a1#the-harbour), [doc:a1#gone](doc:a1#gone), [doc:b2#x](doc:b2#x).\n';
    expect(resolvedLinks({ text, path: null, anchors: { 'novel/storm.md': 'kuraa-document-1' } }, withHeadings)).toEqual({
      'doc:a1#the-harbour': { to: '#the-old-harbour', text: 'The Storm › The Old Harbour' },
      'doc:a1#gone': { to: '#kuraa-document-1', text: 'The Storm' },
      'doc:b2#x': { to: null, text: 'The Harbour' },
    });
    expect(resolvedLinks({ text, path: 'notes/day.md', anchors: {} }, withHeadings)['doc:a1#the-harbour']).toEqual({ to: null, text: 'The Storm › The Old Harbour' });
  });
});
