// What links to a document (0182): its doc: links by its id, and relative links to its path, as the text parses;
// not what only looks like one.
import { describe, expect, it } from 'vitest';
import { pandocMarkdown as md } from '@kuraa-writer/format-pandoc';
import { LinksCache, linksOut, linksTo } from '../src/linked.js';

const to = (text: string, from = 'notes/day.md', target = 'novel/storm.md', id: string | null = 'a1') => linksTo(linksOut(md.parse(text).doc, from, md), target, id);

describe('what links to a document', () => {
  it('counts its doc: links, of either kind, by the id it carries', () => {
    expect(to('See <doc:a1>.\n')).toBe(true);
    expect(to('See [doc:a1](doc:a1).\n')).toBe(true);
    expect(to('See [the storm](doc:a1).\n')).toBe(true);
    expect(to('- In a list, *see <doc:a1>*.\n')).toBe(true);
    expect(to('See <doc:b2>.\n')).toBe(false);
    expect(to('See <doc:a1>.\n', 'notes/day.md', 'novel/storm.md', null)).toBe(false);
  });

  it('counts relative links to its path, from where the linking document is', () => {
    expect(to('See [it](../novel/storm.md#arrival).\n')).toBe(true);
    expect(to('See [it](novel/storm.md).\n', 'index.md')).toBe(true);
    expect(to('See [it](storm.md).\n')).toBe(false);
  });

  it('does not count what only looks like a link', () => {
    expect(to('In code: `<doc:a1>` and `[x](../novel/storm.md)`.\n')).toBe(false);
    expect(to('```\n<doc:a1>\n```\n')).toBe(false);
    expect(to('doc:a1 as plain words.\n')).toBe(false);
  });

  it('are kept for each document while its text is the same, parsed again only once it changes', () => {
    let parsed = 0;
    const cache = new LinksCache((text) => text);
    const of = (text: string) => cache.of('notes/day.md', text, () => (parsed++, md.parse(text).doc), md);
    expect(of('See [doc:a1](doc:a1).\n')).toEqual({ ids: ['a1'], paths: [] });
    expect(of('See [doc:a1](doc:a1).\n')).toEqual({ ids: ['a1'], paths: [] });
    expect(parsed).toBe(1);
    expect(of('See [it](../novel/storm.md).\n')).toEqual({ ids: [], paths: ['novel/storm.md'] });
    expect(parsed).toBe(2);
    cache.keepOnly([]);
    of('See [it](../novel/storm.md).\n');
    expect(parsed).toBe(3);
  });
});
