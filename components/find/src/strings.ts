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
  close: 'Close',
};

const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
/** The keys the bar names in its buttons' titles, as people read them here. */
export const SAID = {
  enter: mac ? '↩' : 'Enter',
  shiftEnter: mac ? '⇧↩' : 'Shift+Enter',
  escape: 'Esc',
};
