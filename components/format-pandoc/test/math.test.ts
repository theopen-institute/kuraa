// What a Pandoc document's header defines for its math (0495): `header-includes`, as Pandoc puts it into LaTeX.
import { describe, expect, it } from 'vitest';
import { headerTex } from '../src/editor/math.js';
import { pandocViews } from '../src/editor/index.js';

describe('the TeX a header defines', () => {
  it('reads header-includes written as a string, a block, or a list, with raw LaTeX fences or without', () => {
    expect(headerTex('title: A\nheader-includes: \\newcommand{\\R}{\\mathbb{R}}\n')).toBe('\\newcommand{\\R}{\\mathbb{R}}');
    expect(headerTex('header-includes: |\n  \\newcommand{\\R}{\\mathbb{R}}\n  \\newcommand{\\N}{\\mathbb{N}}\n')).toBe('\\newcommand{\\R}{\\mathbb{R}}\n\\newcommand{\\N}{\\mathbb{N}}\n');
    expect(headerTex('header-includes:\n  - \\newcommand{\\R}{\\mathbb{R}}\n  - |\n    ```{=latex}\n    \\DeclareMathOperator{\\tr}{tr}\n    ```\n')).toBe('\\newcommand{\\R}{\\mathbb{R}}\n\\DeclareMathOperator{\\tr}{tr}');
  });

  it('is nothing where there is none, or the header does not read yet', () => {
    expect(headerTex('title: A\n')).toBe('');
    expect(headerTex('header-includes: [\n')).toBe('');
    expect(headerTex('header-includes:\n  - 3\n')).toBe('');
  });

  it('marks display and inline math typeset', () => {
    expect(pandocViews.math_display).toMatchObject({ kind: 'code', typeset: 'tex' });
    expect(pandocViews.math_inline).toMatchObject({ kind: 'atom', typeset: 'tex', displayAttr: 'display' });
  });
});
