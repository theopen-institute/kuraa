// The theme editor's model (0202): every colour in one group, a draft made from a theme and back, and its file.
import { describe, expect, it } from 'vitest';
import { THEME_COLOURS, themeProblem, type Theme } from '@kuraa/feature-kit/theme';
import { GROUPS, draftOf, fileName, longHex, themeOf, themeText } from '../src/model.js';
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

  it('writes a document’s sizes it gives, within their bounds, and nothing for those left as Kuraa’s (0202, step 2)', () => {
    const draft = draftOf({ label: 'Large print', sizes: { 'doc-text': 21 } });
    expect(draft.sizes).toEqual({ 'doc-text': 21 });
    draft.sizes['doc-leading'] = 1.8;
    draft.sizes['doc-width'] = 500;
    expect(themeOf(draft)).toEqual({ label: 'Large print', sizes: { 'doc-text': 21, 'doc-leading': 1.8 } });
    expect(themeProblem(themeOf(draft))).toBeNull();
    expect(draftOf({ label: 'Odd', sizes: { 'doc-text': 99, radius: 3 } } as unknown as Theme).sizes).toEqual({});
  });

  it('saves a file Add a theme from a file… takes, named by the theme', () => {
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
