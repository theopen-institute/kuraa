// Which document carries which id (0182): kept as documents are written, moved and deleted, and the same
// answer on every device that holds the same files, even where a copy carries its original's id.
import { describe, expect, it } from 'vitest';
import { DOCUMENT_ID, documentIdFields, documentIdIn, newDocumentId } from '@kuraa-writer/feature-kit/workspace';
import { DocumentIds } from '../src/index.js';
import { documentIdOf } from '@kuraa-writer/format-pandoc';

describe('ids', () => {
  it('are new each time, and ones a link can name', () => {
    const made = new Set(Array.from({ length: 2000 }, () => newDocumentId()));
    expect(made.size).toBe(2000);
    for (const id of made) {
      expect(id).toMatch(/^[a-z0-9]{8}$/);
      expect(DOCUMENT_ID.test(id)).toBe(true);
      expect(documentIdOf(`doc:${id}`)).toBe(id);
    }
  });

  it('are read from a header, as a link could name them', () => {
    expect(documentIdIn({ 'kuraa-document-id': 'k7f3q2' })).toBe('k7f3q2');
    expect(documentIdIn({ 'kuraa-document-id': ' k7f3q2 ' })).toBe('k7f3q2');
    // YAML reads an id of digits as a number.
    expect(documentIdIn({ 'kuraa-document-id': 20231130 })).toBe('20231130');
    for (const fields of [null, {}, { id: 'k7f3q2' }, { 'kuraa-document-id': '' }, { 'kuraa-document-id': 'a b' }, { 'kuraa-document-id': ['k7f3q2'] }, { 'kuraa-document-id': 1.5 }]) {
      expect(documentIdIn(fields)).toBeNull();
    }
  });

  it('are read by the name before 0207 where a header has none by the name now, and written by the name now', () => {
    expect(documentIdIn({ 'document-id': 'k7f3q2' })).toBe('k7f3q2');
    expect(documentIdIn({ 'document-id': 'old1', 'kuraa-document-id': 'new1' })).toBe('new1');
    expect(documentIdIn({ 'document-id': 'old1', 'kuraa-document-id': '' })).toBeNull();
    expect(documentIdFields('k7f3q2')).toEqual({ 'document-id': null, 'kuraa-document-id': 'k7f3q2' });
  });

  it('the agreement the Pandoc format and the contract have on what an id is', () => {
    for (const id of ['a', 'k7f3q2', 'A_b-9', 'x'.repeat(64)]) expect([DOCUMENT_ID.test(id), documentIdOf(`doc:${id}`)]).toEqual([true, id]);
    for (const id of ['', '-a', '_a', 'a b', 'a/b', 'x'.repeat(65)]) expect([DOCUMENT_ID.test(id), documentIdOf(`doc:${id}`)]).toEqual([false, null]);
  });
});

describe('the lookup', () => {
  it('follows documents as they are written, moved and deleted', () => {
    const ids = new DocumentIds();
    expect(ids.set('storm.md', { id: 'k7f3q2', title: null })).toBe(true);
    expect(ids.set('storm.md', { id: 'k7f3q2', title: null })).toBe(false);
    ids.set('part/calm.md', { id: 'aa11', title: null });
    ids.set('part/deep/still.md', { id: 'bb22', title: null });
    expect(ids.lookup()).toEqual({
      ids: { aa11: 'part/calm.md', bb22: 'part/deep/still.md', k7f3q2: 'storm.md' },
      titles: { 'part/calm.md': null, 'part/deep/still.md': null, 'storm.md': null },
      twice: {},
    });
    // Retitled: the lookup says so (what a link to it shows), the id the same.
    expect(ids.set('storm.md', { id: 'k7f3q2', title: 'The Great Storm' })).toBe(true);
    expect(ids.lookup().titles['storm.md']).toBe('The Great Storm');

    expect(ids.move('storm.md', 'drafts/the-storm.md', false)).toBe(true);
    expect(ids.move('part', 'book/part-one', true)).toBe(true);
    expect(ids.move('nothing.md', 'else.md', false)).toBe(false);
    expect(ids.lookup().ids).toEqual({ aa11: 'book/part-one/calm.md', bb22: 'book/part-one/deep/still.md', k7f3q2: 'drafts/the-storm.md' });

    // A folder's name that only begins the same is another folder.
    ids.set('book/part-one-notes.md', { id: 'cc33', title: null });
    expect(ids.remove('book/part-one', true)).toBe(true);
    expect(ids.lookup().ids).toEqual({ cc33: 'book/part-one-notes.md', k7f3q2: 'drafts/the-storm.md' });

    // An id taken out of its header.
    expect(ids.set('drafts/the-storm.md', null)).toBe(true);
    expect(ids.lookup().ids).toEqual({ cc33: 'book/part-one-notes.md' });
  });

  it('says where a copy carries its original’s id, every device choosing the same one', () => {
    const one = new DocumentIds();
    const other = new DocumentIds();
    for (const [ids, order] of [[one, ['b/copy.md', 'a/storm.md']], [other, ['a/storm.md', 'b/copy.md']]] as const) {
      for (const p of order) ids.set(p, { id: 'k7f3q2', title: null });
    }
    expect(one.lookup()).toEqual({ ids: { k7f3q2: 'a/storm.md' }, titles: { 'a/storm.md': null, 'b/copy.md': null }, twice: { k7f3q2: ['a/storm.md', 'b/copy.md'] } });
    expect(other.lookup()).toEqual(one.lookup());
    // Who chooses may choose otherwise (the one longest at its path, say).
    expect(one.lookup((paths) => paths[1]!)).toMatchObject({ ids: { k7f3q2: 'b/copy.md' }, twice: { k7f3q2: ['b/copy.md', 'a/storm.md'] } });
  });
});
