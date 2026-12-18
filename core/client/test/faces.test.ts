// Kuraa's bundled faces (decision 0274): the files dev/scripts/fonts.mjs wrote are all there, are fonts, and are the
// faces the page and the theme editor name; those whose licence reserves their name are as their
// makers made them.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BUNDLED_FACES, BUNDLED_FONTS, DEFAULT_FONTS, fontNames, isWoff2 } from '@kuraa-writer/theme-kit';

const DIR = join(import.meta.dirname, '../src/fonts');
const css = readFileSync(join(DIR, 'faces.css'), 'utf8');
const rules = [...css.matchAll(/@font-face \{([^}]*)\}/g)].map((m) => {
  const get = (name: string) => new RegExp(`${name}:\\s*([^;]+);`).exec(m[1]!)?.[1]?.trim() ?? '';
  return { family: get('font-family').replace(/'/g, ''), style: get('font-style'), weight: get('font-weight'), file: /url\('\.\/([^']+)'\)/.exec(m[1]!)?.[1] ?? '', range: get('unicode-range') };
});

/** Whether a rule's letters take in a code point: all of them where it gives no range. */
const covers = (range: string, cp: number) => !range || range.split(',').some((r) => {
  const [a, b] = r.trim().replace(/^U\+/i, '').split('-').map((x) => parseInt(x, 16));
  return b === undefined ? cp === a : cp >= a! && cp <= b!;
});
/** Whether a rule's weight, one or a range, takes in a weight. */
const weighs = (weight: string, w: number) => {
  const [a, b] = weight.split(/\s+/).map(Number);
  return b === undefined ? w === a : w >= a! && w <= b!;
};
const licence = (name: string) => readFileSync(join(DIR, `LICENSE-${name}.txt`), 'utf8');

describe('the bundled faces', () => {
  it('are WOFF2 files, each named by a rule, none left over', () => {
    const files = readdirSync(DIR).filter((f) => f.endsWith('.woff2')).sort();
    expect(rules.map((r) => r.file).sort()).toEqual(files);
    for (const f of files) expect(isWoff2(new Uint8Array(readFileSync(join(DIR, f))))).toBe(true);
  });

  it('give each face its four styles, regular and bold, upright and italic, each with the Latin alphabet', () => {
    expect(new Set(rules.map((r) => r.family))).toEqual(new Set(BUNDLED_FONTS));
    // Italic, or a slant that italics take (Recursive's `oblique 0deg 15deg`, 0561): a face with one rule for both.
    const styled = (rule: string, style: string) => rule === style || (/^oblique 0deg \d+deg$/.test(rule) && ['normal', 'italic'].includes(style));
    for (const family of BUNDLED_FONTS) {
      for (const style of ['normal', 'italic']) {
        for (const weight of [400, 700]) {
          const latin = rules.filter((r) => r.family === family && styled(r.style, style) && weighs(r.weight, weight) && covers(r.range, 0x41) && covers(r.range, 0x7a));
          expect(latin.length, `${family} ${weight} ${style}`).toBeGreaterThan(0);
        }
      }
    }
  });

  it('carry their licences; Plex and Source Serif, whose licences reserve their names, are their makers’ own files, unchanged', () => {
    expect(licence('Plex')).toContain('Reserved Font Name "Plex"');
    expect(licence('SourceSerif')).toContain('Reserved Font Name ‘Source’');
    for (const r of rules.filter((x) => x.family.includes(' Plex '))) expect(r.file).toMatch(/^IBMPlex(Mono|Serif|Sans)-(Regular|Italic|Bold|BoldItalic)-(Latin1|Latin2|Latin3|Greek|Cyrillic|Pi)\.woff2$/);
    expect(rules.filter((x) => x.family === 'Kuraa Face Source Serif').map((r) => r.file).sort()).toEqual(['SourceSerif4Variable-Italic.ttf.woff2', 'SourceSerif4Variable-Roman.ttf.woff2']);
    // The others, in Google's parts (from Fontsource) or their makers' own files (Drafting Mono), reserve none.
    for (const name of ['AtkinsonHyperlegibleMono', 'AtkinsonHyperlegibleNext', 'CourierPrime', 'Literata', 'CharisSIL', 'Newsreader', 'Inter', 'Recursive', 'DraftingMono', 'DMMono']) {
      expect(licence(name), name).toContain('SIL Open Font License');
      expect(licence(name), name).not.toMatch(/with Reserved Font Names?/i);
    }
  });

  it('are what the page draws a document and its code in, and what the theme editor offers', () => {
    // Kuraa Default's (0567): the interface in Inter, a document's text in Recursive, its title in Literata, its code in Plex Mono.
    expect(fontNames(DEFAULT_FONTS.font)[0]).toBe('Kuraa Face Inter');
    expect(fontNames(DEFAULT_FONTS.serif)[0]).toBe('Kuraa Face Recursive');
    expect(fontNames(DEFAULT_FONTS.title)[0]).toBe('Kuraa Face Literata');
    expect(fontNames(DEFAULT_FONTS.mono)[0]).toBe('Kuraa Face Plex Mono');
    expect([...new Set(BUNDLED_FACES.map((f) => fontNames(f.stack)[0]))]).toEqual([...BUNDLED_FONTS]);
    // One family under two names (0561): Recursive and Recursive Mono, told apart by their monospace axis.
    const recursive = BUNDLED_FACES.filter((f) => f.family === 'Kuraa Face Recursive');
    expect(recursive.map((f) => [f.id, f.kind, f.preset])).toEqual([['recursive-mono', 'mono', { MONO: 1 }], ['recursive', 'sans', { MONO: 0 }]]);
    // Each face's axes within what its files have: a weight within their range of weights.
    for (const f of BUNDLED_FACES) {
      const w = f.axes?.find((a) => a.tag === 'wght');
      if (w) for (const n of [w.least, w.most]) expect(rules.some((r) => r.family === f.family && weighs(r.weight, n)), `${f.label} ${n}`).toBe(true);
    }
    // The default faces' lists are the bundled faces' own (0558, 0567).
    expect(BUNDLED_FACES.find((f) => f.id === 'inter')!.stack).toBe(DEFAULT_FONTS.font);
    expect(BUNDLED_FACES.find((f) => f.id === 'recursive-mono')!.stack).toBe(DEFAULT_FONTS.serif);
    expect(BUNDLED_FACES.find((f) => f.id === 'literata')!.stack).toBe(DEFAULT_FONTS.title);
    expect(BUNDLED_FACES.find((f) => f.id === 'mono')!.stack).toBe(DEFAULT_FONTS.mono);
    // Ids, the theme editor's choices, each once.
    expect(new Set(BUNDLED_FACES.map((f) => f.id)).size).toBe(BUNDLED_FACES.length);
  });
});
