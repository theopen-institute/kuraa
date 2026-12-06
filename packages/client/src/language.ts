// The page's language (docs/decisions/0269-languages-as-components.md): chosen by each person in Settings › You, kept
// in this browser for them alone (0173), as themes are. They choose among the languages the host offers (Kuraa's own
// English, built in, and the packs its owner added) and packs of their own, added here from a file, which never leave
// this browser. Every pack is checked (languagePackProblem) before it is kept or used, and each message again as it is
// used (messageProblem): a translation that fails shows the English in its place.
//
// A language is installed as the page starts, before anything reads its words (startLanguage, from the shell's
// entry); choosing another loads the page again. The choice is kept with its packs as they were, so the page opens in
// it at once; the host's are brought up to date once it has said what it offers, for the next time the page opens.
import { browserStorage } from '@kuraa-writer/feature-kit/storage';
import { canonicalLocale, currentLanguage, LANGUAGE_LIMITS, languagePackProblem, SOURCE_LOCALE, useLanguage, type LanguagePack, type NamedLanguagePack } from '@kuraa-writer/feature-kit/language';

/** A language pack the host offers, without its messages (GET /api/languages). */
export interface OfferedLanguage {
  /** The component that brings it: `language-en` for Kuraa's own English. */
  id: string;
  locale: string;
  label: string;
  description?: string;
}

/** What the page needs of the host to choose a language: what it offers, and a pack of it. */
export interface LanguageSource {
  languages(): Promise<OfferedLanguage[]>;
  languagePack(id: string, locale: string): Promise<LanguagePack>;
}

/** The language chosen, and the packs it was made of when chosen (the person's own first, then the host's). */
interface LanguageChoice {
  locale: string;
  packs: LanguagePack[];
}

/** A language as Settings › You offers it: by its tag, the name a pack gives it, and whose packs make it. */
export interface LanguageOption {
  locale: string;
  label: string;
  description: string | null;
  /** Packs of the host's (its owner's components, or Kuraa's own). */
  host: OfferedLanguage[];
  /** Packs of this person's own, in this browser. */
  own: NamedLanguagePack[];
}

/** What went wrong, in words for the person, where a pack was not kept. */
export type Refused = { problem: string };

const CHOSEN_KEY = 'kuraa:language';
const OWN_KEY = 'kuraa:languages';
/** Kuraa's own English, which the page has in its code: never fetched. */
export const ENGLISH_ID = 'language-en';

/**
 * Where the choice and a person's own packs are kept: this browser's, for them (0173). On a shared computer, where
 * nothing is kept past the page, this tab's, until they sign out: the page must load again to show a language.
 */
const store = () => (browserStorage().shared ? browserStorage().tab : browserStorage().local);

const parse = (text: string | null): unknown => {
  try {
    return text === null ? null : (JSON.parse(text) as unknown);
  } catch {
    return null;
  }
};

/** The language chosen in this browser, or null for English. */
function chosen(): LanguageChoice | null {
  const v = parse(store().get(CHOSEN_KEY)) as LanguageChoice | null;
  const locale = canonicalLocale(v?.locale);
  if (!v || !locale || !Array.isArray(v.packs)) return null;
  return { locale, packs: v.packs.filter((p) => languagePackProblem(p) === null) };
}

/** The tag of the language chosen, or null for English. */
export function chosenLanguage(): string | null {
  return chosen()?.locale ?? null;
}

/**
 * The chosen language installed, for the whole page: its words, and the document's `lang` and `dir`. Called once, as
 * the page starts, before the app or any component reads a word.
 */
export function startLanguage(): void {
  const c = chosen();
  useLanguage(c?.locale ?? null, c?.packs ?? []);
  const { locale, direction } = currentLanguage();
  if (typeof document !== 'undefined') {
    document.documentElement.lang = locale;
    document.documentElement.dir = direction;
  }
}

/** The packs this person added in this browser, each checked again as it is read. */
export function ownLanguages(): NamedLanguagePack[] {
  const v = parse(store().get(OWN_KEY));
  if (!Array.isArray(v)) return [];
  return v.filter((l): l is NamedLanguagePack => !!l && typeof (l as NamedLanguagePack).id === 'string' && languagePackProblem((l as NamedLanguagePack).pack) === null);
}

/** A tag and those it falls back to, most particular first: `pt-BR`, `pt`. */
export function localeChain(locale: string): string[] {
  const out: string[] = [];
  const parts = locale.split('-');
  for (let n = parts.length; n > 0; n--) {
    const tag = canonicalLocale(parts.slice(0, n).join('-'));
    if (tag && !out.includes(tag)) out.push(tag);
  }
  return out;
}

