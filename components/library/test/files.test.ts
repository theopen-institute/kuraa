// What an item's file is, for its page: a linked file's address opened only where it is on the web (0792 A6).
import { describe, expect, it } from 'vitest';
import { webLinkOf } from '../src/files.js';

describe('a linked file’s address', () => {
  it('is a link only where it is on the web', () => {
    expect(webLinkOf({ url: 'https://example.org/paper' })).toBe('https://example.org/paper');
    expect(webLinkOf({ url: '  HTTP://example.org/a ' })).toBe('HTTP://example.org/a');
    for (const url of ['javascript:alert(1)', ' JavaScript:alert(1)', 'java\tscript:alert(1)', 'data:text/html,<script>alert(1)</script>', 'file:///etc/passwd', 'zotero://select/items/X', '//example.org/a', 'example.org', '', null, undefined]) {
      expect(webLinkOf({ url })).toBeNull();
    }
  });
});
