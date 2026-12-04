// Block renderers' contract (0196, step 12): a block's language read from its info string, its text as drawings are
// kept by it, and what a renderer draws checked before it is shown or kept.
import { describe, expect, it } from 'vitest';
import { BLOCK_API_MINOR, BLOCK_API_VERSION, blockLanguage, defineBlockRenderer, drawingText, isBlockRenderer } from '../src/index.js';
import { checkDrawing } from '../src/drawing.js';

const ID = 'kd-1a2b3c';
const ok = (svg: string) => {
  const r = checkDrawing(svg, ID);
  if ('problem' in r) throw new Error(r.problem);
  return r.svg;
};
const refused = (svg: string) => {
  const r = checkDrawing(svg, ID);
  return 'problem' in r ? r.problem : null;
};

describe('a block’s language', () => {
  it('is its first word, or its attributes’ first class, lowercase', () => {
    expect(blockLanguage('mermaid')).toEqual({ language: 'mermaid', chunk: false });
    expect(blockLanguage('Mermaid title="x"')).toEqual({ language: 'mermaid', chunk: false });
    expect(blockLanguage('{.mermaid}')).toEqual({ language: 'mermaid', chunk: false });
    expect(blockLanguage('{#d1 .mermaid .wide}')).toEqual({ language: 'mermaid', chunk: false });
    expect(blockLanguage(' c++ ')).toEqual({ language: 'c++', chunk: false });
  });
  it('is said to be a chunk where it is written as one', () => {
    expect(blockLanguage('{mermaid}')).toEqual({ language: 'mermaid', chunk: true });
    expect(blockLanguage('{r echo=FALSE}')).toEqual({ language: 'r', chunk: true });
    expect(blockLanguage('{r, echo=FALSE}')).toEqual({ language: 'r', chunk: true });
  });
  it('is none where it names none', () => {
    expect(blockLanguage('')).toBeNull();
    expect(blockLanguage('{}')).toBeNull();
    expect(blockLanguage('{#only-an-id}')).toBeNull();
  });
});

describe('a block’s text, as drawings are kept by it', () => {
  it('has its lines’ ends as \\n, and nothing blank at its end', () => {
    expect(drawingText('graph TD\r\n  A-->B\r\n\r\n')).toBe('graph TD\n  A-->B');
    expect(drawingText('  indented\n  kept  \n')).toBe('  indented\n  kept');
  });
});

describe('a block renderer', () => {
  it('is stamped with the contract’s version, and known as one', () => {
    const r = defineBlockRenderer({ id: 'acme.abc', label: 'ABC', version: '1.0.0', languages: ['abc'], render: async () => ({ svg: '<svg/>' }) });
    expect(r).toMatchObject({ apiVersion: BLOCK_API_VERSION, apiMinor: BLOCK_API_MINOR, kind: 'block-renderer' });
    expect(isBlockRenderer(r)).toBe(true);
    expect(isBlockRenderer({ id: 'x', apiVersion: 1 })).toBe(false);
  });
});

