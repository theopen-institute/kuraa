import { describe, expect, it } from 'vitest';
import { pathForTitle, slugify } from '../src/filenames.js';

describe('filenames from titles', () => {
  it('lowercases, keeps accents, drops punctuation, and joins words with hyphens', () => {
    expect(slugify('Tidal energy: a study')).toBe('tidal-energy-a-study');
    expect(slugify('  Café São Paulo — Ünïcödé  ')).toBe('café-são-paulo-ünïcödé');
    expect(slugify('Straße & Ærø')).toBe('straße-and-ærø');
    expect(slugify("Don't panic!")).toBe('dont-panic');
    expect(slugify('R_markdown/notes v2.1')).toBe('r-markdown-notes-v2-1');
    expect(slugify('.hidden -option')).toBe('hidden-option');
  });

  it('keeps names short, cutting at a word', () => {
    const long = slugify('A remarkably long title about measuring tidal flows in several small harbours over a year');
    expect(long.length).toBeLessThanOrEqual(60);
    expect(long).toBe('a-remarkably-long-title-about-measuring-tidal-flows-in');
    expect(slugify('x'.repeat(80))).toHaveLength(60);
  });

  it('never makes a name Windows reserves, or an empty one', () => {
    expect(slugify('CON')).toBe('con-doc');
    expect(slugify('Com1')).toBe('com1-doc');
    expect(slugify('!!!')).toBe('untitled');
    expect(slugify('😀 🌊')).toBe('untitled');
  });

  it("keeps a title's own script (0946)", () => {
    expect(slugify('Война и мир')).toBe('война-и-мир');
    expect(slugify('Ελληνική ιστορία')).toBe('ελληνική-ιστορία');
    expect(slugify('中文标题')).toBe('中文标题');
    expect(slugify('東京の潮')).toBe('東京の潮');
    expect(slugify('ภาษาไทย')).toBe('ภาษาไทย');
    expect(slugify('हिन्दी भाषा')).toBe('हिन्दी-भाषा');
    expect(slugify('한국어 제목')).toBe('한국어-제목');
    expect(slugify('שלום עולם')).toBe('שלום-עולם');
    expect(slugify('Tiếng Việt')).toBe('tiếng-việt');
    expect(slugify('Ərəb əlifbası')).toBe('ərəb-əlifbası');
    // Put together as the host compares names (NFC), whatever form it was typed in; compatibility forms made plain.
    expect(slugify('Été'.normalize('NFD'))).toBe('été');
    expect(slugify('が'.normalize('NFD'))).toBe('が');
    expect(slugify('ｶﾞｷﾞ ﬁle')).toBe('ガギ-file');
    // Turkish İ lowercased without the dot it would leave on its i.
    expect(slugify('İstanbul’da 😀 notlar')).toBe('istanbulda-notlar');
    expect(pathForTitle('Война и мир', '.md', '', ['война-и-мир.md'])).toBe('война-и-мир-2.md');
  });

  it('keeps a name in another script within 120 bytes, cut at a word', () => {
    expect(slugify('中'.repeat(70))).toBe('中'.repeat(40));
    const russian = slugify('Привет '.repeat(20));
    expect(new TextEncoder().encode(russian).length).toBeLessThanOrEqual(120);
    expect(russian).toBe(Array(8).fill('привет').join('-'));
  });

  it('keeps a name a Latin title made before 0946 while the title gives it (TRANSITION, until 0.38)', () => {
    expect(pathForTitle('Été', '.md', '', ['ete.md'], 'ete.md')).toBe('ete.md');
    expect(pathForTitle('Été', '.md', 'notes/', ['notes/ete-2.md'], 'notes/ete-2.md')).toBe('notes/ete-2.md');
    expect(pathForTitle('Straße', '.md', '', ['strasse.md'], 'strasse.md')).toBe('strasse.md');
    expect(pathForTitle('Ərəb', '.md', '', ['ereb.md'], 'ereb.md')).toBe('ereb.md');
    // A new title names it anew; a new document takes the name of today.
    expect(pathForTitle('Étés', '.md', '', ['ete.md'], 'ete.md')).toBe('étés.md');
    expect(pathForTitle('Été', '.md', '', ['ete.md'])).toBe('été.md');
    // Another extension, or another folder, is not its name.
    expect(pathForTitle('Été', '.md', '', ['ete.Rmd'], 'ete.Rmd')).toBe('été.md');
  });

  it('numbers a name already used in the folder, whatever its extension or case', () => {
    const taken = ['notes/field-notes.md', 'notes/Field-Notes-2.Rmd', 'field-notes-3.md'];
    expect(pathForTitle('Field notes', '.md', 'notes/', taken)).toBe('notes/field-notes-3.md');
    expect(pathForTitle('Field notes', '.md', '', taken)).toBe('field-notes.md');
    // Renaming a file to its own name is no clash.
    expect(pathForTitle('Field notes', '.md', 'notes/', taken, 'notes/field-notes.md')).toBe('notes/field-notes.md');
  });
});
