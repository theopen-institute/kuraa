// Smart punctuation (decision 0274, step 4): quotation marks by the document's language („…“, « … », 「…」, “…”),
// apostrophes, dashes (-- an en dash, --- an em dash) and the ellipsis, as they are typed, and written into the file as
// those characters (the owner: "show curly characters as typed"). Undo, or Backspace, straight after one gives back
// what was typed. Never in code, nor in Markdown being typed that is not yet text: a link's address, an attribute, a
// tag, inline code or math not yet closed. Each person's setting, on unless they turn it off (Settings › You), kept in
// this browser.
import { InputRule, inputRules, undoInputRule } from 'prosemirror-inputrules';
import { keymap } from 'prosemirror-keymap';
import type { Command, EditorState, Plugin } from 'prosemirror-state';
import { browserStorage } from '@kuraa/feature-kit/storage';

/** A language's quotation marks: its own, and those for a quotation within one. */
export interface Quotes {
  open: string;
  close: string;
  innerOpen: string;
  innerClose: string;
}

const q = (open: string, close: string, innerOpen: string, innerClose: string): Quotes => ({ open, close, innerOpen, innerClose });
const ENGLISH = q('“', '”', '‘', '’');
const GERMAN = q('„', '“', '‚', '‘');
const POLISH = q('„', '”', '«', '»');
const GUILLEMETS = q('«', '»', '“', '”');
const SWISS = q('«', '»', '‹', '›');
const RUSSIAN = q('«', '»', '„', '“');
const NORDIC = q('”', '”', '’', '’');
const CORNER = q('「', '」', '『', '』');
// French sets its guillemets off from their words by a narrow no-break space, which stays with them at a line's end.
const FRENCH = q('«\u202F', '\u202F»', '“', '”');

/**
 * Quotation marks by language, as Unicode's CLDR gives them (its `delimiters`), a few where usage differs from it
 * (Arabic and Persian, «…»). A tag's region where it changes them (de-CH, pt-PT, zh-TW), else its language's.
 */
const QUOTES: Record<string, Quotes> = {
  en: ENGLISH, nl: ENGLISH, pt: ENGLISH, tr: ENGLISH, zh: ENGLISH, ko: ENGLISH, da: ENGLISH, ga: ENGLISH, cy: ENGLISH,
  id: ENGLISH, ms: ENGLISH, vi: ENGLISH, hi: ENGLISH, th: ENGLISH, eo: ENGLISH, lv: ENGLISH,
  de: GERMAN, cs: GERMAN, sk: GERMAN, sl: GERMAN, bg: GERMAN, lt: GERMAN, et: GERMAN, is: GERMAN, ka: GERMAN,
  pl: POLISH, hu: q('„', '”', '»', '«'), ro: POLISH, hr: q('„', '”', '‘', '’'), sr: q('„', '”', '‘', '’'), bs: q('„', '”', '‘', '’'),
  fr: FRENCH, es: GUILLEMETS, it: GUILLEMETS, ca: GUILLEMETS, gl: GUILLEMETS, eu: GUILLEMETS, el: GUILLEMETS,
  ar: GUILLEMETS, fa: GUILLEMETS, ur: GUILLEMETS, hy: GUILLEMETS,
  ru: RUSSIAN, uk: RUSSIAN, be: RUSSIAN, kk: RUSSIAN,
  nb: q('«', '»', '‘', '’'), nn: q('«', '»', '‘', '’'), no: q('«', '»', '‘', '’'),
  sv: NORDIC, fi: NORDIC, he: q('”', '”', '’', '’'),
  ja: CORNER,
  'de-CH': SWISS, 'de-LI': SWISS, 'fr-CH': SWISS, 'it-CH': SWISS, 'pt-PT': GUILLEMETS, 'zh-TW': CORNER, 'zh-HK': CORNER, 'zh-Hant': CORNER,
};

/** The quotation marks for a document in this language (a BCP 47 tag); English's where it is unknown or not listed. */
export function quotesFor(tag: string | null): Quotes {
  if (!tag) return ENGLISH;
  let locale: Intl.Locale;
  try {
    locale = new Intl.Locale(tag);
  } catch {
    return ENGLISH;
  }
  const { language, region, script } = locale;
  return (region ? QUOTES[`${language}-${region}`] : undefined) ?? (script ? QUOTES[`${language}-${script}`] : undefined) ?? QUOTES[language] ?? ENGLISH;
}

const APOSTROPHE = '’';
/**
 * Whether a quotation mark typed after `before` opens one: at a paragraph's start, after a space, a bracket, a dash
 * or a slash, or after one of the language's opening marks that is not also its closing one (Swedish's ” is both).
 */
