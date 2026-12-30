// Find's words, and its keys (as key bindings write them).

export const KEYS = {
  find: 'Mod-f',
  next: 'Mod-g',
} as const;

export const S = {
  label: 'Find and replace',
  next: 'Next match',
  /** The group it is listed under on the Markdown and shortcuts sheet: the client's own, with Search and the Outline. */
  helpGroup: 'Finding your way',
  find: 'Find',
  of: (current: number | string, total: number) => `${current} of ${total.toLocaleString()}`,
  none: 'None',
  matchCase: 'Match case',
  previous: 'Previous match',
  replace: 'Replace',
  replaceWith: 'Replace with',
  replaceAll: 'Replace all',
  /** Asked before all are replaced in documents shown as one text (1113). */
  replaceAllAsk: (matches: number, documents: number) =>
    `Replace ${matches.toLocaleString()} ${matches === 1 ? 'match' : 'matches'} in ${documents.toLocaleString()} ${documents === 1 ? 'document' : 'documents'}?`,
  /** Those left as they were: theirs only to read, or not opened. */
  left: (documents: number) => `${documents.toLocaleString()} ${documents === 1 ? 'document' : 'documents'} could not be changed.`,
  close: 'Close',
};

const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
/** The keys the bar names in its buttons' titles, as people read them here. */
export const SAID = {
  enter: mac ? '↩' : 'Enter',
  shiftEnter: mac ? '⇧↩' : 'Shift+Enter',
  escape: 'Esc',
};
