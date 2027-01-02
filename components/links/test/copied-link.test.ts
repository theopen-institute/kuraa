// A link copied from a file of the workspace (1160: a PDF's page), pasted in a document: written from where that is.
import { DOMParser } from 'linkedom';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { copiedLinks } from '../src/drop.js';

// A page's parser puts a fragment in a body of its own; linkedom's does not.
beforeAll(() => void vi.stubGlobal('DOMParser', class {
  parseFromString = (html: string, type: string) => new DOMParser().parseFromString(`<html><body>${html}</body></html>`, type as 'text/html');
}));
const here = (path: string) => path === 'sources/Smith 2020.pdf';
const copied = '<a data-kuraa-link="sources/Smith%202020.pdf#page=12" href="#page=12">Smith 2020.pdf, page 12</a>';

describe('a link copied from a file', () => {
  it('goes to the file from the document it is pasted in, at its page', () => {
    expect(copiedLinks(`<p>${copied}</p>`, 'chapters/one.md', here)).toBe('<p><a href="../sources/Smith%202020.pdf#page=12">Smith 2020.pdf, page 12</a></p>');
    expect(copiedLinks(copied, 'sources/notes.md', here)).toBe('<a href="Smith%202020.pdf#page=12">Smith 2020.pdf, page 12</a>');
  });

  it('is its words alone where the workspace has no such file', () => {
    expect(copiedLinks(copied, 'one.md', () => false)).toBe('Smith 2020.pdf, page 12');
  });

  it('leaves any other HTML as it is', () => {
    expect(copiedLinks('<p><a href="https://example.org">A page</a></p>', 'one.md', here)).toBe('<p><a href="https://example.org">A page</a></p>');
  });
});
