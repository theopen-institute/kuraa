// Search's words, and its keys (as key bindings write them).

const rules = new Intl.PluralRules('en');
const count = (n: number, one: string, other: string) => `${n.toLocaleString()} ${rules.select(n) === 'one' ? one : other}`;

export const KEYS = {
  open: 'Mod-Shift-f',
} as const;

export const S = {
  title: 'Search',
  field: 'Search every file',
  matchCase: 'Match case',
  matchCaseHint: 'Find the text exactly as typed, its case too, even inside words',
  hint: 'Finds files with every word, in any of its forms (tide, tides), best first. Put a phrase in "quotes" to find it as written.',
  hintExact: 'Finds the text exactly as typed, its case too, even inside words.',
  nothing: (q: string) => `Nothing found for “${q}”.`,
  /** By words: in how many files (`atLeast`: at least these, more not yet looked through). */
  found: (files: number, atLeast: boolean) => (files === 1 && !atLeast ? 'Found in 1 file.' : `Found in ${atLeast ? 'more than ' : ''}${count(files, 'file', 'files')}, the best first.`),
  moreFiles: 'Show more files',
  /** Exact text: how many matches. */
  summary: (matches: number, files: number, truncated: boolean) => `${count(matches, 'match', 'matches')} in ${count(files, 'file', 'files')}${truncated ? ' (only the first are shown)' : ''}.`,
  moreLines: (n: number, beyond: boolean) => `${count(n, 'more line', 'more lines')}${beyond ? ' (and others not listed)' : ''}`,
  searching: 'Searching…',
  details: 'Details',
  /** The group it is listed under on the Markdown and shortcuts sheet: the client's own, to sit with Find and the Outline. */
  helpGroup: 'Finding your way',
  help: 'Search every file',
};
