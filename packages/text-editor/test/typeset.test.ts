// Math typeset in the editor (0495): KaTeX run untrusted, its errors said rather than drawn, and what a document
// defines (its header's TeX, a `$$` block of `\newcommand`s) used by all its math.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { Schema } from 'prosemirror-model';
import type { NodeLook } from '@kuraa-writer/prosemirror-kit';
import { asKatexDefinitions, documentMacros, loadKatex, typesetTex } from '../src/typeset.js';

const schema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: { group: 'block', content: 'inline*' },
    math_display: { group: 'block', content: 'text*', code: true },
    math_inline: { group: 'inline', inline: true, atom: true, attrs: { tex: { default: '' }, display: { default: false } } },
    text: { group: 'inline' },
  },
});
const looks: Record<string, NodeLook> = {
  math_display: { kind: 'code', typeset: 'tex' },
  math_inline: { kind: 'atom', attr: 'tex', typeset: 'tex', displayAttr: 'display' },
};
const block = (tex: string) => schema.node('math_display', null, tex ? [schema.text(tex)] : []);
const inline = (tex: string) => schema.node('paragraph', null, [schema.text('so '), schema.node('math_inline', { tex })]);

describe('math typeset', () => {
  it('typesets TeX, display or in the line, with MathML for screen readers', async () => {
    const k = await loadKatex();
    const out = typesetTex(k, '\\frac{a}{b}', true, {});
    expect('html' in out && out.html).toContain('katex-display');
    expect('html' in out && out.html).toContain('<math');
    const line = typesetTex(k, 'x^2', false, {});
    expect('html' in line && line.html).not.toContain('katex-display');
  });

  it('says why TeX cannot be typeset, and draws nothing for it', async () => {
    const k = await loadKatex();
    const out = typesetTex(k, '\\frac{a}{', false, {});
    expect('error' in out && out.error).toMatch(/expected/i);
  });

  it('runs untrusted: links and pictures in math are not drawn as such', async () => {
    const k = await loadKatex();
    const out = typesetTex(k, '\\href{javascript:alert(1)}{x} \\includegraphics{a.png}', false, {});
    const html = 'html' in out ? out.html : '';
    // Drawn as their TeX, in the error colour; the source is kept only as MathML's annotation, which is text.
    expect(html).not.toContain('<a ');
    expect(html).not.toContain('<img');
    expect(html).not.toMatch(/href=|src=/);
  });

  it('uses what a block of definitions and the header define in every formula of the document', async () => {
    const k = await loadKatex();
    const doc = schema.node('doc', null, [block('\\newcommand{\\Rset}{\\mathbb{R}}'), inline('x \\in \\Rset'), block('\\Nset \\subset \\Rset')]);
    const { macros } = documentMacros(k, doc, looks, () => '\\newcommand{\\Nset}{\\mathbb{N}}');
    const out = typesetTex(k, '\\Nset \\subset \\Rset', true, macros);
    expect('html' in out).toBe(true);
    // Without them, \Rset is TeX nobody defined.
    expect('error' in typesetTex(k, '\\Rset', false, {})).toBe(true);
  });

  it('reads a document’s definitions once for each state of it, and anew as it changes', async () => {
    const k = await loadKatex();
    const doc = schema.node('doc', null, [block('\\def\\e{\\mathrm{e}}')]);
    const first = documentMacros(k, doc, looks);
    expect(documentMacros(k, doc, looks)).toBe(first);
    const changed = schema.node('doc', null, [block('\\def\\e{e}'), block('\\def\\i{\\mathrm{i}}')]);
    const second = documentMacros(k, changed, looks);
    expect(second.key).not.toBe(first.key);
    expect(Object.keys(second.macros)).toEqual(expect.arrayContaining(['\\e', '\\i']));
  });

  it('reads \\DeclareMathOperator, which KaTeX does not know, as the operator it declares', async () => {
    expect(asKatexDefinitions('\\DeclareMathOperator{\\tr}{tr}')).toBe('\\newcommand{\\tr}{\\operatorname{tr}}');
    expect(asKatexDefinitions('\\DeclareMathOperator*{\\argmax}{arg\\,max}')).toBe('\\newcommand{\\argmax}{\\operatorname*{arg\\,max}}');
    const k = await loadKatex();
    const doc = schema.node('doc', null, [block('\\DeclareMathOperator{\\tr}{tr}')]);
    const { macros } = documentMacros(k, doc, looks);
    expect('html' in typesetTex(k, '\\tr A', false, macros)).toBe(true);
  });

  it('says what a block of definitions alone defines, typeset with the document’s other definitions, not its own again', async () => {
    const k = await loadKatex();
    const defs = '\\newcommand{\\Rset}{\\mathbb{R}}\n\\DeclareMathOperator{\\tr}{tr}';
    const doc = schema.node('doc', null, [block(defs), block('\\tr A')]);
    const { macros } = documentMacros(k, doc, looks);
    expect(typesetTex(k, defs, true, macros)).toEqual({ defines: ['\\Rset', '\\tr'] });
    // Defining and drawing: drawn.
    expect('html' in typesetTex(k, '\\newcommand{\\Rset}{\\mathbb{R}} \\Rset^n', true, macros)).toBe(true);
  });

  it('keeps one formula’s own definition to itself', async () => {
    const k = await loadKatex();
    const macros = {};
    typesetTex(k, '\\def\\q{1} \\q', false, macros);
    expect(macros).toEqual({});
  });
});