describe('a drawing, checked', () => {
  it('is written out again, its root’s id the one it was given', () => {
    const out = ok(`<svg viewBox="0 0 10 10" id="other"><rect x="1" y="1" width="8" height="8" fill="#336"/><text x="2" y="6">A &amp; B</text></svg>`);
    expect(out).toBe(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 10 10" id="${ID}"><rect x="1" y="1" width="8" height="8" fill="#336"></rect><text x="2" y="6">A &amp; B</text></svg>`);
    expect(ok('<svg><g/></svg>')).toContain(`id="${ID}"`);
  });

  it('keeps styles that begin with its id, and keyframes', () => {
    const out = ok(`<svg id="${ID}"><style>#${ID}{font-family:"trebuchet ms",sans-serif;fill:#333}#${ID} .node rect{stroke:#9370DB}#${ID} :root{--x:1}@keyframes dash{to{stroke-dashoffset:0}}</style><g class="node"><rect/></g></svg>`);
    expect(out).toContain(`#${ID} .node rect{stroke:#9370DB}`);
    expect(out).toContain('@keyframes dash');
  });

  it('renames ids that are not its own, and what refers to them', () => {
    const out = ok(`<svg id="${ID}"><defs><marker id="arrow"><path d="M0,0L1,1"/></marker><linearGradient id="g"/></defs><path marker-end="url(#arrow)" style="fill:url('#g')"/><use href="#arrow"/></svg>`);
    expect(out).toContain(`id="${ID}-arrow"`);
    expect(out).toContain(`marker-end="url(#${ID}-arrow)"`);
    expect(out).toContain(`fill:url(#${ID}-g)`);
    expect(out).toContain(`href="#${ID}-arrow"`);
    expect(out).not.toMatch(/id="arrow"/);
  });

  it('leaves out comments and declarations', () => {
    expect(ok('<?xml version="1.0"?><!-- made --><svg><!-- inside --><g/></svg>')).not.toMatch(/made|inside|<\?xml/);
  });

  it('refuses scripts, handlers and HTML', () => {
    expect(refused('<svg><script>alert(1)</script></svg>')).toMatch(/<script>/);
    expect(refused('<svg><rect onclick="alert(1)"/></svg>')).toMatch(/handler/);
    expect(refused('<svg onload="alert(1)"/>')).toMatch(/handler/);
    expect(refused('<svg><foreignObject><div xmlns="http://www.w3.org/1999/xhtml">x</div></foreignObject></svg>')).toMatch(/foreignObject/);
    expect(refused('<svg><animate attributeName="href" to="javascript:alert(1)"/></svg>')).toMatch(/<animate>/);
    expect(refused('<svg><iframe/></svg>')).toMatch(/<iframe>/);
    expect(refused('<svg><html:div xmlns:html="http://www.w3.org/1999/xhtml"/></svg>')).toMatch(/html:div/);
  });

  it('refuses what is fetched or reaches outside it', () => {
    expect(refused('<svg><a href="https://example.com"><text>x</text></a></svg>')).toMatch(/<a>/);
    expect(refused('<svg><use href="https://example.com/s.svg#x"/></svg>')).toMatch(/outside it/);
    expect(refused('<svg><use xlink:href="javascript:alert(1)"/></svg>')).toMatch(/outside it/);
    expect(refused('<svg><image href="https://example.com/a.png"/></svg>')).toMatch(/outside it/);
    expect(refused('<svg><rect fill="url(https://example.com/x)"/></svg>')).toMatch(/outside it/);
    expect(refused('<svg><rect style="background:url(https://example.com/x)"/></svg>')).toMatch(/outside it/);
    expect(ok('<svg><image href="data:image/png;base64,iVBORw0KGgo="/></svg>')).toContain('data:image/png');
    expect(refused('<svg><image href="data:image/svg+xml;base64,PHN2Zy8+"/></svg>')).toMatch(/outside it/);
    // The other functions that load what a string names, or show another element (0243).
    expect(refused('<svg><rect style="fill:image-set(\'https://example.com/a.png\' 1x)"/></svg>')).toMatch(/outside it/);
    expect(refused('<svg><rect style="fill:-webkit-image-set(\'a.png\' 1x)"/></svg>')).toMatch(/outside it/);
    expect(refused('<svg><rect style="fill:src(\'https://example.com/a.png\')"/></svg>')).toMatch(/outside it/);
    expect(refused('<svg><rect style="fill:-moz-element(#app)"/></svg>')).toMatch(/outside it/);
    expect(refused('<svg><rect fill="image(\'a.png\')"/></svg>')).toMatch(/outside it/);
    expect(ok('<svg><rect style="fill:url(#g)"/></svg>')).toContain('url(#');
  });

  it('refuses styles for anything but itself', () => {
    expect(refused('<svg><style>body{display:none}</style></svg>')).toMatch(/"body"/);
    expect(refused(`<svg><style>#${ID}2 rect{fill:red}</style></svg>`)).toMatch(/outside it/);
    expect(refused(`<svg><style>#${ID} ~ p{display:none}</style></svg>`)).toMatch(/outside it/);
    expect(refused(`<svg><style>#${ID} + p{display:none}</style></svg>`)).toMatch(/outside it/);
    expect(refused(`<svg><style>#${ID}, .app{display:none}</style></svg>`)).toMatch(/"\.app"/);
    expect(refused(`<svg><style>@import url(https://example.com/x.css);</style></svg>`)).toMatch(/@import/);
    expect(refused(`<svg><style>@font-face{font-family:x;src:url(https://example.com/f.woff)}</style></svg>`)).toMatch(/@font-face/);
    expect(refused(`<svg><style>#${ID} rect{fill:url(https://example.com/x)}</style></svg>`)).toMatch(/reaches outside/);
    expect(ok(`<svg><style>#${ID} rect:nth-child(2n+1){fill:red}</style></svg>`)).toContain('2n+1');
  });

  it('refuses what is not one drawing', () => {
    expect(refused('<g/>')).toMatch(/one <svg>/);
    expect(refused('<svg/><svg/>')).toMatch(/one <svg>/);
    expect(refused('text <svg/>')).toMatch(/one <svg>/);
    expect(refused(`<svg>${'<g>'.repeat(250)}${'</g>'.repeat(250)}</svg>`)).toMatch(/nested/);
    expect(checkDrawing('<svg/>', 'bad id')).toEqual({ problem: '"bad id" is not a drawing\'s id' });
  });

  it('is checked again by its root’s own id, where it is kept', () => {
    const svg = ok(`<svg><style>#${ID} rect{fill:red}</style><rect/></svg>`);
    expect(checkDrawing(svg, null)).toEqual({ svg });
    expect(checkDrawing('<svg><rect/></svg>', null)).toEqual({ problem: 'its root has no id of a drawing' });
    expect(checkDrawing('<svg id="x y"><rect/></svg>', null)).toEqual({ problem: 'its root has no id of a drawing' });
    expect(checkDrawing(`<svg id="kd-other"><style>#${ID} rect{fill:red}</style></svg>`, null)).toMatchObject({ problem: expect.stringMatching(/outside it/) });
  });

  it('escapes what it writes, so that what is shown is what was checked', () => {
    const out = ok(`<svg><text>&lt;script&gt;alert(1)&lt;/script&gt;</text><style>#${ID} text{content:"&lt;/style&gt;"}</style></svg>`);
    expect(out).not.toContain('<script>');
    expect(out).toContain('&lt;script&gt;');
    expect(out).not.toContain('</style>"');
  });
});
