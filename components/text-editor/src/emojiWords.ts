// The words an emoji is found by, in the page's language (1131): the emoji picker's own data for it, and its own labels,
// where it has them, else English. All in the app, so it works offline, each fetched only as the picker opens in it.
import type { I18n } from 'emoji-picker-element/shared';
import english from 'emoji-picker-element-data/en/emojibase/data.json?url';

interface Words {
  data: () => Promise<{ default: string }>;
  labels?: () => Promise<{ default: I18n }>;
}

/** By the picker's own names for the languages (`zh`: written in simplified characters, `zh-hant` in traditional). */
const WORDS: { [language: string]: Words } = {
  bn: { data: () => import('emoji-picker-element-data/bn/cldr/data.json?url') },
  da: { data: () => import('emoji-picker-element-data/da/cldr/data.json?url') },
  de: { data: () => import('emoji-picker-element-data/de/cldr/data.json?url'), labels: () => import('emoji-picker-element/i18n/de') },
  es: { data: () => import('emoji-picker-element-data/es/cldr/data.json?url'), labels: () => import('emoji-picker-element/i18n/es') },
  et: { data: () => import('emoji-picker-element-data/et/cldr/data.json?url') },
  fi: { data: () => import('emoji-picker-element-data/fi/cldr/data.json?url') },
  fr: { data: () => import('emoji-picker-element-data/fr/emojibase/data.json?url'), labels: () => import('emoji-picker-element/i18n/fr') },
  hi: { data: () => import('emoji-picker-element-data/hi/cldr/data.json?url'), labels: () => import('emoji-picker-element/i18n/hi') },
  hu: { data: () => import('emoji-picker-element-data/hu/cldr/data.json?url'), labels: () => import('emoji-picker-element/i18n/hu') },
  it: { data: () => import('emoji-picker-element-data/it/cldr/data.json?url'), labels: () => import('emoji-picker-element/i18n/it') },
  ja: { data: () => import('emoji-picker-element-data/ja/emojibase/data.json?url'), labels: () => import('emoji-picker-element/i18n/ja') },
  ko: { data: () => import('emoji-picker-element-data/ko/cldr/data.json?url') },
  lt: { data: () => import('emoji-picker-element-data/lt/cldr/data.json?url') },
  ms: { data: () => import('emoji-picker-element-data/ms/cldr/data.json?url'), labels: () => import('emoji-picker-element/i18n/ms_MY') },
  nb: { data: () => import('emoji-picker-element-data/nb/cldr/data.json?url') },
  nl: { data: () => import('emoji-picker-element-data/nl/cldr/data.json?url'), labels: () => import('emoji-picker-element/i18n/nl') },
  pl: { data: () => import('emoji-picker-element-data/pl/cldr/data.json?url'), labels: () => import('emoji-picker-element/i18n/pl') },
  pt: { data: () => import('emoji-picker-element-data/pt/cldr/data.json?url'), labels: () => import('emoji-picker-element/i18n/pt_BR') },
  ru: { data: () => import('emoji-picker-element-data/ru/emojibase/data.json?url'), labels: () => import('emoji-picker-element/i18n/ru_RU') },
  sv: { data: () => import('emoji-picker-element-data/sv/emojibase/data.json?url') },
  th: { data: () => import('emoji-picker-element-data/th/cldr/data.json?url') },
  uk: { data: () => import('emoji-picker-element-data/uk/cldr/data.json?url') },
  vi: { data: () => import('emoji-picker-element-data/vi/cldr/data.json?url'), labels: () => import('emoji-picker-element/i18n/vi') },
  zh: { data: () => import('emoji-picker-element-data/zh/emojibase/data.json?url'), labels: () => import('emoji-picker-element/i18n/zh_CN') },
  'zh-hant': { data: () => import('emoji-picker-element-data/zh-hant/cldr/data.json?url') },
};

/** The language of those there are for the page's (`pt-BR`: `pt`); null for English, and for one there is none for. */
export function emojiLanguage(locale: string): string | null {
  const { language, script } = new Intl.Locale(locale).maximize();
  const own = language === 'zh' && script === 'Hant' ? 'zh-hant' : language === 'no' || language === 'nn' ? 'nb' : language;
  return own in WORDS ? own : null;
}

/** What the picker is made with for the page's language. */
export async function emojiWords(locale: string): Promise<{ locale: string; dataSource: string; i18n?: I18n }> {
  const language = emojiLanguage(locale);
  if (!language) return { locale: 'en', dataSource: english };
  const { data, labels } = WORDS[language]!;
  const [source, i18n] = await Promise.all([data(), labels?.()]);
  return { locale: language, dataSource: source.default, ...(i18n ? { i18n: i18n.default } : {}) };
}
