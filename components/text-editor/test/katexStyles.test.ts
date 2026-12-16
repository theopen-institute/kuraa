// KaTeX's stylesheet scoped as the editor's page is built (0523), by postcss-prefix-selector through the repository's
// postcss.config.mjs, which every Vite build of the editor reads: KaTeX's own stylesheet as the build reads it, and the
// cases the page's own scanner (scopeCss, before) got wrong.
import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import postcss, { type AcceptedPlugin } from 'postcss';

const ROOT = join(import.meta.dirname, '../../..');
const { katexScoped, KATEX_SCOPE } = (await import(join(import.meta.dirname, '../build/katexStyles.mjs'))) as { katexScoped: () => AcceptedPlugin; KATEX_SCOPE: string };
const KATEX = createRequire(join(import.meta.dirname, '../package.json')).resolve('katex/dist/katex.min.css');
const scoped = (css: string, from: string | undefined) => postcss([katexScoped()]).process(css, { from }).css;

it('puts every selector of KaTeX’s under the editor’s typeset math, its fonts kept as they are', () => {
  const css = readFileSync(KATEX, 'utf8');
  const out = scoped(css, KATEX);
  let rules = 0;
  postcss.parse(out).walkRules((rule) => {
    rules++;
    for (const s of rule.selectors) expect(s.startsWith(KATEX_SCOPE), s).toBe(true);
  });
  expect(rules).toBeGreaterThan(100);
  expect(out.match(/@font-face/g)?.length).toBe(css.match(/@font-face/g)!.length);
  expect(out).toContain('url(fonts/KaTeX_Main-Regular.woff2)');
  // Its rule for the page's body is the scope's own, not the page's.
  expect(out).not.toMatch(/(^|})body\{/);
});

it('reads CSS as CSS: comments, at-rules without a block, keyframes, strings and brackets', () => {
  const css = [
    '@charset "utf-8";',
    '@import url("x.css");',
    '/* a comment { with braces } .not-a-rule { } */',
    '@layer base, extra;',
    '.katex .a, .katex .b > .c { color: red }',
    '@media (min-width: 1px) { .katex .d { margin: 0 } }',
    '@font-face { font-family: X; src: url("a{b}.woff2") }',
    '.katex .e:is(.f, .g) { content: "}{," }',
    '@keyframes katex-spin { from { opacity: 0 } to { opacity: 1 } }',
  ].join('\n');
  const out = scoped(css, '/x/node_modules/katex/dist/katex.css');
  const selectors: string[] = [];
  postcss.parse(out).walkRules((rule) => {
    selectors.push(...rule.selectors);
  });
  expect(selectors).toEqual([
    '.editor-typeset .katex .a', '.editor-typeset .katex .b > .c', '.editor-typeset .katex .d', '.editor-typeset .katex .e:is(.f, .g)', 'from', 'to',
  ]);
  for (const kept of ['@charset "utf-8";', '@import url("x.css");', '/* a comment { with braces } .not-a-rule { } */', '@layer base, extra;', 'src: url("a{b}.woff2")', 'content: "}{,"']) expect(out).toContain(kept);
});

it('leaves every other stylesheet as it is, and one with no path', () => {
  expect(scoped('.x .y { color: red }', join(ROOT, 'components/text-editor/src/styles.css'))).toBe('.x .y { color: red }');
  expect(scoped('.x .y { color: red }', undefined)).toBe('.x .y { color: red }');
});

it('is the repository’s PostCSS configuration, which Vite reads in every build of the editor', async () => {
  const config = (await import(join(ROOT, 'postcss.config.mjs'))) as { default: { plugins: { postcssPlugin?: string }[] } };
  expect(config.default.plugins.map((p) => p.postcssPlugin)).toContain('kuraa-katex-scoped');
});
