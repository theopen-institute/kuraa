// How the client's English puts words together (0044): counts with their nouns, lists, quotes and dates, for the
// tables in strings.ts and strings/ to say what takes values. English alone: a section converted to translation (0269)
// says these as ICU MessageFormat instead (`{count, plural, …}`).
const rules = new Intl.PluralRules('en');

/** A count with its noun: count(3, 'file', 'files') → '3 files'. */
export function count(n: number, one: string, other: string): string {
  return `${n.toLocaleString()} ${rules.select(n) === 'one' ? one : other}`;
}

/** The noun alone, for a count shown elsewhere: plural(1, 'change', 'changes') → 'change'. */
export function plural(n: number, one: string, other: string): string {
  return rules.select(n) === 'one' ? one : other;
}

/** A list in words: 'a, b and c'. */
export function listOf(items: string[]): string {
  return new Intl.ListFormat('en', { style: 'long', type: 'conjunction' }).format(items);
}

export const quote = (s: string) => `“${s}”`;
export const dateTime = (d: Date | string) => new Date(d).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

/** Names as words: "Ada", "Ada and Bo", "Ada, Bo and Cy". */
export const list = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
/** Names as alternatives: "A", "A or B", "A, B or C". */
export const either = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} or ${names.at(-1)}`);

/** A component's word for a credential, inside a sentence: 'One-time code' → 'one-time code', but 'API key' kept. */
export const lowered = (w: string) => (/^[A-Z]{2}/.test(w) ? w : w.charAt(0).toLowerCase() + w.slice(1));
