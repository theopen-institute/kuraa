// What a search can be narrowed by of a document's links (0218, 0990): `links-to`, the files it links to, and
// `linked-from`, the documents that link to it, by their paths, from the workspace's index.
import { describe, expect, it } from 'vitest';
import type { IndexedDocument } from '@kuraa-writer/host-kit';
import { linkValues } from '../src/properties.js';

const doc = (path: string, id: string | null, links: IndexedDocument['links'] = []): IndexedDocument => ({ path, title: null, id, fields: {}, headings: [], links });
const byId = (id: string) => ({ href: `doc:${id}`, id, path: null });
const byPath = (path: string) => ({ href: path, id: null, path });
const KEYS = ['links-to', 'linked-from'];

describe('links as properties for a search', () => {
  const docs = [
    doc('notes/day.md', 'a1', [byId('b2'), byPath('figures/map.png'), { href: 'https://example.org', id: null, path: null }, byId('zz')]),
    doc('novel/storm.md', 'b2', [byPath('notes/day.md'), byId('b2')]),
    doc('index.md', null, [byId('b2'), byPath('novel/storm.md')]),
  ];

  it('gives each file what it links to and what links to it, by path, each once and sorted', () => {
    expect(linkValues(docs, ['notes/day.md', 'novel/storm.md', 'index.md', 'figures/map.png'], KEYS)).toEqual({
      'notes/day.md': { 'links-to': ['figures/map.png', 'novel/storm.md'], 'linked-from': ['novel/storm.md'] },
      'novel/storm.md': { 'links-to': ['notes/day.md'], 'linked-from': ['index.md', 'notes/day.md'] },
      'index.md': { 'links-to': ['novel/storm.md'] },
      // A file that is not a document is linked to all the same.
      'figures/map.png': { 'linked-from': ['notes/day.md'] },
    });
  });

  it('leaves out the web, an id no document carries, a link to itself, files with none and keys not asked', () => {
    expect(linkValues(docs, ['notes/day.md', 'elsewhere.md'], ['linked-from'])).toEqual({ 'notes/day.md': { 'linked-from': ['novel/storm.md'] } });
    expect(linkValues(docs, ['elsewhere.md'], KEYS)).toEqual({});
  });

  it('gives the pictures and files a document shows (1154)', () => {
    const shows = [{ ...doc('day.md', null, [byPath('plan.pdf')]), shows: ['figures/map.png', 'figures/boat.png'] }, doc('storm.md', null)];
    expect(linkValues(shows, ['day.md', 'storm.md'], ['shows'])).toEqual({ 'day.md': { shows: ['figures/boat.png', 'figures/map.png'] } });
  });

  it('takes a link by an id to the workspace’s own document before an import carrying it too (0415)', () => {
    const two = [doc('.kuraa/imports/other/storm.md', 'b2'), doc('storm.md', 'b2'), doc('day.md', null, [byId('b2')])];
    expect(linkValues(two, ['day.md'], KEYS)).toEqual({ 'day.md': { 'links-to': ['storm.md'] } });
  });
});
