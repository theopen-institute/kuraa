// Search's words, and its keys (as key bindings write them).

const rules = new Intl.PluralRules('en');
const count = (n: number, one: string, other: string) => `${n.toLocaleString()} ${rules.select(n) === 'one' ? one : other}`;

export const KEYS = {
  open: 'Mod-Shift-f',
} as const;

export const S = {
  title: 'Search',
  matchCase: 'Match case',
  matchCaseHint: 'Find the text exactly as typed, its case too, even inside words; or a /regular expression/, alone in the field, in its case',
  hint: 'Finds files with every word, in any of its forms (tide, tides), best first. Put a phrase in "quotes" to find it as written, a regular expression between /slashes/ (/sea(s|side)\\b/). Narrow by a property: words:>2000, tag:harbour, status:draft, due:<2026-12, modified:7d, by:ada, in:chapters; -label:red for those without.',
  /** The conditions a query was read to have (0203), each as a chip: `words > 2000`, `not tag: harbour`. */
  where: 'Where',
  condition: (key: string, op: string, value: string, to: string | undefined, not: boolean) =>
    `${not ? 'not ' : ''}${key}${to !== undefined ? ` ${value}–${to}` : op === ':' ? (value ? `: ${value}` : ': …') : ` ${op === '<=' ? '≤' : op === '>=' ? '≥' : op} ${value}`}`,
  /** Suggestions (0217): what each built-in is, in how many files, and what a period or a checkbox's value means. */
  suggestions: 'Suggestions',
  narrowBy: 'Narrow by',
  /** What each built-in is called where it is shown (the chips, suggestions, results): typed by its key, `created-by:`. */
  builtInName: {
    words: 'words',
    title: 'title',
    tag: 'tag',
    in: 'in',
    type: 'type',
    has: 'has',
    created: 'created',
    modified: 'modified',
    'created-by': 'created by',
    'modified-by': 'modified by',
    by: 'by',
  } as Record<string, string>,
  builtIn: {
    words: 'its words',
    title: 'a document’s title',
    tag: 'its keywords or tags',
    in: 'a folder it is in',
    type: 'its kind of file',
    has: 'whether a field has a value',
    created: 'when it was made',
    modified: 'when it last changed',
    'created-by': 'who made it',
    'modified-by': 'who changed it last',
    by: 'anyone who changed it',
  } as Record<string, string>,
  /** In Narrow by, a field named as a built-in (`header.type`), beside the built-in (0900). */
  headerField: 'a field in its header',
  files: (n: number) => count(n, 'file', 'files'),
  period: {
    today: 'today',
    yesterday: 'yesterday',
    '7d': 'the last 7 days',
    'this-week': 'since Monday',
    'last-week': 'the week before this',
    'this-month': 'since the 1st',
    'last-month': 'the month before this',
    '3m': 'the last 3 months',
    'this-year': 'since 1 January',
    'last-year': 'the year before this',
  } as Record<string, string>,
  checked: 'checked',
  unchecked: 'not checked',
  /** Conditions alone, none with its value yet. */
  waiting: 'Type what it is to be after the colon.',
  nothing: (q: string) => `Nothing found for “${q}”.`,
  /** By words: in how many files (`atLeast`: at least these, more not yet looked through). */
  found: (files: number, atLeast: boolean) => (files === 1 && !atLeast ? 'Found in 1 file.' : `Found in ${atLeast ? 'more than ' : ''}${count(files, 'file', 'files')}, the best first.`),
  moreFiles: 'Show more files',
  /** Exact text: how many matches. */
  summary: (matches: number, files: number, truncated: boolean) => `${count(matches, 'match', 'matches')} in ${count(files, 'file', 'files')}${truncated ? ' (only the first are shown)' : ''}.`,
  /** Files not text (0213: PDFs among them) whose text is still being read: not searched yet. */
  reading: (n: number) => `Still reading ${count(n, 'file', 'files')} that ${n === 1 ? 'is' : 'are'} not text (PDFs): not searched yet.`,
  /** A line of a PDF's text: the page it is on. */
  page: (n: number) => `p. ${n}`,
  pageHint: (n: number) => `Page ${n}`,
  moreLines: (n: number, beyond: boolean) => `${count(n, 'more line', 'more lines')}${beyond ? ' (and others not listed)' : ''}`,
  searching: 'Searching…',
  /** Saved searches (0220): the workspace's, under a name; one shown as a list. */
  saved: 'Saved searches',
  save: 'Save…',
  saveHint: 'Keep this search under a name, for everyone in the workspace',
  saveName: 'Name',
  saveAs: 'Save',
  cancel: 'Cancel',
  savedAs: (name: string) => `Saved as “${name}”`,
  replaces: (name: string) => `“${name}” is saved already: saving replaces it.`,
  showList: 'Show as list',
  showListHint: 'Every file it finds, in a list, in the main area',
  remove: 'Remove',
  removeHint: (name: string) => `Remove “${name}” from the saved searches`,
  savedPage: 'A saved search',
  listTitle: 'Title',
  listFolder: 'Folder',
  listFound: (n: number, more: boolean) => (more ? `The first ${count(n, 'file', 'files')} found.` : n === 1 ? '1 file found.' : `${count(n, 'file', 'files')} found.`),
  listNothing: 'Nothing found.',
  refresh: 'Refresh',
  topLevel: 'top level',
  sortBy: (column: string) => `Sort by ${column}`,
  details: 'Details',
  /** The group it is listed under on the Markdown and shortcuts sheet: the client's own, to sit with Find and the Outline. */
  helpGroup: 'Finding your way',
  help: 'Search every file',
};
