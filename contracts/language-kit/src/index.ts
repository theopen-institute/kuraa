// Languages (docs/decisions/0269-languages-as-components.md): the words of the app and its components, in the
// language each person chooses. Kuraa's own words are English, written where they are used (each component's
// `strings.ts`, as 0044 laid them out); a **language pack** gives them in another language, as data.
//
// - **Messages**: a component's words, by key, made with `messages(component, english)`: an object of the same shape
//   whose words are the chosen language's where a pack gives them, else the English. A plain string is text; a
//   message that takes values is `message(text, ...names)`, ICU MessageFormat (`{count, plural, one {# file} other
//   {# files}}`), called with its values in the order named. Code may still sit among them, untranslated.
// - **A language pack is data**: a locale, its name, and messages by component and key, checked before it is used
//   (`languagePackProblem`), nothing in it run. A translation must be plain text where the English is, and use the
//   same values as the English where it takes them; one that does not is not used, the English shown in its place
//   (`messageProblem`). Markup in a message is text, never drawn as markup.
// - **One language at a time, for the whole page**, installed as the page starts (`useLanguage`), before anything
//   reads its words: changing it is loading the page again.
//
//   { "locale": "fr", "label": "Français", "messages": { "words": { "panel": "Mots",
//     "footer": "Nombre de mots : {words, number} (aujourd’hui : {today, number, ::sign-except-zero})" } } }
import {
  isArgumentElement, isDateElement, isNumberElement, isPluralElement, isSelectElement, isTagElement, isTimeElement, type MessageFormatElement,
} from '@formatjs/icu-messageformat-parser';
import { IntlMessageFormat } from 'intl-messageformat';
import { FEATURE_ID } from '@kuraa-writer/kernel/points';
import { POINTS, versionParts } from './points.js';
/** The points this kit describes, each at its version (0403, 0434). */
export { POINTS, SERVED } from './points.js';
export { TRANSLATIONS } from './translate/index.js';

/** The language contract's version (0196): a manifest's `"contracts": { "language": "1.0" }`. */
export const LANGUAGE_API_VERSION = versionParts(POINTS['kuraa.language']).major;
export const LANGUAGE_API_MINOR = versionParts(POINTS['kuraa.language']).minor;

/** The section of a pack for the core's own words (the app's, not any component's). */
export const CORE_MESSAGES = 'core';

/** The language Kuraa's own words are written in, and every message falls back to. */
export const SOURCE_LOCALE = 'en';

/** What a pack may hold, at most. */
export const LANGUAGE_LIMITS = {
  /** The pack as JSON, in bytes. */
  bytes: 2_000_000,
  /** One message, in characters. */
  message: 4000,
  label: 60,
  description: 200,
} as const;

/**
 * A language pack: a language's name and messages for the components it covers.
 * @contributed what a translator writes (0434 §7: a new member a pack must give is optional, or a major)
 */
export interface LanguagePack {
  /** The language, as a BCP 47 tag: `fr`, `pt-BR`, `sr-Latn`. */
  locale: string;
  /** Its name, in itself: `Français`. */
  label: string;
  /** What it covers, or who made it, in a phrase. */
  description?: string;
  /** Which way its text runs; else as its script does (`rtl` for Arabic, Hebrew…). */
  direction?: 'ltr' | 'rtl';
  /** Messages by component (its id; `core` for the app's own), each by key (`panel`, `theme.legend`). */
  messages: { [component: string]: { [key: string]: string } };
}

