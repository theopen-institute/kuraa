// pdf.js's viewer stylesheet, kept to the PDF view (0426 step 6): src/view/pdf-viewer.css is pdfjs-dist's own, every
// selector under .format-pdf-view, as scripts/viewer-css.mjs writes it from the pdfjs-dist installed. Failing here, it
// was not written again when pdfjs-dist was updated: `node components/format-pdf/scripts/viewer-css.mjs`.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import postcss from 'postcss';
import { scopedViewerCss, SCOPE } from '../scripts/viewer-css.mjs';

const written = readFileSync(new URL('../src/view/pdf-viewer.css', import.meta.url), 'utf8');

describe('pdf.js’s viewer stylesheet, kept to the view', () => {
  it('is pdfjs-dist’s own, written again from the version installed', () => {
    expect(written).toBe(scopedViewerCss().css);
  });

  it('puts every selector under the view’s class, :root as the class itself, and leaves nested rules as they are', () => {
    const outside: string[] = [];
    const nested: string[] = [];
    postcss.parse(written).walkRules((rule) => {
      let inRule = false;
      for (let at: postcss.Node | undefined = rule.parent; at; at = at.parent) if (at.type === 'rule') inRule = true;
      for (const s of rule.selectors) {
        if (inRule) nested.push(s);
        else if (!s.startsWith(`.${SCOPE}`)) outside.push(s);
      }
    });
    expect(outside).toEqual([]);
    // Nested selectors are relative to their parent's (CSS nesting): the class put before one would ask for the view
    // inside the parent's element.
    expect(nested.length).toBeGreaterThan(0);
    expect(nested.filter((s) => s.includes(SCOPE))).toEqual([]);
    expect(written).not.toContain(':root');
  });
});
