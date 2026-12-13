---
status: done
area: editor
changes: [0426, 0495]
---
# 0523 · KaTeX's stylesheet scoped as the page is built

Changes how [0426](0426-every-component-sealed.md) §3 is kept for KaTeX's stylesheet in the editor
([0495](0495-math-typeset-in-the-editor.md)'s math); what it asks (every selector under one of the component's own
classes) is as it was.

**Status: found by a review of the editor's libraries (2026-12-08), approved by the owner; built.**

## What was there

The editor returned KaTeX's stylesheet with its look (`styles`), each selector put under `.editor-typeset` by
`scopeCss.ts`: a scanner of CSS written for it (78 lines), run in the page as it loaded, every time. It took a comment
for CSS, and an at-rule without a block (`@import`, `@charset`, `@layer a, b;`) ran on into the rule after it, which
was then left unscoped. KaTeX's stylesheet has none of these today; a new one of KaTeX's could have.

## What it is now

- **Scoped as the page is built**, by PostCSS (which Vite runs on every stylesheet it builds) and
  [postcss-prefix-selector](https://github.com/RadValentin/postcss-prefix-selector) (MIT): text-editor's
  `build/katexStyles.mjs`, a PostCSS plugin that scopes KaTeX's stylesheet (`katex/dist/katex.min.css`, by its path)
  and leaves every other as it is. The editor imports KaTeX's stylesheet as it did (`?inline`) and gets it scoped.
- **Read in every build, from the repository's `postcss.config.mjs`**: Vite looks for one from a build's folder up to
  the repository's, so the app's build (the web's, the desktop's, the phones'), the template's build of a component
  (as the sealed test builds Kuraa's own) and the tests' read it. A component from elsewhere, built in its own
  repository, never does; nothing it ships changes.
- **The same in the page**: every selector under `.editor-typeset`, plain CSS (no nesting, which the oldest WebKit the
  desktop app runs on cannot read), `@media` and `@supports` scoped within, keyframes' steps and `@font-face` as they
  are, the fonts' addresses rewritten by Vite as before. One difference: KaTeX's `body { counter-reset: … }` is the
  scope's own (`.editor-typeset { … }`), where it was `.editor-typeset body`, which matched nothing.
- **Nothing scanned in the page** as it loads; `scopeCss.ts` is gone.

`katexStyles.test.ts` checks the plugin on KaTeX's stylesheet and on the cases the scanner got wrong, and that the
repository's configuration has it; the cues browser spec, that typeset math is in KaTeX's look and its font is found.
