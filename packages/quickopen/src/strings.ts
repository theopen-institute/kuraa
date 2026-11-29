// Quick open's words, and its keys (as key bindings write them).

export const KEYS = {
  open: 'Mod-p',
} as const;

export const S = {
  title: 'Go to file',
  field: 'Go to file by its title or name',
  placeholder: 'Title or name…',
  nothing: (q: string) => `No file matches “${q}”.`,
  noFiles: 'There are no files yet.',
  /** Listed on the Markdown and shortcuts sheet with Search, Find and the Outline. */
  helpGroup: 'Finding your way',
  help: 'Go to a file by its title or name',
};