// KaTeX's HTML goes into the page as it is (nodeviews.ts, typesetElement): run untrusted (`trust: false`), whatever a
// member writes in a formula, it makes nothing that runs, links, loads or styles from outside (0792 A6).
describe('math written to harm', () => {
  const PIECES = [
    '\\href{javascript:alert(1)}{x}', '\\href{https://example.com}{x}', '\\url{javascript:alert(1)}', '\\url{https://example.com}',
    '\\includegraphics{https://example.com/a.png}', '\\includegraphics[height=1em]{javascript:alert(1)}', '\\htmlClass{x}{y}', '\\htmlId{x}{y}',
    '\\htmlStyle{background:url(https://example.com/x)}{y}', '\\htmlData{onload=alert(1)}{y}', '\\color{red;background:url(https://example.com/x)}{y}',
    '\\textcolor{url(https://example.com/x)}{y}', '\\colorbox{red" onmouseover="alert(1)}{y}', '\\text{<img src=x onerror=alert(1)>}',
    '\\text{<script>alert(1)</script>}', '\\mathrm{"><svg onload=alert(1)>}', '\\def\\a{\\href{javascript:alert(1)}{x}}\\a', '\\rule{1em}{1em}',
    '\\operatorname{<b>x</b>}', '\\verb|<script>|', 'x^{<a href="javascript:alert(1)">}', '\\frac{a}{b}', '\\style{color:red}{x}',
  ];
  const tex = fc.array(fc.constantFrom(...PIECES), { minLength: 1, maxLength: 4 }).map((p) => p.join(' '));

  it('makes nothing that runs, links or loads, whatever is written', async () => {
    const k = await loadKatex();
    let drawn = 0;
    fc.assert(fc.property(tex, fc.boolean(), (t, display) => {
      const out = typesetTex(k, t, display, {});
      if (!('html' in out)) return;
      drawn++;
      // Its elements and attributes alone: its text (escaped) may say anything.
      const tags = out.html.replace(/>[^<]*</g, '><');
      expect(tags).not.toMatch(/<(script|img|a|iframe|object|embed|foreignObject|base|link|meta|style)\b/i);
      expect(tags).not.toMatch(/\son\w+\s*=/i);
      expect(tags).not.toMatch(/\s(href|src|xlink:href|srcdoc|action)\s*=/i);
      expect(tags).not.toMatch(/javascript:|url\(|expression\(|@import/i);
    }), { numRuns: 300 });
    // What KaTeX draws is looked at, not only what it refuses.
    expect(drawn).toBeGreaterThan(20);
  });
});
