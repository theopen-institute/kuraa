// What a block renderer draws, checked before it is shown or kept (0196 §8; the core's since 0331).
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { parseDocument } from 'htmlparser2';
import type { ChildNode, Element } from 'domhandler';
import { checkDrawing } from '../src/index.js';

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
    // A function's name escaped, as CSS reads it (0792 A6): `\75rl(` and `u\rl(` are `url(`.
    expect(refused('<svg><rect style="fill:\\75rl(https://example.com/x)"/></svg>')).toMatch(/outside it/);
    expect(refused('<svg><rect style="fill:\\75 rl(https://example.com/x)"/></svg>')).toMatch(/outside it/);
    expect(refused('<svg><rect fill="u\\rl(https://example.com/x)"/></svg>')).toMatch(/outside it/);
    expect(refused(`<svg><style>#${ID} rect{background:\\000075rl(https://example.com/x)}</style></svg>`)).toMatch(/reaches outside/);
    expect(refused('<svg><rect style="fill:\\69mage-set(\'https://example.com/a.png\' 1x)"/></svg>')).toMatch(/outside it/);
    // Even one of its own, whose id would not be renamed.
    expect(refused('<svg><rect style="fill:\\75rl(#app)"/></svg>')).toMatch(/outside it/);
    // An escape that names nothing of the kind is kept.
    expect(ok(`<svg><style>#${ID} .a::before{content:"\\2022"}</style></svg>`)).toContain('\\2022');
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

// What any drawing let through is, whatever was tried (0792 A6): drawings made of the pieces a hostile renderer would
// try, each checked, and what is let through read again as the page reads it.
describe('a drawing let through', () => {
  const ELEMENTS = ['g', 'rect', 'text', 'use', 'image', 'script', 'foreignObject', 'a', 'animate', 'set', 'iframe', 'svg:script', 'html:script', 'feImage', 'pattern'];
  const NAMES = ['fill', 'style', 'href', 'xlink:href', 'onload', 'onclick', 'ONload', 'src', 'xml:base', 'filter', 'mask', 'id', 'class', 'to', 'values', 'attributeName'];
  const VALUES = [
    '#x', 'red', 'javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'java&#x09;script:alert(1)', 'url(#x)', 'url(https://example.com/x)',
    '\\75rl(https://example.com/x)', 'u\\rl(//example.com/x)', 'image-set("https://example.com/a.png" 1x)', '\\69mage-set("a.png" 1x)',
    'expression(alert(1))', 'fill:url(#x)', 'fill:\\75 rl(https://example.com/x)', 'data:image/png;base64,iVBORw0KGgo=',
    'data:image/svg+xml;base64,PHN2Zy8+', 'data:text/html,<script>alert(1)</script>', 'https://example.com/a.svg#x', 'x" onload="alert(1)',
  ];
  const CSS = [
    `#${ID} rect{fill:red}`, `#${ID} rect{fill:url(https://example.com/x)}`, `#${ID} rect{fill:\\75rl(https://example.com/x)}`, 'body{display:none}',
    '@import url(https://example.com/x.css);', `#${ID} ~ p{display:none}`, `#${ID} rect{background:-webkit-image-set("a.png" 1x)}`, '</style><script>alert(1)</script>',
  ];
  const escape = (s: string) => s.replace(/&(?!#)/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const attribute = fc.tuple(fc.constantFrom(...NAMES), fc.constantFrom(...VALUES)).map(([n, v]) => [n, ` ${n}="${escape(v)}"`] as const);
  const attributes = fc.uniqueArray(attribute, { maxLength: 3, selector: ([n]) => n }).map((a) => a.map(([, s]) => s).join(''));
  const { el: element } = fc.letrec<{ el: string }>((tie) => ({
    el: fc.oneof(
      { depthSize: 'small' },
      fc.constantFrom(...CSS).map((c) => `<style>${c.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</style>`),
      fc.tuple(fc.constantFrom(...ELEMENTS), attributes, fc.array(tie('el'), { maxLength: 3 })).map(([n, a, c]) => `<${n}${a}>${c.join('')}</${n}>`),
    ),
  }));
  const drawing = fc.tuple(attributes, fc.array(element, { maxLength: 4 })).map(([a, c]) => `<svg xmlns:svg="http://www.w3.org/2000/svg" xmlns:html="http://www.w3.org/1999/xhtml"${a}>${c.join('')}</svg>`);

  /** A value as CSS reads it, its escapes read. */
  const read = (value: string) => value.replace(/\\(?:([0-9a-fA-F]{1,6})\s?|(.))/g, (_m, hex: string | undefined, c: string | undefined) => c ?? String.fromCodePoint(Number.parseInt(hex!, 16) || 0xfffd));
  const ALLOWED = new Set(['svg', 'g', 'rect', 'text', 'use', 'image', 'style', 'feImage', 'pattern']);
  const elements = (n: ChildNode): Element[] => (n.type === 'tag' || n.type === 'script' || n.type === 'style' ? [n as Element, ...(n as Element).children.flatMap(elements)] : []);
  const urlsWithin = (css: string) => {
    for (const u of css.matchAll(/url\(\s*["']?([^"')]*)/gi)) expect(u[1]).toMatch(/^#/);
  };

  it('runs nothing, fetches nothing, refers to nothing outside it, and styles nothing but itself', () => {
    let through = 0;
    fc.assert(fc.property(drawing, (svg) => {
      const r = checkDrawing(svg, ID);
      if ('problem' in r) return;
      through++;
      const doc = parseDocument(r.svg, { xmlMode: true, decodeEntities: true });
      for (const el of doc.children.flatMap(elements)) {
        expect(ALLOWED.has(el.name.replace(/^svg:/, ''))).toBe(true);
        for (const [k, v] of Object.entries(el.attribs)) {
          expect(k.toLowerCase().startsWith('on')).toBe(false);
          expect(['src', 'xml:base']).not.toContain(k.toLowerCase());
          // Its ids are names, its own (renamed where they were not): nothing a page reads as an address or a style.
          if (k === 'xmlns' || k === 'xmlns:xlink' || k === 'id') continue;
          if (/^(xlink:)?href$/i.test(k)) expect(v).toMatch(el.name === 'image' || el.name === 'feImage' ? /^(#|data:image\/(png|jpeg|gif|webp);base64,)/ : /^#/);
          // A style's values (a property of any name is only a name: `javascript: x` sets nothing).
          const css = k === 'style' ? read(v).split(';').map((d) => d.slice(d.indexOf(':') + 1)).join(';') : read(v);
          expect(css).not.toMatch(/javascript:|expression\s*\(|image-set|@import/i);
          urlsWithin(css);
        }
        if (el.name === 'style') {
          const css = read(el.children.map((c) => (c as { data?: string }).data ?? '').join(''));
          expect(css).not.toMatch(/javascript:|@import|image-set|<\/?script/i);
          urlsWithin(css);
          for (const rule of css.split('}')) {
            const selectors = rule.split('{')[0]!.trim();
            if (selectors && !selectors.startsWith('@')) for (const s of selectors.split(',')) expect(s.trim().startsWith(`#${ID}`)).toBe(true);
          }
        }
      }
    }), { numRuns: 400 });
    // Not every drawing is refused: what is let through is looked at.
    expect(through).toBeGreaterThan(20);
  });
});
