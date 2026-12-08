// KaTeX's stylesheet kept to the math the editor typesets (0426 §3, 0523): each of its selectors put under
// `.editor-typeset` (its `.katex .mfrac` as `.editor-typeset .katex .mfrac`), so that it styles nothing another
// component draws. Done as the page is built, by PostCSS and postcss-prefix-selector, where the page did it as it
// loaded, with a scanner of its own: Vite reads the repository's postcss.config.mjs in every build of the editor (the
// app's, the template's build of a component, the tests'), from the build's folder up to the repository's. Plain CSS
// out, not nesting, which the oldest WebKit the desktop app runs on (macOS 11) cannot read; at-rules with rules in them
// (`@media`, `@supports`) scoped within, keyframes' steps left as they are, its `body` rule made the scope's own.
import prefixSelector from 'postcss-prefix-selector';

/** What every selector of KaTeX's is put under: the editor's element of typeset math. */
export const KATEX_SCOPE = '.editor-typeset';

/** KaTeX's stylesheet, by its path (`katex/dist/katex.min.css`, the editor's import, or `katex.css`), with the query Vite gives it (`?inline`). */
export const KATEX_CSS = /[\\/]katex[\\/]dist[\\/]katex(?:\.min)?\.css(?:\?.*)?$/;

/** The PostCSS plugin: KaTeX's stylesheet scoped, any other left as it is (one with no path too). */
export function katexScoped() {
  const inner = prefixSelector({ prefix: KATEX_SCOPE });
  return {
    postcssPlugin: 'kuraa-katex-scoped',
    prepare(result) {
      const file = result.root.source?.input.file;
      return file && KATEX_CSS.test(file) ? inner.prepare(result) : {};
    },
  };
}
katexScoped.postcss = true;
