// Kuraa's bundled faces (decision 0274): the files scripts/fonts.mjs wrote are all there, are fonts, and are the
// faces the page and Settings › You name.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BUNDLED_FONTS, DEFAULT_FONTS, fontNames, isWoff2 } from '@kuraa/feature-kit/theme';
import { FACES } from '../src/faces.js';

const DIR = join(import.meta.dirname, '../src/fonts');
const css = readFileSync(join(DIR, 'faces.css'), 'utf8');
const rules = [...css.matchAll(/@font-face \{([^}]*)\}/g)].map((m) => {
  const get = (name: string) => new RegExp(`${name}:\\s*([^;]+);`).exec(m[1]!)?.[1]?.trim() ?? '';
  return { family: get('font-family').replace(/'/g, ''), style: get('font-style'), weight: get('font-weight'), file: /url\('\.\/([^']+)'\)/.exec(m[1]!)?.[1] ?? '', range: get('unicode-range') };
});

describe('the bundled faces', () => {
  it('are WOFF2 files, each named by a rule, none left over', () => {
    const files = readdirSync(DIR).filter((f) => f.endsWith('.woff2')).sort();
    expect(rules.map((r) => r.file).sort()).toEqual(files);
    for (const f of files) expect(isWoff2(new Uint8Array(readFileSync(join(DIR, f))))).toBe(true);
  });

  it('give each face its four styles, each with its Latin part', () => {
    for (const family of BUNDLED_FONTS) {
      const styles = new Set(rules.filter((r) => r.family === family && r.file.endsWith('-latin.woff2')).map((r) => `${r.weight} ${r.style}`));
      expect([...styles].sort()).toEqual(['400 italic', '400 normal', '700 italic', '700 normal']);
    }
    expect(new Set(rules.map((r) => r.family))).toEqual(new Set(BUNDLED_FONTS));
  });

  it('carry their licence', () => {
    expect(readFileSync(join(DIR, 'LICENSE-Iosevka.md'), 'utf8')).toContain('SIL Open Font License');
  });

  it('are what the page draws a document and its code in, and what Settings › You offers', () => {
    expect(fontNames(DEFAULT_FONTS.serif)[0]).toBe('Kuraa Etoile');
    expect(fontNames(DEFAULT_FONTS.mono)[0]).toBe('Kuraa Mono');
    expect(FACES.map((f) => fontNames(f.stack)[0]).filter((f) => f!.startsWith('Kuraa'))).toEqual([...BUNDLED_FONTS]);
    // The default face's list is the page's own.
    expect(FACES.find((f) => f.id === 'etoile')!.stack).toBe(DEFAULT_FONTS.serif);
  });
});