/** Every language there is to choose, by tag: the host's and this person's own, English first. */
export function languageOptions(offered: readonly OfferedLanguage[], own: readonly NamedLanguagePack[] = ownLanguages()): LanguageOption[] {
  const by = new Map<string, LanguageOption>();
  const at = (locale: string, label: string, description: string | null) => {
    let o = by.get(locale);
    if (!o) by.set(locale, (o = { locale, label, description, host: [], own: [] }));
    return o;
  };
  // English is always there: Kuraa's own words, whatever the host says of it.
  at(SOURCE_LOCALE, 'English', null);
  for (const l of own) at(l.pack.locale, l.pack.label, l.pack.description ?? null).own.push(l);
  for (const l of offered) {
    const locale = canonicalLocale(l.locale);
    if (locale) at(locale, l.label, l.description ?? null).host.push(l);
  }
  const [english, ...rest] = [...by.values()];
  return [english!, ...rest.sort((a, b) => a.label.localeCompare(b.label))];
}

/**
 * The packs that make a language, in the order they are used: for each tag in its chain (`pt-BR`, then `pt`), the
 * person's own, then the host's. Kuraa's own English is not among them: the page has it in its code.
 */
async function packsFor(locale: string, source: LanguageSource): Promise<LanguagePack[]> {
  const offered = await source.languages().catch(() => [] as OfferedLanguage[]);
  const own = ownLanguages();
  const out: LanguagePack[] = [];
  for (const tag of localeChain(locale)) {
    out.push(...own.filter((l) => l.pack.locale === tag).map((l) => l.pack));
    for (const l of offered.filter((x) => canonicalLocale(x.locale) === tag && x.id !== ENGLISH_ID)) {
      try {
        const pack = await source.languagePack(l.id, l.locale);
        if (languagePackProblem(pack) === null && pack.locale === tag) out.push(pack);
      } catch {
        // Not had now: the rest make the language.
      }
    }
  }
  return out;
}

/** A language chosen (null: English), with its packs as they are now. The page must load again to show it. */
export async function chooseLanguage(locale: string | null, source: LanguageSource): Promise<void> {
  const tag = canonicalLocale(locale);
  const packs = tag ? await packsFor(tag, source) : [];
  // English with no pack to change it, or a language with none left: Kuraa's own words, as they are.
  if (!tag || !packs.length) store().remove(CHOSEN_KEY);
  else store().set(CHOSEN_KEY, JSON.stringify({ locale: tag, packs } satisfies LanguageChoice));
}

/**
 * The chosen language's packs brought up to date from the host, kept for the next time the page opens (this page
 * stays in the words it opened in): a pack the host changed, added or no longer offers.
 */
export async function refreshLanguage(source: LanguageSource): Promise<void> {
  const before = chosen();
  if (!before) return;
  const packs = await packsFor(before.locale, source);
  const now = chosen();
  // Another chosen meanwhile: that choice stands.
  if (!now || now.locale !== before.locale || JSON.stringify(now.packs) !== JSON.stringify(before.packs)) return;
  if (JSON.stringify(packs) !== JSON.stringify(now.packs)) store().set(CHOSEN_KEY, JSON.stringify({ locale: now.locale, packs }));
}

/** A pack added from a file, as one of this person's own, replacing one of theirs for the same language: else why not. */
export async function addOwnLanguageFile(file: Blob): Promise<NamedLanguagePack | Refused> {
  if (file.size > LANGUAGE_LIMITS.bytes) return { problem: `it is larger than a language pack may be (${LANGUAGE_LIMITS.bytes / 1e6} MB)` };
  let v: unknown;
  try {
    v = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer()));
  } catch {
    return { problem: 'it is not JSON' };
  }
  const problem = languagePackProblem(v);
  if (problem) return { problem };
  const pack = v as LanguagePack;
  const own = ownLanguages().filter((l) => l.pack.locale !== pack.locale);
  let n = own.length + 1;
  while (own.some((l) => l.id === `own-${n}`)) n++;
  const added = { id: `own-${n}`, pack };
  const all = JSON.stringify([...own, added]);
  store().set(OWN_KEY, all);
  // Kept only where the browser keeps what it is given (not past a full store, nor on a shared computer past the page).
  if (store().get(OWN_KEY) !== all) return { problem: 'this browser would not keep it (its storage is full)' };
  return added;
}

/** One of this person's own packs forgotten. */
export function removeOwnLanguage(id: string): void {
  store().set(OWN_KEY, JSON.stringify(ownLanguages().filter((l) => l.id !== id)));
}
