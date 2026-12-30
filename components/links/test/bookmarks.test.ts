// Bookmarks (0210): what may be one, read from a header or the workspace's file, and written back.
import { describe, expect, it } from 'vitest';
import { bookmarkKind, readBookmarks, readBookmarksFile, typedBookmark, webText, writeBookmarksFile } from '../src/bookmarks.js';

describe('bookmarks', () => {
  it('are documents by id, web addresses, or documents by path in the workspace', () => {
    expect(bookmarkKind('doc:k7f3q2')).toBe('doc');
    // A heading in one (1118), as a link to it is written.
    expect(bookmarkKind('doc:k7f3q2#the-harbour')).toBe('doc');
    expect(bookmarkKind('doc:k7f3q2#a#b')).toBeNull();
    expect(bookmarkKind('https://example.org/a')).toBe('web');
    expect(bookmarkKind('mailto:ana@example.org')).toBe('web');
    expect(bookmarkKind('book/one.md')).toBe('path');
    expect(bookmarkKind('doc:not an id')).toBeNull();
    expect(bookmarkKind('../out.md')).toBeNull();
    expect(bookmarkKind('/etc/passwd')).toBeNull();
    expect(bookmarkKind('javascript:alert(1)')).toBeNull();
  });

  it('are read as a list, each once, what cannot be one left out', () => {
    expect(readBookmarks(['doc:a1', ' doc:a1 ', 'https://x.org', 3, 'ftp://x', ''])).toEqual(['doc:a1', 'https://x.org']);
    expect(readBookmarks('doc:a1')).toEqual(['doc:a1']);
    expect(readBookmarks(null)).toEqual([]);
  });

  it('are kept for the workspace as a YAML list, read back as written', () => {
    const text = writeBookmarksFile(['doc:a1', 'https://x.org/a']);
    expect(text.startsWith('#')).toBe(true);
    expect(readBookmarksFile(text)).toEqual(['doc:a1', 'https://x.org/a']);
    expect(readBookmarksFile('bookmarks:\n  - doc:b2\n')).toEqual(['doc:b2']);
    expect(readBookmarksFile(': not yaml : [')).toEqual([]);
    expect(readBookmarksFile(null)).toEqual([]);
  });

  it('take a typed web address (www. made https) or doc: link; a title is looked up instead', () => {
    expect(typedBookmark('www.example.org')).toBe('https://www.example.org');
    expect(typedBookmark(' https://x.org ')).toBe('https://x.org');
    expect(typedBookmark('doc:a1')).toBe('doc:a1');
    expect(typedBookmark('The harbour')).toBeNull();
    expect(webText('https://www.example.org/a/')).toBe('example.org/a');
  });
});