function opensAfter(before: string, quotes: Quotes): boolean {
  const ch = before.slice(-1);
  if (ch === '' || /[\s([{<\u2014\u2013/-]/.test(ch)) return true;
  // Chinese, Japanese and Korean set no space before a quotation: one opens unless one is open.
  if (/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u3000-\u303f\uff00-\uffef]/u.test(ch)) {
    return count(before, quotes.open.trim()) <= count(before, quotes.close.trim());
  }
  const closers = [quotes.close.trim(), quotes.innerClose];
  return [quotes.open.trim(), quotes.innerOpen].some((mark) => mark === ch && !closers.includes(mark));
}

/**
 * Whether the text before the cursor is Markdown still being typed, not yet text: inline code or math not closed, an
 * attribute (`{width="50%"}`), a tag, a link's address, or a web address. Nothing in it is made smart.
 */
export function inMarkup(before: string): boolean {
  if ((before.match(/`/g)?.length ?? 0) % 2) return true;
  if (/\$[^\s$\d][^$]*$/.test(before)) return true;
  if (before.lastIndexOf('{') > before.lastIndexOf('}')) return true;
  if (/<[A-Za-z!/][^>]*$/.test(before)) return true;
  if (/\]\([^)]*$/.test(before)) return true;
  const word = /\S*$/.exec(before)![0];
  return word.includes('://') || /^(?:www\.|mailto:)/i.test(word);
}

/** How many times a mark appears in a text. */
const count = (text: string, mark: string) => (mark ? text.split(mark).length - 1 : 0);

/** What a quotation mark typed after `before` becomes, in a document with these quotes. */
export function quoteFor(typed: '"' | "'", before: string, quotes: Quotes): string {
  const opening = opensAfter(before, quotes);
  if (typed === '"') return opening ? quotes.open : quotes.close;
  if (opening) return quotes.innerOpen;
  // After a letter, an apostrophe (it’s, geht’s), unless it closes an inner quotation still open, where the language
  // closes one with another mark than its apostrophe (German's ‚…‘).
  if (quotes.innerClose !== APOSTROPHE && count(before, quotes.innerOpen) > count(before, quotes.innerClose)) return quotes.innerClose;
  return APOSTROPHE;
}

const KEY = 'kuraa:smart-punctuation';

/** Whether smart punctuation is on for this person in this browser: on unless they turned it off. */
export function smartPunctuationOn(): boolean {
  return browserStorage().local.get(KEY) !== 'off';
}

/** Turn it on or off, for this person in this browser; editors open take it at the next character typed. */
export function keepSmartPunctuation(on: boolean): void {
  if (on) browserStorage().local.remove(KEY);
  else browserStorage().local.set(KEY, 'off');
}

export interface SmartPunctuationOptions {
  /** The document's language as the editor has it (0274, step 3), or null where it is unknown. */
  language: () => string | null;
  /** Whether it is on, asked at each character typed. */
  on?: () => boolean;
}

/**
 * The editor's smart punctuation: its typing rules, and Undo straight after one giving back what was typed (Backspace
 * does so through the format's own keys, where it binds undoInputRule).
 */
export function smartPunctuation({ language, on = smartPunctuationOn }: SmartPunctuationOptions): Plugin[] {
  /** The textblock's text before a rule's match, and whether it may apply there. */
  const textBefore = (state: EditorState, start: number) => {
    const $start = state.doc.resolve(start);
    return $start.parent.textBetween(0, $start.parentOffset, null, '￼');
  };
  const allowed = (before: string) => on() && !inMarkup(before);
  /** Dashes after words: not where a paragraph starts, nor in a table's rule (`|---|`, `:--`, `+--`). */
  const dashes = (before: string) => !!before.trim() && !/[|:+]\s*$/.test(before);
  const rule = (match: RegExp, make: (before: string) => string | null) =>
    new InputRule(match, (state, _match, start, end) => {
      const before = textBefore(state, start);
      if (!allowed(before)) return null;
      const text = make(before);
      return text === null ? null : state.tr.insertText(text, start, end);
    }, { inCodeMark: false });

  const rules = [
    rule(/"$/, (before) => quoteFor('"', before, quotesFor(language()))),
    rule(/'$/, (before) => quoteFor("'", before, quotesFor(language()))),
    // Two hyphens an en dash, a third (the en dash and one more) an em dash; never where a paragraph starts, where
    // three are Markdown's line across the page, nor in a table's rule.
    rule(/--$/, (before) => (dashes(before) ? '–' : null)),
    rule(/–-$/, (before) => (dashes(before) ? '—' : null)),
    rule(/\.\.\.$/, (before) => (before.endsWith('.') ? null : '…')),
  ];
  const plugin = inputRules({ rules });
  /** Undo, straight after a rule: what was typed back; otherwise the editor's undo, as ever. */
  const undoRule: Command = (state, dispatch) => !!plugin.getState(state) && undoInputRule(state, dispatch);
  return [plugin, keymap({ 'Mod-z': undoRule })];
}
