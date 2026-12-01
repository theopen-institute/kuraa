// Themes (docs/decisions/0196-components-from-elsewhere.md, step 4): checked before anything shows them.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_COLOURS, DEFAULT_FONTS, DEFAULT_SIZES, THEME_COLOURS, contrast, legibility, sizeValue, themeProblem, themeTokens, type ThemeSize } from '../src/theme.js';

describe('themes', () => {
  it('know the page’s own colours and fonts, as style.css has them', () => {
    const css = readFileSync(join(import.meta.dirname, '../../client/src/style.css'), 'utf8');
    const block = (from: number) => css.slice(css.indexOf(':root {', from), css.indexOf('}', css.indexOf(':root {', from)));
    const tokens = (b: string) => Object.fromEntries([...b.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]));
    const light = tokens(block(0));
    const dark = tokens(block(css.indexOf('@media (prefers-color-scheme: dark)')));
    expect(Object.fromEntries(THEME_COLOURS.map((k) => [k, light[k]]))).toEqual(DEFAULT_COLOURS.light);
    expect(Object.fromEntries(THEME_COLOURS.map((k) => [k, dark[k]]))).toEqual(DEFAULT_COLOURS.dark);
    expect({ font: light.font, serif: light.serif, mono: light.mono }).toEqual(DEFAULT_FONTS);
    // Its sizes (0202): written with their units.
    expect(Object.fromEntries(Object.keys(DEFAULT_SIZES).map((k) => [k, light[k]]))).toEqual(Object.fromEntries(Object.entries(DEFAULT_SIZES).map(([k, n]) => [k, sizeValue(k as ThemeSize, n)])));
    // Every colour the page has in its :root is one a theme may give.
    expect(Object.keys(light).filter((k) => !(k in DEFAULT_FONTS) && !(k in DEFAULT_SIZES)).sort()).toEqual([...THEME_COLOURS].sort());
  });

  it('take the app’s own as legible, and one that changes some colours or fonts', () => {
    expect(themeProblem({ label: 'App', light: DEFAULT_COLOURS.light, dark: DEFAULT_COLOURS.dark })).toBeNull();
    const sepia = { label: 'Sepia', light: { bg: '#f4ecd8', panel: '#ece2c8', surface: '#f8f1e0', text: '#3b2f1e', muted: '#5e4f38' }, fonts: { serif: "Literata, 'Iowan Old Style', serif" } };
    expect(themeProblem(sepia)).toBeNull();
    expect(themeTokens(sepia, 'light')).toMatchObject({ '--bg': '#f4ecd8', '--serif': "Literata, 'Iowan Old Style', serif" });
    // Its fonts in either scheme; colours only in the scheme that gives them.
    expect(themeTokens(sepia, 'dark')).toEqual({ '--serif': "Literata, 'Iowan Old Style', serif" });
    expect(contrast('#000', '#fff')).toBeCloseTo(21);
  });

  it('refuse anything that could run, fetch or point anywhere, and anything the page does not have', () => {
    expect(themeProblem({ label: 'X', light: { bg: 'url(https://example.org/?leak)' } })).toMatch(/a colour written #rgb or #rrggbb/);
    expect(themeProblem({ label: 'X', light: { bg: 'red; background: url(x)' } })).toMatch(/#rgb or #rrggbb/);
    expect(themeProblem({ label: 'X', fonts: { serif: "Evil, url('https://example.org')" } })).toMatch(/a list of fonts by name/);
    expect(themeProblem({ label: 'X', css: 'body { display: none }' })).toMatch(/not "css"/);
    expect(themeProblem({ label: 'X', light: { 'link-colour': '#000' } })).toMatch(/not one of the page's colours/);
    expect(themeProblem({ label: 'X', fonts: { heading: 'Inter' } })).toMatch(/not one of the page's fonts/);
    expect(themeProblem({ label: 'X' })).toMatch(/gives nothing/);
    expect(themeProblem({ light: {} })).toMatch(/needs a label/);
    expect(themeProblem('dark')).toMatch(/a JSON object/);
  });

  it('refuse one that hides the app’s text or its warnings', () => {
    expect(themeProblem({ label: 'X', light: { text: '#fbfaf8' } })).toMatch(/its light "text" \(#fbfaf8\) is too close to "bg" \(#fbfaf8\) to read: 1\.0:1/);
    expect(themeProblem({ label: 'X', dark: { warn: '#3b2418' } })).toMatch(/its dark "warn" .* is too close to/);
    // A background changed alone, under the app's own text, is checked as well.
    expect(themeProblem({ label: 'X', dark: { bg: '#e8e6e1' } })).toMatch(/"text" \(#e8e6e1\) is too close to "bg"/);
  });
});

describe('sizes (0202, theme 1.1)', () => {
  it('take a document’s text size, line spacing and width, set with their units in either scheme', () => {
    const theme = { label: 'Large print', sizes: { 'doc-text': 21, 'doc-leading': 1.8, 'doc-width': 38 } };
    expect(themeProblem(theme)).toBeNull();
    expect(themeTokens(theme, 'dark')).toEqual({ '--doc-text': '21px', '--doc-leading': '1.8', '--doc-width': '38rem' });
  });

  it('refuse a size out of its bounds, not a number, or one the page does not have', () => {
    expect(themeProblem({ label: 'X', sizes: { 'doc-text': 6 } })).toMatch(/"doc-text" is a number from 13 to 28 \(px\), not 6/);
    expect(themeProblem({ label: 'X', sizes: { 'doc-leading': 9 } })).toMatch(/from 1\.2 to 2\.2, not 9/);
    expect(themeProblem({ label: 'X', sizes: { 'doc-width': '40rem' } })).toMatch(/not "40rem"/);
    expect(themeProblem({ label: 'X', sizes: { 'doc-text': null } })).toMatch(/not null/);
    expect(themeProblem({ label: 'X', sizes: { radius: 4 } })).toMatch(/"radius" is not one of the page's sizes/);
    expect(themeProblem({ label: 'X', sizes: { constructor: 4 } })).toMatch(/not one of the page's sizes/);
    expect(themeProblem({ label: 'X', sizes: [] })).toMatch(/sizes are an object/);
  });
});

describe('legibility (0202)', () => {
  it('lists every pair it compares, the app’s own all readable', () => {
    for (const scheme of ['light', 'dark'] as const) {
      const checks = legibility({ label: 'X' }, scheme);
      expect(checks).toHaveLength(16);
      expect(checks.every((x) => x.ok)).toBe(true);
    }
  });

  it('names a pair that is not, as themeProblem refuses it', () => {
    const theme = { label: 'X', light: { muted: '#d0d0d0' } };
    const bad = legibility(theme, 'light').filter((x) => !x.ok);
    expect(bad.map((x) => `${x.fore}/${x.back}`)).toEqual(['muted/bg', 'muted/panel', 'muted/surface', 'muted/selected']);
    expect(bad[0]!.least).toBe(4.5);
    expect(themeProblem(theme)).toMatch(/"muted" \(#d0d0d0\) is too close to "bg"/);
  });
});
