// A comment's text as it is shown (1111): bold, italics, code and links; everything else as typed.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { parseHTML } from 'linkedom';
import { written } from '../src/client/written.js';

beforeAll(() => void vi.stubGlobal('document', parseHTML('<html><body></body></html>').document));
afterAll(() => vi.unstubAllGlobals());

const html = (text: string) => {
  const e = document.createElement('div');
  e.append(...written(text));
  return e.innerHTML.replaceAll(/ (?:target="_blank"|rel="noopener noreferrer")/g, '');
};

describe('a comment’s text', () => {
  it('shows bold, italics, code and links', () => {
    expect(html('**Which** council: the *old* one, or the _new_?')).toBe('<strong>Which</strong> council: the <em>old</em> one, or the <em>new</em>?');
    expect(html('Run `x * y * z` again')).toBe('Run <code>x * y * z</code> again');
    expect(html('**bold with *both* in it**')).toBe('<strong>bold with <em>both</em> in it</strong>');
    expect(html('See [the **report**](https://example.org/a_(b)).')).toBe('See <a href="https://example.org/a_(b)">the <strong>report</strong></a>.');
    expect(html('At https://example.org/one_two, page 4.')).toBe('At <a href="https://example.org/one_two">https://example.org/one_two</a>, page 4.');
  });

  it('leaves the rest as typed', () => {
    for (const text of ['2 * 3 * 4', 'snake_case_name', '* a list\n* of two', '**not closed', '# Not a heading', '[a](javascript:alert(1))', '[1] and (2)', '\\*starred\\*']) {
      const e = document.createElement('div');
      e.append(...written(text));
      expect(e.textContent).toBe(text);
      expect(e.children.length).toBe(0);
    }
    expect(html('<b>typed</b> & kept')).toBe('&lt;b&gt;typed&lt;/b&gt; &amp; kept');
  });
});
