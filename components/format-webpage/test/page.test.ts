// A saved page made ready for its frame (1155).
import { describe, expect, it } from 'vitest';
import { DOMParser } from 'linkedom';
import { webpageFile } from '../src/index.js';
import { isArchive, PAGE_CSP, pageText, pageToShow } from '../src/view/page.js';

const shown = (html: string) => pageToShow(html, new DOMParser() as never);

describe('a saved web page', () => {
  it('is an .html or .htm file with a name', () => {
    expect(['a.html', 'x/b.HTM', '.html', 'a.xhtml', 'a.md'].map((p) => webpageFile.match(p))).toEqual([true, true, false, false, false]);
  });

  it('has its policy before anything it would load, and no script, base or refresh', () => {
    const out = shown('<!DOCTYPE html><html><head><base href="https://x.org/"><meta http-equiv="refresh" content="0;url=https://x.org"><script>a()</script><style>p{}</style></head><body><p>Hi</p></body></html>');
    expect(out.startsWith('<!doctype html>')).toBe(true);
    expect(out.indexOf(PAGE_CSP)).toBeLessThan(out.indexOf('<style'));
    expect(out).not.toMatch(/<script|<base|refresh/);
    expect(out).toContain('<p>Hi</p>');
    expect(PAGE_CSP).not.toMatch(/https?:|script-src/);
  });

  it('opens its links to the web in the browser, keeps those within it, and lets go of the rest', () => {
    const out = shown('<html><head></head><body><a id="w" href="https://x.org/a">w</a><a id="i" href="#n" target="_top">i</a><a id="j" href="javascript:a()">j</a><a id="r" href="/b">r</a></body></html>');
    expect(out).toMatch(/<a(?=[^>]*id="w")[^>]*target="_blank"/);
    expect(out).toMatch(/<a id="i" href="#n">/);
    expect(out).toMatch(/<a id="j">/);
    expect(out).toMatch(/<a id="r">/);
  });

  it('is read in the encoding it says', () => {
    expect(pageText(new Uint8Array([...new TextEncoder().encode('<meta charset="windows-1252">'), 0xe9]))).toMatch(/é$/);
    expect(pageText(new TextEncoder().encode('é'))).toBe('é');
    expect(pageText(new TextEncoder().encode('<meta charset="nonsense">é'))).toMatch(/é$/);
  });

  it('kept as several files is told apart', () => {
    expect([isArchive(new Uint8Array([0x50, 0x4b, 3, 4])), isArchive(new TextEncoder().encode('<html>'))]).toEqual([true, false]);
  });
});
