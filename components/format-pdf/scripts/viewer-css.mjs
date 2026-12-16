// pdf.js's viewer stylesheet, kept to the PDF view (0426 step 6): every selector of pdfjs-dist's `web/pdf_viewer.css`
// put under the view's own class (`.format-pdf-view`), its `:root` that class itself, so that it styles nothing the
// view does not draw (it once styled the sidebar's `.sidebar`), and it passes the seal's check as the format's `styles`
// do (each selector under one of its own classes, 0426 §3). Written to src/view/pdf-viewer.css, which the view imports
// as a string and puts on the page with the first PDF shown (src/view/mount.ts, 0664); run again when pdfjs-dist is
// updated (`node components/format-pdf/scripts/viewer-css.mjs`), and pdf-viewer-css.test.ts fails until it is.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import process from 'node:process';
import { fileURLToPath, URL } from 'node:url';
import postcss from 'postcss';
import selectorParser from 'postcss-selector-parser';

export const SCOPE = 'format-pdf-view';
const OUT = fileURLToPath(new URL('../src/view/pdf-viewer.css', import.meta.url));

/** pdfjs-dist's viewer stylesheet, its version, and the scoped copy made from it. */
export function scopedViewerCss() {
  const require = createRequire(import.meta.url);
  const source = require.resolve('pdfjs-dist/web/pdf_viewer.css');
  const { version } = JSON.parse(readFileSync(require.resolve('pdfjs-dist/package.json'), 'utf8'));
  const root = postcss.parse(readFileSync(source, 'utf8'));
  const scope = selectorParser((selectors) => {
    selectors.each((selector) => {
      const first = selector.first;
      const rootPseudo = first?.type === 'pseudo' && first.value === ':root';
      if (rootPseudo) first.replaceWith(selectorParser.className({ value: SCOPE }));
      else selector.prepend(selectorParser.combinator({ value: ' ' })).prepend(selectorParser.className({ value: SCOPE }));
    });
  });
  // Only the rules not nested in another: the stylesheet uses CSS nesting (`.textLayer { :is(span, br) { … } }`), whose
  // nested selectors are relative to their parent's, so under the class already.
  root.walkRules((rule) => {
    for (let at = rule.parent; at; at = at.parent) if (at.type === 'rule') return;
    rule.selector = scope.processSync(rule.selector);
  });
  root.walkComments((c) => c.remove());
  // Its images (images/*.svg, the loading icon), which the package's web/ folder has beside it: the viewer's own toolbar,
  // sidebar, editors and alt text, none of which the view draws, and its pages' loading icon. Not carried, they are left
  // out, so that nothing asks for a file that is not there (and the page's build says nothing of them).
  // A cursor's image goes, the cursor it falls back to stays.
  const image = /url\(\s*["']?images\//;
  root.walkDecls((decl) => {
    if (!image.test(decl.value)) return;
    const fallback = decl.value.replace(/url\(\s*["']?images\/[^)]*\)[^,]*,\s*/g, '').trim();
    if (fallback && !image.test(fallback)) decl.value = fallback;
    else decl.remove();
  });
  const head = `/* pdfjs-dist ${version}'s web/pdf_viewer.css, every selector under .${SCOPE}: written by scripts/viewer-css.mjs, not by hand. */\n`;
  return { version, css: head + root.toString().replace(/\n{3,}/g, '\n\n').trim() + '\n' };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { version, css } = scopedViewerCss();
  writeFileSync(OUT, css);
  process.stdout.write(`pdf-viewer.css written from pdfjs-dist ${version} (${css.length} characters)\n`);
}
