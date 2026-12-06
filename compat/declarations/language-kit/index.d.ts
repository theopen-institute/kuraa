/** language-kit's points, by id. */
declare const POINTS: Readonly<{
    readonly 'kuraa.language': "1.0";
}>;
/**
 * The older majors of language-kit's points still served (0434 §2), each at its last minor (`{ 'shell.tabs': ['1.3'] }`), each
 * through its translations (src/translate/): none yet. A point's new major keeps its old declarations beside the new
 * (`SHELL_TABS` and `SHELL_TABS_2`), names the old major's last minor here, and ships its translation in the same merge.
 */
declare const SERVED: Readonly<{}>;

/** Every step of language-kit's translations. */
declare const TRANSLATIONS: readonly {
    readonly point: string;
    readonly from: number;
    readonly given?: (newer: never) => unknown;
    readonly contributed?: (older: never) => unknown;
}[];

/** The points this kit describes, each at its version (0403, 0434). */

/** The language contract's version (0196): a manifest's `"contracts": { "language": "1.0" }`. */
declare const LANGUAGE_API_VERSION: number;
declare const LANGUAGE_API_MINOR: number;
/** The section of a pack for the core's own words (the app's, not any component's). */
declare const CORE_MESSAGES = "core";
/** The language Kuraa's own words are written in, and every message falls back to. */
declare const SOURCE_LOCALE = "en";
/** What a pack may hold, at most. */
declare const LANGUAGE_LIMITS: {
    /** The pack as JSON, in bytes. */
    readonly bytes: 2000000;
    /** One message, in characters. */
    readonly message: 4000;
    readonly label: 60;
    readonly description: 200;
};
/**
 * A language pack: a language's name and messages for the components it covers.
 * @contributed what a translator writes (0434 §7: a new member a pack must give is optional, or a major)
 */
interface LanguagePack {
    /** The language, as a BCP 47 tag: `fr`, `pt-BR`, `sr-Latn`. */
    locale: string;
    /** Its name, in itself: `Français`. */
    label: string;
    /** What it covers, or who made it, in a phrase. */
    description?: string;
    /** Which way its text runs; else as its script does (`rtl` for Arabic, Hebrew…). */
    direction?: 'ltr' | 'rtl';
    /** Messages by component (its id; `core` for the app's own), each by key (`panel`, `theme.legend`). */
    messages: {
        [component: string]: {
            [key: string]: string;
        };
    };
}
/** A pack and where it is from: the id of the component that brought it, or the person's own. */
interface NamedLanguagePack {
    id: string;
    pack: LanguagePack;
}
/** The patterns a pack's components and keys are named by, for the JSON Schema published for its authors (0344). */
declare const LANGUAGE_PATTERNS: {
    readonly component: RegExp;
    readonly key: RegExp;
};
/** A BCP 47 tag in its usual form (`pt-br` → `pt-BR`), or null where it is not one. */
declare function canonicalLocale(tag: unknown): string | null;
/**
 * What is wrong with a language pack, in words, or null: a locale, a name, messages that are text by component and
 * key, nothing larger than a pack may be. Each message is checked against the English as it is used (messageProblem).
 */
declare function languagePackProblem(v: unknown): string | null;
/** Which way a language's text runs: as its pack says, else as its script does. */
declare function directionOf(locale: string, said?: 'ltr' | 'rtl'): 'ltr' | 'rtl';
declare const TEMPLATE: unique symbol;
/** A message that takes values: ICU MessageFormat text, and its values' names in the order a call gives them. */
interface Template<A extends readonly string[] = readonly string[]> {
    readonly [TEMPLATE]: true;
    readonly text: string;
    readonly args: A;
}
/** A value a message takes. A boolean is chosen among by `select` (`{italic, select, true {…} other {…}}`). */
type MessageValue = string | number | boolean | Date;
/**
 * A message that takes values: `message('{count, plural, one {# file} other {# files}}', 'count')`, called as
 * `S.files(3)`. Its text is ICU MessageFormat; its names are the values it is called with, in that order.
 */
declare function message<const A extends readonly string[]>(text: string, ...args: A): Template<A>;
/** A table of messages as it is used: each plain string a string, each template a function of its values. */
type Messages<T> = {
    readonly [K in keyof T]: T[K] extends string ? string : T[K] extends Template<infer A> ? (...values: {
        [I in keyof A]: MessageValue;
    }) => string : T[K] extends (...a: never[]) => unknown ? T[K] : T[K] extends readonly unknown[] ? T[K] : T[K] extends object ? Messages<T[K]> : T[K];
};
/**
 * What is wrong with a translation of a message, or null. A plain message's translation is plain text (not empty
 * where the English is not); a template's is ICU MessageFormat that parses, and names exactly the values the English
 * names: none dropped (a "Delete {name}?" must still say which), none it is not given.
 */
declare function messageProblem(english: string | Template, translation: string, locale: string): string | null;
/** A translation not used, and why: the English is shown in its place. */
interface RefusedMessage {
    component: string;
    key: string;
    problem: string;
}
/**
 * The language the page shows, from now: the packs for it, the first giving a message used (a person's own before a
 * host's; a regional pack before its language's: `pt-BR`'s, then `pt`'s); null, or none, English alone. Each pack is
 * checked first; one that fails is left out. Called as the page starts, before anything reads its words.
 */
declare function useLanguage(locale: string | null, packs?: readonly LanguagePack[]): void;
/** The language the page shows: its tag and which way its text runs. */
declare function currentLanguage(): {
    locale: string;
    direction: 'ltr' | 'rtl';
};
/**
 * A component's messages, in English, as it uses them: the same shape, each string the chosen language's where a pack
 * gives it (else this English), each `message()` a function of its values. `under`: a part of a component's table
 * (`core`'s `theme`), its keys under that name (`theme.legend`). Registered, so a pack can be checked against it and
 * English written out as a pack (`sourcePack`).
 */
declare function messages<T extends object>(component: string, english: T, under?: string): Messages<T>;
/**
 * Every translation the language in use gives that is not used, and why, among the messages registered so far: what
 * Settings shows beside the language, so a translator can see what to mend.
 */
declare function refusedMessages(): RefusedMessage[];
/** How much of what is registered so far the language in use gives, and how much there is. */
declare function coverage(): {
    translated: number;
    total: number;
};
/**
 * The English of every message registered, as a language pack (`locale: 'en'`): what Kuraa's own English language
 * component is made from, and what a translator starts from. Keys in order, so the file changes only where words do.
 */
declare function sourcePack(only?: (component: string) => boolean): LanguagePack;

export { CORE_MESSAGES, LANGUAGE_API_MINOR, LANGUAGE_API_VERSION, LANGUAGE_LIMITS, LANGUAGE_PATTERNS, POINTS, SERVED, SOURCE_LOCALE, TRANSLATIONS, canonicalLocale, coverage, currentLanguage, directionOf, languagePackProblem, message, messageProblem, messages, refusedMessages, sourcePack, useLanguage };
export type { LanguagePack, MessageValue, Messages, NamedLanguagePack, RefusedMessage, Template };
