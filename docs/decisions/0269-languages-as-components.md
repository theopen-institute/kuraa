---
status: in progress
area: components
---
# 0269 · Languages as components

**Status: going ahead; step 1 built** (the framework, Kuraa's own English as a component, Settings › You ›
Language, and three tables translated: Words, the theme editor, and the core's `common`, `theme` and `language`).

The owner: *"I'd like to set up a framework for making Kuraa multilingual. We'll just use English for now, but it should
be possible to define other language packs as components. English should also be a component, but built in."* Asked
how much of the app to move onto it now, *framework and a few tables*, the rest a table at a time; who may add a pack,
*the host's owner and a person for themselves*, as with themes; whether changing language reloads the page or switches
in place, *reload*.

[0044](0044-polish.md) put every word the client shows in one catalogue per package (`strings.ts`: plain strings,
and small functions for words that take values), "laid out to be translated later … a translation would be another
object of the same shape, chosen at start". A function is code, though, and a language pack from elsewhere must be
data (0196 §0: declarative, checked, never run). So this record keeps 0044's layout, and makes each table's words data.

## What is decided

### A language is a kind of component, with no code

A **language pack** is a JSON file: a language, its name in itself, and messages by component and key.

```json
{ "locale": "fr", "label": "Français", "description": "…",
  "messages": {
    "core":  { "theme.legend": "Thème", "common.cancel": "Annuler" },
    "words": { "footer": "Nombre de mots : {words, number} (aujourd’hui : {today, number, ::sign-except-zero})" } } }
```

- **A component brings packs** in its manifest, as it brings a theme: `"languages": ["./fr.json", "./de.json"]`, with
  `"contracts": { "language": "1.0" }`. A package may bring only packs (a translation of Kuraa), or packs beside its
  code (a component's own words in several languages). One pack for each language in a component; two components'
  packs for one language are both used, the first named winning for a message both give.
- **By component and key**: `core` for the app's own words, else a component's id (`words`, `acme.cloud`), and keys
  as its table has them, nested ones joined by dots (`theme.legend`). A pack may cover any component, so a community's
  translation of Kuraa is one package.
- **Checked** (`languagePackProblem`, `@kuraa/feature-kit/language`) wherever it comes from, before it is kept or
  used: a BCP 47 tag in its usual form, a name of up to 60 characters, messages that are text (at most 4000
  characters each, 2 MB the pack), ids and keys of the shapes components use. By the host as it starts, for its
  owner's (one that fails stops it, saying why, as any component does); by the page for a person's own.

### Messages: ICU MessageFormat, through FormatJS

A message that takes values is **ICU MessageFormat**, the format translators' tools (Weblate, Crowdin, Lokalise)
know, with plurals, selects and numbers by each language's own rules: `{count, plural, one {# file} other {# files}}`.
Formatted by **`intl-messageformat`** (FormatJS, 12.1.5), the established library for it, framework-free (ProseMirror
plugins and plain-DOM code use the same tables as Vue does), interpreting a parsed message without `eval`, so the
page's policy stays as it is. Markup in a message is text (`ignoreTag`): never drawn as markup.

A component's table is made with `messages(component, english)` and `message(text, ...names)`:

```ts
export const S = messages('words', {
  panel: 'Words',
  footer: message('Word count: {words, number} (Total today: {today, number, ::sign-except-zero})', 'words', 'today'),
});
S.panel;            // 'Words', or the chosen language's
S.footer(1234, 5);  // 'Word count: 1,234 (Total today: +5)'
```

- **Call sites do not change.** A plain string stays a property (read each time, so it is the language's); a message
  with values stays a function, called with its values in the order named. Moving a table onto the framework changes
  only its `strings.ts`.
- **A plain string is text**, in English and in a translation: braces in it are braces. Only `message()` is parsed.
- **Code may stay among the words**, untranslated, while a table is moved a part at a time; `messages(…, under)`
  makes one section of a table (the core's is one table of many sections: `messages('core', {…}, 'theme')`).

### A translation is checked against the English, and the English shown where it fails

A pack can make the app's words say anything: *Delete* written as *Keep*. No check can see meaning. What can be
checked is checked, each translation against its English as it is first used (`messageProblem`):

- not empty where the English is not;
- a message with values: it parses, and names **exactly** the values the English names, in some branch. None dropped
  (*"Delete {name}?"* must still say which document), none it is not given.

One that fails is not used: the English is shown in its place, given the same values. Settings › You lists each one
not used, by component and key, with why, so a translator sees what to mend. A message a pack does not give is the
English too: a partial pack is a usable one, and the app never shows a key.

### Kuraa's own English is a component, built in

`@kuraa/language-en` is a language component laid out as any other: its manifest names `en.json`, and the host offers
it (`GET /api/languages`) beside the packs its owner added, so English is listed as every language is. It is passed to
the host by the programs that start one (the command line, the desktop app, the server), as `@kuraa/features` is: the
host imports none.

- **Written from the code.** The English stays where 0044 put it, beside the code that uses it, typed: what a
  translation is checked against and falls back to. `pnpm english` writes `en.json` from every table made with
  `messages()`, keys in order; a test fails until it is the same as the code.
- **What a translator starts from**: a copy of `en.json`, its `locale` and `label` changed, each message put in their
  language, any left out.
- **The page has English in its code**, so it fetches no pack for English; `en.json` is what the host lists and
  what translations are made from.

### Chosen by each person, in Settings › You

**Settings › You › Language**, above Theme: English (built in), each language the host offers, and the person's own.

- **Their own, from a file**: **Add a language pack from a file…**, checked in the page, refused saying why, else
  kept in this browser for them alone (0173), never in a workspace and never sent anywhere; added, it is chosen. One of
  theirs for a language replaces the one before; **Remove your pack for this language**. A pack is safe to add in the
  sense a theme is (nothing in it runs), but not in the sense that it cannot mislead, which the (?) beside Language
  says: add one only from someone you trust. A person's own misleads only them; a translator needs to see their work
  before they give it to anyone.
- **A language is its packs together**: for each tag from the most particular (`pt-BR`, then `pt`), the person's own
  before the host's. The page's `lang` and `dir` are set from it (`dir` from the pack's `direction`, else its script).
- **Installed as the page starts**, before anything reads a word (`@kuraa/client/language-start`, imported by the
  shell's entry after whose storage this is). Choosing another **loads the page again**: the words in ProseMirror's
  plugins, the plain-DOM code and every component are read as they are drawn, so a page drawn in one language is
  redrawn whole in another.
- **Kept with its packs as they were**, so the page opens in it at once, with no request first; brought up to date
  from the host once it has said what it offers, for the next time the page opens (`refreshLanguage`). On a shared
  computer, where nothing is kept past the page (0173), the choice and one's own packs are kept for the tab until
  they sign out, as a language is shown only once the page loads again.
- **What Settings shows of it**: how many of the messages loaded are translated, and the translations not used.

## Steps

1. **The framework** (built, below): the contract, the host's packs, `@kuraa/language-en`, Settings › You ›
   Language, and three tables moved as proof.
2. **The core's other sections**, a section or a few at a time (one merge each, as other chats work in `strings.ts`):
   each function a `message()`, each `count(n, 'file', 'files')` a plural, `listOf` and dates through `Intl` in the
   language's locale. *Begun by the split of `strings.ts` (0613, split-strings): every section of the core's is now
   made with `messages('core', …)`, in `strings/<area>.ts`, so a pack may give its plain strings; its functions are
   what is left.*
3. **Every component's table**, a table at a time, each its own merge.
4. **Words that reach the page from the host**: a feature's label and description, a format's, the host's errors. The
   host has no language (several people, several languages, one host): it sends English, and the page shows it.
   Either the host sends a key and values with its English, or a component's client half registers its label's
   messages and the page looks them up by component. To be decided when step 3 reaches it.
5. **Later, if wanted**: following the system's language when nothing is chosen (needs a pack the page has without
   asking, or a start that waits for the host); the shells' own words (the desktop app's menus, the launcher); a
   layout mirrored for right-to-left languages (the page's styles are written left and right, so `dir="rtl"` sets the
   text's direction only); packs bundled with the app.

## Built

**Step 1: the framework** (`@kuraa/feature-kit/language`, `@kuraa/language-en`, the client's `language.ts` and
`LanguageChooser.vue`).

- **The contract** (`language` 1.0, published with feature-kit and shared through the page's import map, its state
  one for the page however many copies components bring): `LanguagePack`, `languagePackProblem`, `messageProblem`,
  `message`, `messages`, `useLanguage`, `currentLanguage`, `refusedMessages`, `coverage`, `sourcePack`,
  `directionOf`, `canonicalLocale`.
- **The host**: a manifest's `languages` read as JSON and checked as it starts, one pack for each language in a
  component (`component-packages.ts`); the host's option `languages`; `GET /api/languages` (each pack's component,
  language, name and description) and `GET /api/languages/<component>/<locale>` (a pack whole); a component an author
  is making is loaded again as its packs change, as its other files do.
- **Tables moved**: Words (its signed totals `{net, number, ::sign-except-zero}`), the theme editor (its sizes as
  numbers, percentages and `=0 {square}`, its plural of pairs), and the core's `common`, `theme` and the new
  `language`: 167 messages.
- **The proof**: `packages/feature-kit/test/language.test.ts` (packs and translations checked; a translation used,
  the English where none is given or one fails; plurals by the language's rules; a regional pack before its
  language's; English written out as a pack); `packages/language-en/test/en.test.ts` (`en.json` the same as the code;
  a pack like any other); `packages/host/test/component-packages.test.ts` (a package's packs loaded, refused where they
  are not packs or two for one language; offered and served); `tests/e2e/languages.spec.ts` (the host's French chosen,
  the page opening in it, a translation that drops a value not used and listed; one's own from a file, refused where
  it is not a pack, else chosen; removed, English again).
