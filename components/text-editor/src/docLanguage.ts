// A document's language, for the page to draw it in (decision 0274, step 3): its header's `lang` where it gives one,
// else the language its words are in (franc, as search tells it: 0154), else unknown. Set as the editor's `lang`, so
// the engine hyphenates in it, its spell checker and its line breaking know it; and its direction, right to left for
// Arabic, Hebrew and the like, as the editor's `dir` (each block's own is `auto`, so a paragraph in another script
// runs its own way).
import type { DocumentType } from '@kuraa-writer/format-kit';

/** A language tag as BCP 47 has it (`en-GB`, `pt-BR`, `de`), canonical (`deu` is `de`); null where it is not one. */
export function languageTag(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    return Intl.getCanonicalLocales(value.trim().replace(/_/g, '-'))[0] ?? null;
  } catch {
    return null;
  }
}

/** Fewer letters than this are too few to tell a language by (search's, 0154). */
const DETECT_MIN = 40;
/** At most this much of a text is looked at. */
const DETECT_SAMPLE = 800;

let franc: typeof import('franc') | null = null;

/**
 * The language a text's words are in, as a tag (`de`, `zh`, `pl`); null where it cannot be told (too few words, or a
 * language franc does not know). Loads franc the first time it is asked.
 */
export async function detectLanguage(text: string): Promise<string | null> {
  const sample = text.slice(0, DETECT_SAMPLE);
  if (sample.replace(/[^\p{L}]/gu, '').length < DETECT_MIN) return null;
  franc ??= await import('franc');
  // Scots is told from English by few words, and short English is often taken for it.
  const code = franc.franc(sample, { minLength: DETECT_MIN, ignore: ['sco'] });
  return code === 'und' ? null : languageTag(code);
}

/** Languages written right to left, where the engine cannot say (Intl.Locale's text info is not everywhere yet). */
const RTL = new Set(['ar', 'arc', 'ckb', 'dv', 'fa', 'ha', 'he', 'khw', 'ks', 'ku', 'ps', 'sd', 'syr', 'ug', 'ur', 'yi']);

/** The direction a language is written in: rtl or ltr; null where the language is not known. */
export function directionOf(tag: string | null): 'ltr' | 'rtl' | null {
  if (!tag) return null;
  try {
    const locale = new Intl.Locale(tag) as Intl.Locale & { getTextInfo?: () => { direction?: string }; textInfo?: { direction?: string } };
    const direction = locale.getTextInfo?.().direction ?? locale.textInfo?.direction;
    if (direction === 'rtl' || direction === 'ltr') return direction;
    return RTL.has(locale.language) ? 'rtl' : 'ltr';
  } catch {
    return null;
  }
}

/** A text's language, once: its header's where it declares one, else its words', after its header; null where neither says. */
export async function languageOfText(type: DocumentType, text: string): Promise<string | null> {
  const declared = languageTag(type.header?.read(text)?.lang);
  if (declared) return declared;
  return detectLanguage(type.header?.body?.(text) ?? text);
}

/** A prose editor's attributes for a language: `lang` (empty where unknown, so nothing is hyphenated by another's rules) and `dir`. */
export const languageAttributes = (tag: string | null): { lang: string; dir: string } => ({ lang: tag ?? '', dir: directionOf(tag) ?? 'auto' });
