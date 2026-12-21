// The languages the client can highlight, by name, and the one highlighter used
// everywhere: code blocks and chunks in documents (CodeMirror), past versions,
// and whole source files (ProseMirror decorations). Tokens get `tok-*` classes,
// coloured in style.css for light and dark themes.
//
// The languages are CodeMirror's own list (@codemirror/language-data: some 140, each
// loaded as it is first wanted, 0336), and those the formats give (their page halves' `languages`, 0428 §1:
// BibTeX, format-text's). One not loaded yet is null from languageSupport, and loaded by
// loadLanguage: what highlights with it asks for it, and highlights again once it comes. Loaded itself with CodeMirror,
// when first wanted (codemirror.ts, 0996); the formats' languages are set where it is not (codemirrorLater.ts).
import { LanguageDescription, LanguageSupport, StreamLanguage, type Language, type StreamParser } from '@codemirror/language';
import { languages as KNOWN } from '@codemirror/language-data';
import { tags as t, tagHighlighter } from '@lezer/highlight';
import type { HighlightLanguage } from '@kuraa-writer/format-kit';
import { formatLanguages } from './codemirrorLater.js';

export const highlighter = tagHighlighter([
  { tag: [t.comment, t.lineComment, t.blockComment, t.docComment], class: 'editor-tok-comment' },
  { tag: [t.keyword, t.controlKeyword, t.operatorKeyword, t.definitionKeyword, t.moduleKeyword, t.modifier], class: 'editor-tok-keyword' },
  { tag: [t.string, t.docString, t.character, t.special(t.string)], class: 'editor-tok-string' },
  { tag: [t.regexp, t.escape], class: 'editor-tok-escape' },
  { tag: [t.number, t.integer, t.float], class: 'editor-tok-number' },
  { tag: [t.bool, t.null, t.atom, t.self, t.unit], class: 'editor-tok-atom' },
  { tag: [t.function(t.variableName), t.function(t.propertyName)], class: 'editor-tok-function' },
  { tag: [t.definition(t.variableName), t.definition(t.propertyName), t.labelName], class: 'editor-tok-definition' },
  { tag: [t.standard(t.variableName), t.special(t.variableName), t.macroName], class: 'editor-tok-builtin' },
  { tag: [t.propertyName, t.attributeName], class: 'editor-tok-property' },
  { tag: [t.typeName, t.className, t.namespace, t.tagName], class: 'editor-tok-type' },
  { tag: [t.operator, t.derefOperator, t.arithmeticOperator, t.logicOperator, t.bitwiseOperator, t.compareOperator, t.updateOperator, t.definitionOperator, t.typeOperator, t.controlOperator], class: 'editor-tok-operator' },
  { tag: [t.meta, t.processingInstruction, t.annotation, t.documentMeta], class: 'editor-tok-meta' },
  { tag: t.heading, class: 'editor-tok-heading' },
  { tag: t.emphasis, class: 'editor-tok-emphasis' },
  { tag: t.strong, class: 'editor-tok-strong' },
  { tag: [t.link, t.url], class: 'editor-tok-link' },
  { tag: t.inserted, class: 'editor-tok-inserted' },
  { tag: t.deleted, class: 'editor-tok-deleted' },
  { tag: t.changed, class: 'editor-tok-changed' },
  { tag: t.invalid, class: 'editor-tok-invalid' },
]);

/** Names CodeMirror's list does not know, each to one it does (or a format gives). */
const ALIASES: Record<string, string> = {
  py: 'python', md: 'markdown', jl: 'julia', console: 'shell', cfg: 'properties',
  svg: 'xml', htm: 'html', matlab: 'octave', stan: 'cpp',
};

/** A known language's description, by a name or alias of CodeMirror's. */
const describe = (n: string): LanguageDescription | null => (n ? LanguageDescription.matchLanguageName(KNOWN, n, false) : null);

const loaded = new Map<string, LanguageSupport>();

/** Languages the formats give (their page halves' `languages`, 0298: BibTeX, format-text's), by name; after the client's own. */
const given = new Map<string, () => LanguageSupport>();
/** Their other names, each to its name. */
const givenAliases = new Map<string, string>();

/** The languages last read, as given: read again only when they are others. */
let lastGiven: { readonly [name: string]: HighlightLanguage } | null = null;

/** The formats' languages (`kuraa.formats`' `languages`), as the editor last set them (codemirrorLater.ts), taken in. */
function readFormatLanguages(): void {
  const languages = formatLanguages();
  if (languages === lastGiven) return;
  lastGiven = languages;
  for (const n of given.keys()) loaded.delete(n);
  given.clear();
  givenAliases.clear();
  const known = (n: string) => !!describe(n) || n in ALIASES || given.has(n) || givenAliases.has(n);
  for (const [raw, l] of Object.entries(languages)) {
    const name = raw.toLowerCase();
    if (known(name)) continue;
    given.set(name, () => new LanguageSupport(StreamLanguage.define({ ...l, name } as unknown as StreamParser<unknown>)));
    for (const a of l.aliases ?? []) if (!known(a.toLowerCase())) givenAliases.set(a.toLowerCase(), name);
  }
}

/** A name as written (a type's language, a code block's info string: `r`, `{r setup}`, `.python`) as it is looked up. */
function nameOf(name: string | undefined): string {
  readFormatLanguages();
  const n = (name ?? '').toLowerCase().replace(/^[{.\s]+/, '').split(/[\s,}]/)[0] ?? '';
  return ALIASES[n] ?? givenAliases.get(n) ?? n;
}

/**
 * The language for a name: a type's language, or a code block's info string
 * (`r`, `{r setup}`, `.python`). Null if unknown, or not loaded yet (loadLanguage).
 */
export function languageSupport(name: string | undefined): LanguageSupport | null {
  const n = nameOf(name);
  const make = given.get(n);
  if (make) {
    let support = loaded.get(n);
    if (!support) loaded.set(n, (support = make()));
    return support;
  }
  return describe(n)?.support ?? null;
}

/** The language for a name, loaded if it is not yet (null if unknown, or it could not be loaded). */
export async function loadLanguage(name: string | undefined): Promise<LanguageSupport | null> {
  const now = languageSupport(name);
  if (now) return now;
  const d = describe(nameOf(name));
  if (!d) return null;
  try {
    return await d.load();
  } catch {
    return null;
  }
}

/** Whether a name is of a language that is known but not loaded yet: worth loadLanguage, then highlighting again. */
export function languagePending(name: string | undefined): boolean {
  const n = nameOf(name);
  if (given.has(n)) return false;
  const d = describe(n);
  return !!d && !d.support;
}

/**
 * Every name a code block's language may be written with and be highlighted (0510): CodeMirror's names and aliases, this
 * module's, and the formats' languages and theirs, in lower case.
 */
export function highlightedNames(): string[] {
  readFormatLanguages();
  const out = new Set<string>();
  for (const d of KNOWN) for (const n of [d.name, ...d.alias]) out.add(n.toLowerCase());
  for (const n of [...Object.keys(ALIASES), ...given.keys(), ...givenAliases.keys()]) out.add(n);
  return [...out];
}

export function language(name: string | undefined): Language | null {
  return languageSupport(name)?.language ?? null;
}