/** A pack and where it is from: the id of the component that brought it, or the person's own. */
export interface NamedLanguagePack {
  id: string;
  pack: LanguagePack;
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
/** A pack's component, by its id: the kernel's pattern (1000 K10). */
const COMPONENT = FEATURE_ID;
const KEY = /^[A-Za-z0-9_-]{1,60}(\.[A-Za-z0-9_-]{1,60}){0,5}$/;
/** The patterns a pack's components and keys are named by, for the JSON Schema published for its authors (0344). */
export const LANGUAGE_PATTERNS = { component: COMPONENT, key: KEY } as const;

/** A BCP 47 tag in its usual form (`pt-br` → `pt-BR`), or null where it is not one. */
export function canonicalLocale(tag: unknown): string | null {
  if (typeof tag !== 'string' || !tag || tag.length > 35) return null;
  try {
    return Intl.getCanonicalLocales(tag)[0] ?? null;
  } catch {
    return null;
  }
}

/**
 * What is wrong with a language pack, in words, or null: a locale, a name, messages that are text by component and
 * key, nothing larger than a pack may be. Each message is checked against the English as it is used (messageProblem).
 */
export function languagePackProblem(v: unknown): string | null {
  if (!isObject(v)) return 'it is not a language pack (an object with a locale, a label and messages)';
  const locale = canonicalLocale(v.locale);
  if (!locale) return 'its "locale" is a language tag, such as "fr" or "pt-BR"';
  if (locale !== v.locale) return `its "locale" is written "${locale}"`;
  if (typeof v.label !== 'string' || !v.label.trim() || v.label.length > LANGUAGE_LIMITS.label) return `its "label" is the language’s name, in itself, up to ${LANGUAGE_LIMITS.label} characters`;
  if (v.description !== undefined && (typeof v.description !== 'string' || v.description.length > LANGUAGE_LIMITS.description)) return `its "description" is a phrase, up to ${LANGUAGE_LIMITS.description} characters`;
  if (v.direction !== undefined && v.direction !== 'ltr' && v.direction !== 'rtl') return 'its "direction" is "ltr" or "rtl"';
  if (!isObject(v.messages)) return 'its "messages" are an object, by component';
  for (const [component, keys] of Object.entries(v.messages)) {
    if (!COMPONENT.test(component)) return `its messages for "${component}": a component is named by its id`;
    if (!isObject(keys)) return `its messages for ${component} are an object, by key`;
    for (const [key, text] of Object.entries(keys)) {
      if (!KEY.test(key)) return `its message "${component}" › "${key}": a key is words of letters and digits, joined by dots`;
      if (typeof text !== 'string') return `its message ${component} › ${key} is not text`;
      if (text.length > LANGUAGE_LIMITS.message) return `its message ${component} › ${key} is longer than a message may be (${LANGUAGE_LIMITS.message} characters)`;
    }
  }
  if (new TextEncoder().encode(JSON.stringify(v)).byteLength > LANGUAGE_LIMITS.bytes) return `it is larger than a language pack may be (${LANGUAGE_LIMITS.bytes / 1e6} MB)`;
  return null;
}

const RTL = new Set(['ar', 'arc', 'ckb', 'dv', 'fa', 'he', 'ks', 'ku-Arab', 'pa-Arab', 'ps', 'sd', 'syr', 'ug', 'ur', 'yi']);

/** Which way a language's text runs: as its pack says, else as its script does. */
export function directionOf(locale: string, said?: 'ltr' | 'rtl'): 'ltr' | 'rtl' {
  if (said) return said;
  try {
    const l = new Intl.Locale(locale).maximize();
    if (l.script) return ['Arab', 'Hebr', 'Thaa', 'Syrc', 'Nkoo', 'Adlm', 'Rohg'].includes(l.script) ? 'rtl' : 'ltr';
  } catch {
    // Not a tag this engine knows: by its language alone.
  }
  return RTL.has(locale) || RTL.has(locale.split('-')[0]!) ? 'rtl' : 'ltr';
}

// ---------------------------------------------------------------------------------------------------------------
// Messages

const TEMPLATE = Symbol.for('kuraa.message');

/** A message that takes values: ICU MessageFormat text, and its values' names in the order a call gives them. */
export interface Template<A extends readonly string[] = readonly string[]> {
  readonly [TEMPLATE]: true;
  readonly text: string;
  readonly args: A;
}

/** A value a message takes. A boolean is chosen among by `select` (`{italic, select, true {…} other {…}}`). */
export type MessageValue = string | number | boolean | Date;

/**
 * A message that takes values: `message('{count, plural, one {# file} other {# files}}', 'count')`, called as
 * `S.files(3)`. Its text is ICU MessageFormat; its names are the values it is called with, in that order.
 */
export function message<const A extends readonly string[]>(text: string, ...args: A): Template<A> {
  return { [TEMPLATE]: true, text, args };
}

const isTemplate = (v: unknown): v is Template => isObject(v) && (v as { [TEMPLATE]?: unknown })[TEMPLATE] === true;

/** A table of messages as it is used: each plain string a string, each template a function of its values. */
export type Messages<T> = {
  readonly [K in keyof T]: T[K] extends string
    ? string
    : T[K] extends Template<infer A>
      ? (...values: { [I in keyof A]: MessageValue }) => string
      : T[K] extends (...a: never[]) => unknown
        ? T[K]
        : T[K] extends readonly unknown[]
          ? T[K]
          : T[K] extends object
            ? Messages<T[K]>
            : T[K];
};

/** The values a message names (its arguments, in every branch), from its parsed form; a tag's insides are text here (ignoreTag). */
function valuesNamed(ast: MessageFormatElement[], into = new Set<string>()): Set<string> {
  for (const el of ast) {
    if (isArgumentElement(el) || isNumberElement(el) || isDateElement(el) || isTimeElement(el)) into.add(el.value);
    else if (isSelectElement(el) || isPluralElement(el)) {
      into.add(el.value);
      for (const o of Object.values(el.options)) valuesNamed(o.value, into);
    } else if (isTagElement(el)) valuesNamed(el.children, into);
  }
  return into;
}

const compile = (text: string, locale: string) => new IntlMessageFormat(text, locale, undefined, { ignoreTag: true });

/**
 * What is wrong with a translation of a message, or null. A plain message's translation is plain text (not empty
 * where the English is not); a template's is ICU MessageFormat that parses, and names exactly the values the English
 * names: none dropped (a "Delete {name}?" must still say which), none it is not given.
 */
export function messageProblem(english: string | Template, translation: string, locale: string): string | null {
  if (typeof translation !== 'string') return 'it is not text';
  if (!translation.trim() && (typeof english === 'string' ? english : english.text).trim()) return 'it is empty';
  if (typeof english === 'string') return null;
  let named: Set<string>;
  try {
    named = valuesNamed(compile(translation, locale).getAst());
  } catch (e) {
    return `it is not a message that can be read (${(e as Error).message})`;
  }
  const wanted = new Set(english.args);
  const extra = [...named].filter((n) => !wanted.has(n));
  if (extra.length) return `it names ${extra.map((n) => `{${n}}`).join(', ')}, which it is not given`;
  const englishNamed = valuesNamed(compile(english.text, SOURCE_LOCALE).getAst());
  const dropped = [...englishNamed].filter((n) => !named.has(n));
  if (dropped.length) return `it leaves out ${dropped.map((n) => `{${n}}`).join(', ')}`;
  return null;
}

/** A translation not used, and why: the English is shown in its place. */
export interface RefusedMessage {
  component: string;
  key: string;
  problem: string;
}

/** The language in use, for the whole page: every module and component reads its words from here. */
interface Installed {
  locale: string;
  direction: 'ltr' | 'rtl';
  /** By component, by key: the first pack's that gives it. */
  messages: Map<string, Map<string, string>>;
}

/** What every table registered says in English, by component and key: what packs are checked against. */
type Sources = Map<string, Map<string, string | Template>>;

interface Registry {
  installed: Installed;
  sources: Sources;
  /** Translations checked, by component and key: the text to use, or why not. */
  checked: Map<string, { use: string } | { problem: string }>;
  compiled: Map<string, IntlMessageFormat>;
}

// One registry for the page, however many copies of this module components bring with them.
const REGISTRY = Symbol.for('kuraa.language');
const english = (): Installed => ({ locale: SOURCE_LOCALE, direction: 'ltr', messages: new Map() });
function registry(): Registry {
  const g = globalThis as { [REGISTRY]?: Registry };
  return (g[REGISTRY] ??= { installed: english(), sources: new Map(), checked: new Map(), compiled: new Map() });
}

/**
 * The language the page shows, from now: the packs for it, the first giving a message used (a person's own before a
 * host's; a regional pack before its language's: `pt-BR`'s, then `pt`'s); null, or none, English alone. Each pack is
 * checked first; one that fails is left out. Called as the page starts, before anything reads its words.
 */
export function useLanguage(locale: string | null, packs: readonly LanguagePack[] = []): void {
  const r = registry();
  const tag = canonicalLocale(locale) ?? SOURCE_LOCALE;
  const usable = packs.filter((p) => languagePackProblem(p) === null);
  const messages = new Map<string, Map<string, string>>();
  for (const p of usable) {
    for (const [component, keys] of Object.entries(p.messages)) {
      let of = messages.get(component);
      if (!of) messages.set(component, (of = new Map()));
      for (const [key, text] of Object.entries(keys)) if (!of.has(key)) of.set(key, text);
    }
  }
  const said = usable.find((p) => p.locale === tag)?.direction;
  r.installed = { locale: tag, direction: directionOf(tag, said), messages };
  r.checked.clear();
  r.compiled.clear();
}

/** The language the page shows: its tag and which way its text runs. */
export function currentLanguage(): { locale: string; direction: 'ltr' | 'rtl' } {
  const { locale, direction } = registry().installed;
  return { locale, direction };
}

const at = (component: string, key: string) => `${component}\u0000${key}`;

/** The translation to use for a message, checked once; null where there is none, or it is not used. */
function translated(component: string, key: string, source: string | Template): string | null {
  const r = registry();
  const text = r.installed.messages.get(component)?.get(key);
  if (text === undefined) return null;
  const id = at(component, key);
  let c = r.checked.get(id);
  if (!c) {
    const problem = messageProblem(source, text, r.installed.locale);
    r.checked.set(id, (c = problem ? { problem } : { use: text }));
  }
  return 'use' in c ? c.use : null;
}

function format(component: string, key: string, t: Template, values: readonly MessageValue[]): string {
  const r = registry();
  const named: Record<string, MessageValue> = {};
  t.args.forEach((n, i) => (named[n] = values[i]!));
  const use = translated(component, key, t);
  const tries: [string, string][] = use === null ? [[t.text, SOURCE_LOCALE]] : [[use, r.installed.locale], [t.text, SOURCE_LOCALE]];
  for (const [text, locale] of tries) {
    const id = `${locale}\u0000${text}`;
    try {
      let f = r.compiled.get(id);
      if (!f) r.compiled.set(id, (f = compile(text, locale)));
      return String(f.format(named));
    } catch {
      // Not formatted with these values: the next (the English), else the text as written.
    }
  }
  return t.text;
}

/** Each message of a table by its key (`theme.legend`), under `prefix`. */
function walk(table: object, prefix: string, each: (key: string, v: string | Template) => void): void {
  for (const [k, v] of Object.entries(table)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string' || isTemplate(v)) each(key, v);
    else if (isObject(v)) walk(v, key, each);
  }
}

function build(component: string, table: object, prefix: string): object {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(table)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'string') Object.defineProperty(out, k, { enumerable: true, get: () => translated(component, key, v) ?? v });
    else if (isTemplate(v)) out[k] = (...values: MessageValue[]) => format(component, key, v, values);
    else if (isObject(v)) out[k] = build(component, v, key);
    // Code, or a list: as it is, untranslated.
    else out[k] = v;
  }
  return out;
}

