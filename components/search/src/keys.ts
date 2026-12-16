// What a condition is (0203), and the properties Search names itself: shared by its host half, which reads and checks
// conditions (./properties.ts), and its page, which suggests them (./suggest.ts, 0217). Plain data: nothing here
// reads, analyses or stems.

/** How a condition compares: `:` (is, has, contains; a date in that period), or by order. */
export type Comparison = ':' | '<' | '<=' | '>' | '>=';

export interface Condition {
  /** A property's key as it was typed: a built-in's, or a header field's (`header.<key>` for one named as a built-in). */
  key: string;
  op: Comparison;
  /** What it compares with, as typed ('' while it is being typed: the condition keeps every file). */
  value: string;
  /** A range's end (`words:1000..5000`), the start being `value`. */
  to?: string;
  /** `-key:value`: the files it does not hold for. */
  not: boolean;
  /**
   * The component whose property it is, where another component adds it (0218: `code`, from annotations); for `has`,
   * the component adding the property it asks after.
   */
  from?: string;
}

/** The kinds of value a property has, as suggestions offer them (0217) and other components say theirs are (0218). */
export type PropertyKind = 'number' | 'date' | 'checkbox' | 'tags' | 'text';
export const KINDS: readonly PropertyKind[] = ['number', 'date', 'checkbox', 'tags', 'text'];

/** A key another component adds (0218): small letters, digits and dashes, from a letter (`code`, `comments`). */
export const ADDED_KEY = /^[a-z][a-z0-9-]{0,40}$/;

/** Properties from a file's history (0166, as a set's columns from it): when it was made and last changed, by whom, and everyone who changed it. */
export const HISTORY = ['created', 'modified', 'created-by', 'modified-by', 'by'] as const;
/**
 * Properties every file has, named as Search names them. `tag` is a document's keywords (pandoc's, which Document
 * details and Scrivener's import write, 0094) and its `tags` (as Notion's import and others write them), together.
 */
export const BUILT_IN = ['words', 'title', 'tag', 'in', 'type', 'has', ...HISTORY] as const;
export type BuiltIn = (typeof BUILT_IN)[number];
/** A set's names for the history's columns (0166), taken as Search's. */
const ALIASES: { [key: string]: BuiltIn } = { 'file.created': 'created', 'file.modified': 'modified', 'file.created-by': 'created-by', 'file.modified-by': 'modified-by' };
/** A key as a built-in's (in any case, or as a set names it), else null. */
export const builtIn = (key: string): BuiltIn | null => {
  const k = key.toLowerCase();
  return (BUILT_IN as readonly string[]).includes(k) ? (k as BuiltIn) : (ALIASES[k] ?? null);
};
/** A header field named as a built-in is reached by this before its key. */
export const HEADER_PREFIX = 'header.';

/** Periods by name (0203's `period`), as suggestions offer them for a date: the nearest first. */
export const PERIODS = ['today', 'yesterday', '7d', 'this-week', 'last-week', 'this-month', 'last-month', '3m', 'this-year', 'last-year'] as const;
