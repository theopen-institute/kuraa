// Search's words, and its keys (as key bindings write them).

const rules = new Intl.PluralRules('en');
const count = (n: number, one: string, other: string) => `${n.toLocaleString()} ${rules.select(n) === 'one' ? one : other}`;

export const KEYS = {
  open: 'Mod-Shift-f',
} as const;

export const S = {
  title: 'Search',
  open: 'Open',
  matchCase: 'Match case',
  matchCaseHint: 'Find the text exactly as typed, even inside words',
  hint: 'Finds files with every word. Use "quotes" for a phrase, /slashes/ for a regular expression, and properties to narrow: words:>2000, tag:harbour, due:<2026-12, modified:7d, by:ada, in:chapters, -label:red.',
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
  waiting: 'Type a value after the colon.',
  nothing: (q: string) => `Nothing found for “${q}”.`,
  /** By words: in how many files (`atLeast`: at least these, more not yet looked through). */
  found: (files: number, atLeast: boolean) => (files === 1 && !atLeast ? 'Found in 1 file.' : `Found in ${atLeast ? 'more than ' : ''}${count(files, 'file', 'files')}.`),
  moreFiles: 'Show more files',
  /** Exact text: how many matches. */
  summary: (matches: number, files: number, truncated: boolean) => `${count(matches, 'match', 'matches')} in ${count(files, 'file', 'files')}${truncated ? ' (first shown)' : ''}.`,
  /** Files not text (0213: PDFs among them) whose text is still being read: not searched yet. */
  reading: (n: number) => `Still reading ${count(n, 'PDF or other file', 'PDFs and other files')}.`,
  /** A line of a PDF's text: the page it is on. */
  page: (n: number) => `p. ${n}`,
  pageHint: (n: number) => `Page ${n}`,
  moreLines: (n: number, beyond: boolean) => `${count(n, 'more line', 'more lines')}${beyond ? ' (and others not listed)' : ''}`,
  searching: 'Searching…',
  /** Saved searches (0220): the workspace's, under a name; one shown as a list. */
  saved: 'Saved searches',
  save: 'Save…',
  saveHint: 'Keep this search under a name',
  /** Saved for you alone (1117), not for everyone in the workspace; and how one is marked in the list. */
  onlyMe: 'Only for me',
  own: 'yours',
  saveName: 'Name',
  saveAs: 'Save',
  cancel: 'Cancel',
  savedAs: (name: string) => `Saved as “${name}”`,
  replaces: (name: string) => `Saving replaces “${name}”.`,
  showList: 'Show as list',
  showListHint: 'Its files as a list in the main area',
  remove: 'Remove',
  removeHint: (name: string) => `Remove “${name}”`,
  savedPage: 'A saved search',
  listTitle: 'Title',
  listFolder: 'Folder',
  listFound: (n: number, more: boolean) => (more ? `The first ${count(n, 'file', 'files')} found.` : n === 1 ? '1 file found.' : `${count(n, 'file', 'files')} found.`),
  listNothing: 'Nothing found.',
  refresh: 'Refresh',
  /** What is found, its documents shown together in the main area, as those chosen in the file list are (1116). */
  together: 'Open together',
  togetherOff: 'Turn on One text in Settings → Components to open documents together.',
  topLevel: 'top level',
  /** A value in the list, pressed to change it (1117). */
  change: (column: string, title: string) => `Change ${column} of “${title}”`,
  notChanged: (title: string, why: string) => `Could not change “${title}”. ${why}`,
  noValue: '—',
  sortBy: (column: string) => `Sort by ${column}`,
  details: 'Details',
  /** The group it is listed under on the Markdown and shortcuts sheet: the client's own, to sit with Find and the Outline. */
  helpGroup: 'Finding your way',
  help: 'Search every file',
};
