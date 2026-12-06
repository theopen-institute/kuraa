// A document's language (decision 0274, step 3): its header's, else its words', else unknown; and its direction.
import { describe, expect, it } from 'vitest';
import type { DocumentType } from '@kuraa-writer/kernel';
import { detectLanguage, directionOf, languageAttributes, languageOfText, languageTag } from '../src/docLanguage.js';

/** A type whose header is a `lang:` line, as far as these need. */
const withHeader = {
  header: {
    read: (text: string) => ({ lang: /^lang: (.*)$/m.exec(text)?.[1] }),
    body: (text: string) => text.replace(/^lang: .*\n\n/, ''),
    write: (text: string) => text,
  },
} as unknown as DocumentType;

const GERMAN = 'Die Flut kam langsam über die Hafenmauer, und die Boote hoben sich mit ihr, eines nach dem anderen, bis der Abend kam.';
const FRENCH = 'La marée montait lentement par-dessus le mur du port, et les bateaux se soulevaient avec elle, un à un, jusqu’au soir.';

describe('a document’s language', () => {
  it('is a tag as BCP 47 has it: canonical, with its region; none for what is not one', () => {
    expect(languageTag('en-gb')).toBe('en-GB');
    expect(languageTag('pt_BR')).toBe('pt-BR');
    expect(languageTag('deu')).toBe('de');
    expect(languageTag('cmn')).toBe('zh');
    expect(languageTag('not a language')).toBeNull();
    expect(languageTag('')).toBeNull();
    expect(languageTag(7)).toBeNull();
  });

  it('runs right to left in Arabic, Hebrew, Persian and Urdu, left to right elsewhere; unknown where the language is', () => {
    for (const tag of ['ar', 'he', 'fa', 'ur', 'ar-EG']) expect(directionOf(tag), tag).toBe('rtl');
    for (const tag of ['en', 'de', 'zh', 'ja', 'ru']) expect(directionOf(tag), tag).toBe('ltr');
    expect(directionOf(null)).toBeNull();
    expect(languageAttributes(null)).toEqual({ lang: '', dir: 'auto' });
    expect(languageAttributes('he')).toEqual({ lang: 'he', dir: 'rtl' });
  });

  it('is told from its words, where there are enough of them', async () => {
    expect(await detectLanguage(GERMAN)).toBe('de');
    expect(await detectLanguage(FRENCH)).toBe('fr');
    expect(await detectLanguage('Too few words.')).toBeNull();
  });

  it('is its header’s where it declares one, whatever its words are in; else its words’, after the header', async () => {
    expect(await languageOfText(withHeader, `lang: de-CH\n\n${FRENCH}`)).toBe('de-CH');
    expect(await languageOfText(withHeader, `lang: none of these\n\n${FRENCH}`)).toBe('fr');
    expect(await languageOfText(withHeader, GERMAN)).toBe('de');
  });
});
