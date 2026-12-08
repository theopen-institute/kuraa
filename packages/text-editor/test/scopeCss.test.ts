// KaTeX's stylesheet kept to the math the editor typesets (0495, 0426 §3): every selector under the editor's own class
// (sealed.test checks the editor's styles, KaTeX's among them, against 0426's rule).
import { describe, expect, it } from 'vitest';
import { scopeCss } from '../src/scopeCss.js';

describe('a library stylesheet scoped to the editor', () => {
  it('puts each selector of a list under the scope, at-rules with rules scoped within, others kept', () => {
    const css = '@font-face{font-family:X;src:url("a{b}.woff2")}.a,.b>.c{color:red}@media (min-width:1px){.d{margin:0}}.e:is(.f,.g){content:"}{,"}';
    expect(scopeCss(css, '.s')).toBe('@font-face{font-family:X;src:url("a{b}.woff2")}.s .a,.s .b>.c{color:red}@media (min-width:1px){.s .d{margin:0}}.s .e:is(.f,.g){content:"}{,"}');
  });
});