/**
 * A component's messages, in English, as it uses them: the same shape, each string the chosen language's where a pack
 * gives it (else this English), each `message()` a function of its values. `under`: a part of a component's table
 * (`core`'s `theme`), its keys under that name (`theme.legend`). Registered, so a pack can be checked against it and
 * English written out as a pack (`sourcePack`).
 */
export function messages<T extends object>(component: string, english: T, under = ''): Messages<T> {
  const r = registry();
  let of = r.sources.get(component);
  if (!of) r.sources.set(component, (of = new Map()));
  const into = of;
  walk(english, under, (key, v) => into.set(key, v));
  return build(component, english, under) as Messages<T>;
}

/**
 * Every translation the language in use gives that is not used, and why, among the messages registered so far: what
 * Settings shows beside the language, so a translator can see what to mend.
 */
export function refusedMessages(): RefusedMessage[] {
  const r = registry();
  const out: RefusedMessage[] = [];
  for (const [component, keys] of r.sources) {
    for (const [key, source] of keys) {
      const text = r.installed.messages.get(component)?.get(key);
      if (text === undefined) continue;
      const problem = messageProblem(source, text, r.installed.locale);
      if (problem) out.push({ component, key, problem });
    }
  }
  return out;
}

/** How much of what is registered so far the language in use gives, and how much there is. */
export function coverage(): { translated: number; total: number } {
  const r = registry();
  let translatedCount = 0;
  let total = 0;
  for (const [component, keys] of r.sources) {
    for (const [key, source] of keys) {
      total++;
      if (translated(component, key, source) !== null) translatedCount++;
    }
  }
  return { translated: translatedCount, total };
}

/**
 * The English of every message registered, as a language pack (`locale: 'en'`): what Kuraa's own English language
 * component is made from, and what a translator starts from. Keys in order, so the file changes only where words do.
 */
export function sourcePack(only?: (component: string) => boolean): LanguagePack {
  const out: LanguagePack['messages'] = {};
  for (const component of [...registry().sources.keys()].sort()) {
    if (only && !only(component)) continue;
    const keys = registry().sources.get(component)!;
    out[component] = Object.fromEntries([...keys.keys()].sort().map((k) => {
      const v = keys.get(k)!;
      return [k, typeof v === 'string' ? v : v.text];
    }));
  }
  return { locale: SOURCE_LOCALE, label: 'English', messages: out };
}
