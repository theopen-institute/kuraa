// The theme editor's model (0212): every colour in one group, a draft made from a theme and back, and its file.
import { describe, expect, it } from 'vitest';
import { THEME_COLOURS, themeProblem, type Theme } from '@kuraa-writer/theme-kit';
import { GROUPS, draftOf, familiesOf, familyOf, fileName, fontFileFrom, fontFileOf, fontsToAdd, isFontName, longHex, splitFaces, themeOf, themeText, unicodeRangeOf, weightOf, withBroughtFirst, withoutFamily, type FontFacts } from '../src/model.js';
import { S } from '../src/strings.js';

describe('the theme editor', () => {
  it('groups every colour the page has, each once, and names each', () => {
    const grouped = GROUPS.flatMap((g) => g.colours);
    expect([...grouped].sort()).toEqual([...THEME_COLOURS].sort());
    expect(new Set(grouped).size).toBe(grouped.length);
    for (const c of THEME_COLOURS) expect(S.colours[c]).toBeTruthy();
  });

  it('makes the theme it started from again, untouched', () => {
    const sepia: Theme = { label: 'Sepia', description: 'Warm paper.', light: { bg: '#f4ecd8', text: '#3b2f1e' }, fonts: { serif: 'Literata, serif' } };
    expect(themeOf(draftOf(sepia))).toEqual(sepia);
    // A document's marks shown (0274, step 7), kept as the theme says; none where it says nothing.
    expect(themeOf(draftOf({ ...sepia, marks: 'shown' }))).toEqual({ ...sepia, marks: 'shown' });
    expect(draftOf(sepia).marks).toBe(false);
    // A title font (0274, step 8), kept as the theme says.
    expect(themeOf(draftOf({ ...sepia, fonts: { ...sepia.fonts, title: 'Inter, sans-serif' } })).fonts).toMatchObject({ title: 'Inter, sans-serif' });
    // A face's axes (0561), kept as the theme says; a font's left out where it sets none, and those it may not give.
    const casual: Theme = { ...sepia, axes: { serif: { CASL: 1, wght: 380 }, mono: { MONO: 1 } } };
    expect(themeOf(draftOf(casual))).toEqual(casual);
    expect(themeOf({ ...draftOf(sepia), axes: { serif: {}, mono: { slnt: -10 } } })).not.toHaveProperty('axes');
  });

  it('writes only what it gives: a scheme left as Kuraa’s, an empty description, a blank font are left out', () => {
    const draft = draftOf({ label: '  Mine ' });
    draft.dark.bg = '#101010';
    draft.fonts.mono = '   ';
    expect(themeOf(draft)).toEqual({ label: 'Mine', dark: { bg: '#101010' } });
  });

  it('leaves out what is not yet a colour or a font name, and keeps colours as written lower-case', () => {
    const draft = draftOf({ label: 'Half typed' });
    draft.light.bg = '#ABCDEF';
    draft.light.text = '#12';
    draft.fonts.serif = 'url(x)';
    expect(themeOf(draft)).toEqual({ label: 'Half typed', light: { bg: '#abcdef' } });
  });

  it('passes over what the page does not have, in a theme it starts from', () => {
    const draft = draftOf({ label: 'Odd', light: { bg: '#fff', nope: '#000' } } as unknown as Theme);
    expect(themeOf(draft)).toEqual({ label: 'Odd', light: { bg: '#fff' } });
  });

  it('writes a document’s sizes it gives, within their bounds, and nothing for those left as Kuraa’s (0212, step 2)', () => {
    const draft = draftOf({ label: 'Large print', sizes: { 'doc-text': 21 } });
    expect(draft.sizes).toEqual({ 'doc-text': 21 });
    draft.sizes['doc-leading'] = 1.8;
    draft.sizes['doc-measure'] = 500;
    expect(themeOf(draft)).toEqual({ label: 'Large print', sizes: { 'doc-text': 21, 'doc-leading': 1.8 } });
    expect(themeProblem(themeOf(draft))).toBeNull();
    expect(draftOf({ label: 'Odd', sizes: { 'doc-text': 99, radius: 3 } } as unknown as Theme).sizes).toEqual({});
  });

  it('reads a font file’s family, weight and style from its name, and puts it beside the theme (0212, step 3)', () => {
    expect(fontFileOf('Literata-SemiBoldItalic.woff2', [])).toEqual({ family: 'Literata', file: 'fonts/Literata-SemiBoldItalic.woff2', weight: '600', style: 'italic' });
    expect(fontFileOf('Literata-ExtraBold.woff2', [])).toMatchObject({ weight: '800' });
    expect(fontFileOf('Literata-Bold.woff2', [])).toMatchObject({ weight: '700' });
    expect(fontFileOf('Literata-VariableFont_opsz,wght.woff2', [])).toEqual({ family: 'Literata', file: 'fonts/Literata-VariableFont_opsz-wght.woff2', weight: '100 900' });
    expect(fontFileOf('Literata[opsz,wght].woff2', [])).toMatchObject({ family: 'Literata', weight: '100 900' });
    expect(fontFileOf('Fira_Code.woff2', [])).toMatchObject({ family: 'Fira Code', weight: '400' });
    expect(fontFileOf('KaTeX_Fraktur-Regular.woff2', ['fonts/KaTeX_Fraktur-Regular.woff2'])).toEqual({ family: 'KaTeX Fraktur', file: 'fonts/KaTeX_Fraktur-Regular-2.woff2', weight: '400' });
    // TrueType and OpenType (0274, step 8) kept as they are, under their own extension.
    expect(fontFileOf('Atkinson-BoldItalic.ttf', [])).toEqual({ family: 'Atkinson', file: 'fonts/Atkinson-BoldItalic.ttf', weight: '700', style: 'italic' });
    expect(fontFileOf('Garamond-Regular.OTF', ['fonts/Garamond-Regular.otf'])).toMatchObject({ family: 'Garamond', file: 'fonts/Garamond-Regular-2.otf' });
    // Whatever it is called, what the theme check takes.
    for (const name of ['Ünïcode Fönt-Light.woff2', '.hidden.woff2', '----.woff2', 'a b c.WOFF2']) {
      const f = fontFileOf(name, []);
      expect(themeProblem({ label: 'X', fonts: { serif: withBroughtFirst('serif', f.family, [f.family]) }, fontFiles: [f] })).toBeNull();
    }
  });

  it('puts a family it brings first in a document’s fonts, in place of the brought ones it began with (0407)', () => {
    expect(withBroughtFirst("'Iowan Old Style', serif", 'Literata', ['Literata'])).toBe("Literata, 'Iowan Old Style', serif");
    expect(withBroughtFirst('serif', 'Fira Code', ['Fira Code'])).toBe("'Fira Code', serif");
    expect(withBroughtFirst("'Fira Code', monospace", 'Fira Code', ['Fira Code'])).toBe("'Fira Code', monospace");
    expect(withBroughtFirst("'Fira Code', Literata, Georgia, serif", 'iA Writer Mono', ['Fira Code', 'Literata', 'iA Writer Mono'])).toBe("'iA Writer Mono', Georgia, serif");
    // Taken out of every list with its files; nothing left, Kuraa's own again.
    expect(withoutFamily("'iA Writer Mono', 'Kuraa Face Plex Mono', monospace", 'ia writer mono')).toBe("'Kuraa Face Plex Mono', monospace");
    expect(withoutFamily('Literata', 'Literata')).toBe('');
    const draft = draftOf({ label: 'Lit', fonts: { serif: 'Literata, serif' }, fontFiles: [{ family: 'Literata', file: 'fonts/l.woff2', unicodeRange: 'U+0-FF' }] });
    expect(themeOf(draft).fontFiles).toEqual([{ family: 'Literata', file: 'fonts/l.woff2', unicodeRange: 'U+0-FF' }]);
  });

  it('reads a font’s family, weight and characters as its file says them (0407)', () => {
    // The typographic family first; else the family, its maker's weight and style words taken off its end.
    expect(familyOf('Source Sans Pro Light', 'Source Sans Pro')).toBe('Source Sans Pro');
    expect(familyOf('Atkinson Hyperlegible Mono ExtraLight', null)).toBe('Atkinson Hyperlegible Mono');
    expect(familyOf('Literata Semi Bold Italic', undefined)).toBe('Literata');
    expect(familyOf('Bold', null)).toBe('Bold');
    expect(familyOf('iA Writer Mono S', null)).toBe('iA Writer Mono S');
    expect(familyOf('思源宋体', null)).toBeNull();
    expect(familyOf('Ünïcode_Fönt', null)).toBe('Unicode Font');
    // A weight class to the hundred; a variable font's range.
    expect(weightOf(400)).toBe('400');
    expect(weightOf(350)).toBe('400');
    expect(weightOf(1000)).toBe('900');
    expect(weightOf(undefined)).toBe('400');
    expect(weightOf(400, { min: 100, max: 900 })).toBe('100 900');
    expect(weightOf(400, { min: 250, max: 780 })).toBe('300 800');
    expect(weightOf(700, { min: 700, max: 700 })).toBe('700');
    // Characters as CSS has them, runs as ranges; none, or more than a theme takes, none said.
    expect(unicodeRangeOf([0x41, 0x20, 0x21, 0x22, 0x7e, 0x131, 0x41])).toBe('U+20-22, U+41, U+7E, U+131');
    expect(unicodeRangeOf([])).toBeNull();
    expect(unicodeRangeOf(Array.from({ length: 201 }, (_, i) => i * 2))).toBeNull();
    // From what it says of itself; its name read only where it says nothing.
    const facts: FontFacts = { family: 'iA Writer Mono', weight: '400', style: 'italic', variable: false, fixed: true, codePoints: [] };
    expect(fontFileFrom('ia-writer-mono-latin-400-italic.woff2', facts, [])).toEqual({ family: 'iA Writer Mono', file: 'fonts/ia-writer-mono-latin-400-italic.woff2', weight: '400', style: 'italic' });
    expect(fontFileFrom('Literata-Bold.ttf', null, [])).toEqual({ family: 'Literata', file: 'fonts/Literata-Bold.ttf', weight: '700' });
    expect(fontFileFrom('Literata-Bold.ttf', { ...facts, family: null }, [])).toMatchObject({ family: 'Literata' });
    expect(['a.woff2', 'b.TTF', 'c.otf'].every(isFontName)).toBe(true);
    expect(['._a.ttf', 'OFL.txt', 'a.ttc', 'a.woff'].some(isFontName)).toBe(false);
  });

  it('leaves out the static fonts a variable font chosen with them covers (0407)', () => {
    const font = (path: string, family: string, o: Partial<FontFacts> = {}) => ({ name: path.split('/').pop()!, path, facts: { family, weight: '400', style: 'normal' as const, variable: false, fixed: false, codePoints: [], ...o } });
    // Google Fonts' folder: the variable fonts, and static/ again, each optical size a family of its own.
    const roman = font('Literata/Literata-VariableFont_opsz,wght.ttf', 'Literata', { variable: true, weight: '200 900' });
    const italic = font('Literata/Literata-Italic-VariableFont_opsz,wght.ttf', 'Literata', { variable: true, weight: '200 900', style: 'italic' });
    const statics = [font('Literata/static/Literata_18pt-Bold.ttf', 'Literata 18pt', { weight: '700' }), font('Literata/static/Literata_72pt-Italic.ttf', 'Literata 72pt', { style: 'italic' })];
    expect(fontsToAdd([roman, ...statics, italic])).toEqual({ add: [roman, italic], again: [], covered: statics });
    // One family's static font beside its variable one, in no static folder: its style covered, another not.
    const bold = font('Bold.ttf', 'Literata', { weight: '700' });
    const otherItalic = font('Italic.ttf', 'Literata', { style: 'italic' });
    expect(fontsToAdd([roman, bold, otherItalic])).toEqual({ add: [roman, otherItalic], again: [], covered: [bold] });
    // No variable font: all of them, static folder or not; unreadable ones too (refused later, if not fonts).
    const unread = { name: 'x.ttf', path: 'static/x.ttf', facts: null };
    expect(fontsToAdd([...statics, unread])).toEqual({ add: [...statics, unread], again: [], covered: [] });
  });

  it('takes a font once where it comes in several formats, WOFF2 first (0407)', () => {
    const font = (path: string) => ({ name: path.split('/').pop()!, path, facts: null });
    // Fontsource's folder: each face as .woff2, .woff (not a font a theme takes, so never chosen) and .ttf.
    const [w400, t400, w700, t700] = [font('ia-writer-duo/static/ia-writer-duo-latin-400-normal.woff2'), font('ia-writer-duo/static/ia-writer-duo-latin-400-normal.ttf'), font('ia-writer-duo/static/ia-writer-duo-latin-700-normal.woff2'), font('ia-writer-duo/static/ia-writer-duo-latin-700-normal.ttf')];
    expect(fontsToAdd([t400, w400, t700, w700])).toEqual({ add: [w400, w700], again: [t400, t700], covered: [] });
    // OpenType over TrueType; one name in two folders is two fonts; files on their own by their names.
    const [otf, ttf, elsewhere] = [font('a/Lit-Bold.otf'), font('a/Lit-Bold.TTF'), font('b/Lit-Bold.ttf')];
    expect(fontsToAdd([ttf, otf, elsewhere])).toEqual({ add: [otf, elsewhere], again: [ttf], covered: [] });
    const [lone, loneToo] = [font('Lit.ttf'), font('Lit.woff2')].map((c) => ({ ...c, path: '' }));
    expect(fontsToAdd([lone!, loneToo!])).toEqual({ add: [loneToo], again: [lone], covered: [] });
  });

  it('shows the fonts it brings by family, each style once, and finds a face split into files (0407)', () => {
    const files = [
      { family: 'iA Writer Mono', file: 'fonts/a.woff2', style: 'italic' as const },
      { family: 'iA Writer Mono', file: 'fonts/b.woff2' },
      { family: 'Literata', file: 'fonts/l.woff2', weight: '200 900' },
      { family: 'ia writer mono', file: 'fonts/c.woff2', weight: '400' },
      { family: 'iA Writer Mono', file: 'fonts/d.woff2', weight: '700' },
    ];
    const families = familiesOf(files);
    expect(families.map((f) => [f.family, f.files.map((x) => x.n), f.styles])).toEqual([
      ['iA Writer Mono', [0, 1, 3, 4], [{ weight: '400', italic: false }, { weight: '400', italic: true }, { weight: '700', italic: false }]],
      ['Literata', [2], [{ weight: '200 900', italic: false }]],
    ]);
    expect(splitFaces(files)).toEqual([1, 3]);
  });

  it('saves a file New theme… takes, named by the theme', () => {
    const theme: Theme = { label: 'Café au lait!', light: { accent: '#6b4226' } };
    expect(fileName(theme)).toBe('cafe-au-lait.json');
    expect(fileName({ label: '★' })).toBe('theme.json');
    const text = themeText(theme);
    expect(JSON.parse(text)).toEqual(theme);
    expect(themeProblem(JSON.parse(text))).toBeNull();
  });

  it('writes #abc out in full, as a colour picker takes it', () => {
    expect(longHex('#AbC')).toBe('#aabbcc');
    expect(longHex('#A1B2C3')).toBe('#a1b2c3');
  });
});
