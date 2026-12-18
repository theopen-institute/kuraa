// Themes (docs/decisions/0196-components-from-elsewhere.md, step 4): checked before anything shows them.
import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_AXES, DEFAULT_COLOURS, DEFAULT_FONTS, DEFAULT_SIZES, DEFAULT_WEIGHTS, axesValue, themeFonts, THEME_COLOURS, THEME_FONTS, contrast, fontFormat, fontNames, fontType, holdUnreadable, isWoff2, legibility, sizeValue, themeDraftProblem, themeProblem, themeTokens, withDraft, withFontFiles, type Theme, type ThemeSize } from '../src/index.js';

describe('themes', () => {
  it('know the page’s own colours and fonts, as style.css has them', () => {
    const css = readFileSync(join(import.meta.dirname, '../../../core/client/src/style.css'), 'utf8');
    const block = (from: number) => css.slice(css.indexOf(':root {', from), css.indexOf('}', css.indexOf(':root {', from)));
    const tokens = (b: string) => Object.fromEntries([...b.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]));
    const light = tokens(block(0));
    const dark = tokens(block(css.indexOf('@media (prefers-color-scheme: dark)')));
    expect(Object.fromEntries(THEME_COLOURS.map((k) => [k, light[k]]))).toEqual(DEFAULT_COLOURS.light);
    expect(Object.fromEntries(THEME_COLOURS.map((k) => [k, dark[k]]))).toEqual(DEFAULT_COLOURS.dark);
    expect({ font: light.font, serif: light.serif, title: light.title, mono: light.mono }).toEqual(DEFAULT_FONTS);
    // Its sizes (0212): written with their units.
    expect(Object.fromEntries(Object.keys(DEFAULT_SIZES).map((k) => [k, light[k]]))).toEqual(Object.fromEntries(Object.entries(DEFAULT_SIZES).map(([k, n]) => [k, sizeValue(k as ThemeSize, n)])));
    // Its fonts' axes and weights (0561): Kuraa Default's (0567, DEFAULT_AXES) where it has them, else none, at the kit's weights.
    const axes = Object.fromEntries(THEME_FONTS.flatMap((f) => [[`${f}-axes`, axesValue(DEFAULT_AXES[f]).settings], ...(f === 'font' ? [] : [[`${f}-weight`, String(DEFAULT_AXES[f]?.wght ?? DEFAULT_WEIGHTS[f])]])]));
    expect(Object.fromEntries(Object.keys(axes).map((k) => [k, light[k]]))).toEqual(axes);
    // Every colour the page has in its :root is one a theme may give.
    expect(Object.keys(light).filter((k) => !(k in DEFAULT_FONTS) && !(k in DEFAULT_SIZES) && !(k in axes)).sort()).toEqual([...THEME_COLOURS].sort());
  });

  it('take the app’s own as legible, and one that changes some colours or fonts', () => {
    expect(themeProblem({ label: 'App', light: DEFAULT_COLOURS.light, dark: DEFAULT_COLOURS.dark })).toBeNull();
    const sepia = { label: 'Sepia', light: { bg: '#f4ecd8', panel: '#ece2c8', surface: '#f8f1e0', text: '#3b2f1e', muted: '#5e4f38' }, fonts: { serif: "Literata, 'Iowan Old Style', serif" } };
    expect(themeProblem(sepia)).toBeNull();
    expect(themeTokens(sepia, 'light')).toMatchObject({ '--bg': '#f4ecd8', '--serif': "Literata, 'Iowan Old Style', serif" });
    // Its fonts in either scheme; colours only in the scheme that gives them.
    // Its title as its text, and its text in Literata's own settings, not Kuraa Default's Recursive's (0567).
    expect(themeTokens(sepia, 'dark')).toEqual({ '--serif': "Literata, 'Iowan Old Style', serif", '--title': 'var(--serif)', '--serif-axes': 'normal', '--serif-weight': '400', '--title-axes': 'var(--serif-axes)' });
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

describe('sizes (0212, theme 1.1)', () => {
  it('take a document’s text size, line spacing and width, set with their units in either scheme', () => {
    const theme = { label: 'Large print', sizes: { 'doc-text': 21, 'doc-leading': 1.8, 'doc-width': 38 } };
    expect(themeProblem(theme)).toBeNull();
    // The text in rem, as so many px at the browser's own size (0274); 1.1's width still read, in rem.
    expect(themeTokens(theme, 'dark')).toEqual({ '--doc-text': 'calc(21rem / 16)', '--doc-leading': '1.8', '--doc-width': '38rem' });
  });

  it('take a document’s line length in characters (0274, theme 1.4), within what can be read', () => {
    expect(themeTokens({ label: 'Narrow', sizes: { 'doc-measure': 56 } }, 'light')).toEqual({ '--doc-measure': '56' });
    expect(themeProblem({ label: 'X', sizes: { 'doc-measure': 130 } })).toMatch(/"doc-measure" is a number from 50 to 120, not 130/);
  });

  it('refuse a size out of its bounds, not a number, or one the page does not have', () => {
    expect(themeProblem({ label: 'X', sizes: { 'doc-text': 6 } })).toMatch(/"doc-text" is a number from 13 to 28 \(px\), not 6/);
    expect(themeProblem({ label: 'X', sizes: { 'doc-leading': 9 } })).toMatch(/from 1\.2 to 2\.2, not 9/);
    expect(themeProblem({ label: 'X', sizes: { 'doc-width': '40rem' } })).toMatch(/not "40rem"/);
    expect(themeProblem({ label: 'X', sizes: { 'doc-text': null } })).toMatch(/not null/);
    expect(themeProblem({ label: 'X', sizes: { margin: 4 } })).toMatch(/"margin" is not one of the page's sizes/);
    expect(themeProblem({ label: 'X', sizes: { radius: 4 } })).toMatch(/"radius" is a number from 0 to 2, not 4/);
    expect(themeProblem({ label: 'X', sizes: { constructor: 4 } })).toMatch(/not one of the page's sizes/);
    expect(themeProblem({ label: 'X', sizes: [] })).toMatch(/sizes are an object/);
  });
});

describe('font files (0212, theme 1.2)', () => {
  const literata = { label: 'Literary', fonts: { serif: "Literata, 'Iowan Old Style', serif" }, fontFiles: [{ family: 'Literata', file: 'fonts/Literata.woff2', weight: '200 900' }, { family: 'Literata', file: 'fonts/Literata-Italic.woff2', style: 'italic' as const }] };

  it('take fonts a document’s fonts name, and name them as the page loads them', () => {
    expect(themeProblem(literata)).toBeNull();
    expect(themeTokens(literata, 'light')['--serif']).toBe(`"Kuraa Literata", 'Iowan Old Style', serif`);
    expect(withFontFiles('Iowan Old Style, serif', literata.fontFiles)).toBe('Iowan Old Style, serif');
    expect(fontNames(`"Fira Code", Menlo, monospace`)).toEqual(['Fira Code', 'Menlo', 'monospace']);
    expect(isWoff2(new TextEncoder().encode('wOF2…'))).toBe(true);
    expect(isWoff2(new TextEncoder().encode('wOFF…'))).toBe(false);
    // A font's format by its signature (0274, step 8): WOFF2, TrueType, OpenType; not WOFF, a collection or anything else.
    const sig = (...b: number[]) => new Uint8Array([...b, 0, 0]);
    expect(fontFormat(new TextEncoder().encode('wOF2…'))).toBe('woff2');
    expect(fontFormat(sig(0, 1, 0, 0))).toBe('ttf');
    expect(fontFormat(new TextEncoder().encode('true…'))).toBe('ttf');
    expect(fontFormat(new TextEncoder().encode('OTTO…'))).toBe('otf');
    for (const other of ['wOFF…', 'ttcf…', '<svg/>', 'PK\u0003\u0004']) expect(fontFormat(new TextEncoder().encode(other)), other).toBeNull();
    expect(fontFormat(new Uint8Array([0, 1, 0]))).toBeNull();
    expect(fontType('fonts/a.ttf')).toBe('font/ttf');
    expect(fontType('fonts/a.OTF')).toBe('font/otf');
    expect(fontType('fonts/a.woff2')).toBe('font/woff2');
  });

  it('refuse one for the app’s own font, or a name of the app’s own; take one no font names, kept unchosen (0556)', () => {
    expect(themeProblem({ label: 'X', fonts: { font: 'Literata, sans-serif', serif: 'Literata, serif' }, fontFiles: [{ family: 'Literata', file: 'l.woff2' }] })).toMatch(/may be a document's \(serif, title, mono\) but not the app's own \(font\)/);
    expect(themeProblem({ label: 'X', fonts: { serif: 'Georgia, serif' }, fontFiles: [{ family: 'Literata', file: 'l.woff2' }] })).toBeNull();
    expect(themeProblem({ label: 'X', fonts: { serif: 'Kuraa Literata, serif' } })).toMatch(/names a font beginning "Kuraa"/);
    expect(themeProblem({ label: 'X', fonts: { serif: 'Kuraa X, serif' }, fontFiles: [{ family: 'Kuraa X', file: 'l.woff2' }] })).toMatch(/beginning "Kuraa"/);
    // Kuraa's bundled faces (0274) a theme may name, as any font; a font it brings may not take one's name.
    expect(themeProblem({ label: 'X', fonts: { serif: "'Kuraa Face Plex Sans', sans-serif", mono: 'Kuraa Face Plex Mono, monospace', font: 'Kuraa Face Plex Serif, serif' } })).toBeNull();
    expect(themeProblem({ label: 'X', fonts: { serif: "'Face Literata', serif" }, fontFiles: [{ family: 'Face Literata', file: 'fonts/Literata.woff2' }] })).toMatch(/one of Kuraa's own fonts/);
    // One that brings its own Literata stays as it was (loaded as Kuraa Literata): Kuraa's is Kuraa Face Literata.
    expect(themeProblem({ label: 'X', fonts: { serif: 'Literata, serif' }, fontFiles: [{ family: 'Literata', file: 'fonts/Literata.woff2' }] })).toBeNull();
  });

  it('take a font file’s characters as CSS has them (0407, theme 1.7), within a theme’s limit', () => {
    const one = (unicodeRange: unknown) => themeProblem({ label: 'X', fonts: { serif: 'Lit, serif' }, fontFiles: [{ family: 'Lit', file: 'l.woff2', unicodeRange } as never] });
    expect(one('U+0-FF, U+131, U+152-153, U+10FFFF')).toBeNull();
    expect(one(Array.from({ length: 200 }, (_, i) => `U+${(i * 2).toString(16).toUpperCase()}`).join(', '))).toBeNull();
    for (const bad of ['', 'U+00-FF;', 'u+0-ff', 'U+0-FF,U+131', Array.from({ length: 201 }, (_, i) => `U+${(i * 2).toString(16)}`).join(', '), 12]) expect(one(bad), String(bad)).toMatch(/unicodeRange of "Lit"/);
  });

  it('refuse a file not beside the theme, not WOFF2, or more than a theme may bring', () => {
    const one = (file: object) => themeProblem({ label: 'X', fonts: { serif: 'Lit, serif' }, fontFiles: [{ family: 'Lit', file: 'l.woff2', ...file }] });
    expect(one({ file: '../../etc/l.woff2' })).toMatch(/a \.woff2, \.ttf or \.otf file beside the theme/);
    expect(one({ file: '/abs/l.woff2' })).toMatch(/beside the theme/);
    expect(one({ file: 'https://example.org/l.woff2' })).toMatch(/beside the theme/);
    // TrueType and OpenType too (0274, step 8; theme 1.6); WOFF, the first, not.
    expect(one({ file: 'l.ttf' })).toBeNull();
    expect(one({ file: 'fonts/l.otf' })).toBeNull();
    expect(one({ file: 'l.woff' })).toMatch(/beside the theme/);
    expect(one({ weight: 'bold' })).toMatch(/weight .* 100 to 900/);
    expect(one({ style: 'oblique' })).toMatch(/normal or italic/);
    expect(one({ src: 'url(x)' })).toMatch(/not "src"/);
    const many = Array.from({ length: 13 }, (_, i) => ({ family: 'Lit', file: `l${i}.woff2` }));
    expect(themeProblem({ label: 'X', fonts: { serif: 'Lit, serif' }, fontFiles: many })).toMatch(/at most 12/);
  });
});

describe('legibility (0212)', () => {
  it('lists every pair it compares, the app’s own all readable', () => {
    for (const scheme of ['light', 'dark'] as const) {
      const checks = legibility({ label: 'X' }, scheme);
      expect(checks).toHaveLength(34);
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

  it('asks more of the text on the page than on a tint (0558): 7:1 on the page, 4.5:1 on code', () => {
    const checks = legibility({ label: 'X', light: { text: '#6a6a6a' } }, 'light');
    const pair = (back: string) => checks.find((x) => x.fore === 'text' && x.back === back)!;
    expect(pair('bg')).toMatchObject({ least: 7, ok: false });
    expect(pair('code-bg')).toMatchObject({ least: 4.5, ok: true });
    expect(themeProblem({ label: 'X', light: { text: '#6a6a6a' } })).toMatch(/at least 7:1/);
  });
});

describe('sizes as factors (0196, step 13; theme 1.3)', () => {
  it('take a document’s headings, and the interface’s text, corners and spacing, each a factor of the app’s own', () => {
    const theme = { label: 'Roomy', sizes: { 'doc-headings': 0.5, 'ui-text': 1.2, radius: 0, density: 1.3 } };
    expect(themeProblem(theme)).toBeNull();
    expect(themeTokens(theme, 'light')).toEqual({ '--doc-headings': '0.5', '--ui-text': '1.2', '--radius': '0', '--density': '1.3' });
    // Within bounds where nothing is hidden or unreadable.
    expect(themeProblem({ label: 'X', sizes: { 'ui-text': 0.5 } })).toMatch(/"ui-text" is a number from 0\.85 to 1\.4, not 0\.5/);
    expect(themeProblem({ label: 'X', sizes: { density: 3 } })).toMatch(/"density" is a number from 0\.75 to 1\.4, not 3/);
  });

  it('show a document’s marks, or not (0274, step 7; theme 1.5): only "shown" or "hidden", and a theme may give that alone', () => {
    expect(themeProblem({ label: 'Marked', marks: 'shown' })).toBeNull();
    expect(themeProblem({ label: 'Plain', marks: 'hidden', light: { bg: '#ffffff' } })).toBeNull();
    expect(themeProblem({ label: 'X', marks: 'yes' })).toMatch(/its marks are "shown" or "hidden", not "yes"/);
    expect(themeProblem({ label: 'X', marks: true })).toMatch(/its marks are "shown" or "hidden"/);
    // Nothing of CSS: no token, the page's own rules draw them.
    expect(themeTokens({ label: 'Marked', marks: 'shown' }, 'light')).toEqual({});
  });

  it('give a document’s title and headings a font of their own (0274, step 8; theme 1.6), the text’s where not given; a font it brings may be theirs', () => {
    expect(themeProblem({ label: 'X', fonts: { title: "'Kuraa Face Inter', system-ui, sans-serif" } })).toBeNull();
    expect(themeTokens({ label: 'X', fonts: { title: 'Georgia, serif' } }, 'light')['--title']).toBe('Georgia, serif');
    // Not given, where the text's is: the text's (0567), its axes too, though Kuraa Default's title is Literata.
    expect(themeTokens({ label: 'X', fonts: { serif: 'Georgia, serif' } }, 'light')).toMatchObject({ '--title': 'var(--serif)', '--title-axes': 'var(--serif-axes)' });
    expect(themeFonts({ label: 'X', fonts: { serif: 'Georgia, serif' } }).title).toBe('var(--serif)');
    // Neither given: Kuraa Default's, no token.
    expect(themeTokens({ label: 'X', fonts: { mono: 'Menlo, monospace' } }, 'light')).not.toHaveProperty('--title');
    expect(themeFonts({ label: 'X' })).toEqual(DEFAULT_FONTS);
    // Nor may a theme write the page's var() itself: a list of fonts or nothing.
    expect(themeProblem({ label: 'X', fonts: { title: 'var(--serif)' } })).toMatch(/is a list of fonts by name/);
    // A font it brings, for its title alone: taken, loaded as the app's own name for it.
    const gothic = { label: 'G', fonts: { title: "'Fraktur', serif" }, fontFiles: [{ family: 'Fraktur', file: 'fonts/Fraktur.ttf' }] };
    expect(themeProblem(gothic)).toBeNull();
    expect(themeTokens(gothic, 'light')['--title']).toBe('"Kuraa Fraktur", serif');
  });

  it('scale every interface size of the page: none is written as a number outside a document’s own styles', () => {
    // dev/scripts/theme-scale.mjs --check: each text size, radius and inner spacing from the page's scale (`--fs-12`…).
    expect(() => execFileSync(process.execPath, [join(import.meta.dirname, '../../../dev/scripts/theme-scale.mjs'), '--check'], { stdio: 'pipe' })).not.toThrow();
    // Each token of the scale is its number times its factor.
    const css = readFileSync(join(import.meta.dirname, '../../../core/client/src/style.css'), 'utf8');
    expect(css).toContain('--fs-12: calc(12px * var(--ui-text));');
    expect(css).toContain('--r-6: calc(6px * var(--radius));');
    expect(css).toContain('--sp-8: calc(8px * var(--density));');
  });
});

describe('drafts (0559)', () => {
  const kept = { label: 'Night', dark: { bg: '#101010', muted: '#a0a0a0' }, sizes: { 'doc-text': 18 } };

  it('keep a theme as it is where it can be read', () => {
    expect(holdUnreadable(kept, null)).toEqual({ theme: kept, draft: null });
  });

  it('hold back a scheme that cannot be read, the version kept last’s in its place, the rest kept as changed', () => {
    const changed = { label: 'Night', dark: { bg: '#101010', muted: '#202020' }, light: { accent: '#225588' }, sizes: { 'doc-text': 20 } };
    const held = holdUnreadable(changed, kept)!;
    expect(held.draft).toEqual({ dark: { bg: '#101010', muted: '#202020' } });
    expect(held.theme).toEqual({ label: 'Night', dark: kept.dark, light: { accent: '#225588' }, sizes: { 'doc-text': 20 } });
    expect(themeProblem(held.theme)).toBeNull();
    // Given back to its editor as it was last changed.
    expect(withDraft(held.theme, held.draft)).toEqual(changed);
    // Kept none of that scheme before: the app's own in its place.
    expect(holdUnreadable(changed, null)!.theme.dark).toBeUndefined();
  });

  it('refuse a theme wrong in more than its colours being read', () => {
    expect(holdUnreadable({ label: '', dark: { muted: '#202020', bg: '#101010' } }, kept)).toBeNull();
    expect(holdUnreadable({ label: 'X', dark: { muted: 'grey' } } as never, kept)).toBeNull();
  });

  it('check a draft as colours alone', () => {
    expect(themeDraftProblem({ dark: { bg: '#101010', muted: '#202020' } })).toBeNull();
    expect(themeDraftProblem({})).toMatch(/a light, a dark, or both/);
    expect(themeDraftProblem({ dark: { bg: '#101010' }, fonts: {} })).toMatch(/a light, a dark, or both/);
    expect(themeDraftProblem({ dark: { nope: '#101010' } })).toMatch(/no colour "nope"/);
    expect(themeDraftProblem({ light: { bg: 'white' } })).toMatch(/is a colour/);
  });
});

describe('axes (0561, theme 1.11)', () => {
  it('takes a face’s own axes and a document’s weights, the page drawing each font with them', () => {
    const casual: Theme = { label: 'Casual', fonts: { serif: "'Kuraa Face Recursive', sans-serif", mono: "'Kuraa Face Recursive', monospace" }, axes: { serif: { CASL: 1, MONO: 0, wght: 380 }, mono: { MONO: 1 } } };
    expect(themeProblem(casual)).toBeNull();
    expect(themeTokens(casual, 'light')).toMatchObject({ '--serif-axes': '"CASL" 1, "MONO" 0', '--serif-weight': '380', '--mono-axes': '"MONO" 1' });
    expect(themeTokens(casual, 'light')).not.toHaveProperty('--mono-weight');
    // Axes alone are something a theme gives.
    expect(themeProblem({ label: 'Heavier', axes: { serif: { wght: 450 } } })).toBeNull();
  });

  it('draws a title in a face of its own as that face is, unless it sets axes for it; as the text where it follows the text', () => {
    expect(themeTokens({ label: 'X', fonts: { title: 'Georgia, serif' }, axes: { serif: { CASL: 1 } } }, 'light')['--title-axes']).toBe('normal');
    expect(themeTokens({ label: 'X', axes: { serif: { CASL: 1 } } }, 'light')).not.toHaveProperty('--title-axes');
    // Another face for the text, with no settings: that face's own, at 400, not Kuraa Default's Recursive settings (0567).
    expect(themeTokens({ label: 'X', fonts: { serif: 'Georgia, serif' } }, 'light')).toMatchObject({ '--serif-axes': 'normal', '--serif-weight': '400' });
    expect(themeTokens({ label: 'X', fonts: { mono: 'Menlo, monospace' } }, 'light')).not.toHaveProperty('--mono-axes');
    expect(themeTokens({ label: 'X', fonts: { title: 'Georgia, serif' }, axes: { title: { wght: 600 } } }, 'light')).toMatchObject({ '--title-axes': 'normal', '--title-weight': '600' });
  });

  it('refuses slant, italic, width and optical size, the interface’s weight, odd tags and values out of bounds', () => {
    for (const tag of ['slnt', 'ital', 'wdth', 'opsz']) expect(themeProblem({ label: 'X', axes: { serif: { [tag]: 1 } } }), tag).toMatch(/not an axis a theme may set/);
    expect(themeProblem({ label: 'X', axes: { font: { wght: 500 } } })).toMatch(/takes no weight/);
    expect(themeProblem({ label: 'X', axes: { font: { CASL: 0.5 } } })).toBeNull();
    expect(themeProblem({ label: 'X', axes: { serif: { 'CA"L': 1 } } })).toMatch(/not an axis/);
    expect(themeProblem({ label: 'X', axes: { serif: { wght: 1200 } } })).toMatch(/from 1 to 1000/);
    expect(themeProblem({ label: 'X', axes: { serif: { CASL: Number.NaN } } })).toMatch(/is a number/);
    expect(themeProblem({ label: 'X', axes: { body: { CASL: 1 } } })).toMatch(/not one of the page's fonts/);
    expect(themeProblem({ label: 'X', axes: { serif: Object.fromEntries('ABCDEFGHI'.split('').map((c) => [`${c}AAA`, 0])) } })).toMatch(/at most 8/);
  });
});
