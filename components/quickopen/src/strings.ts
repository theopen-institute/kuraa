// Quick open's words, and its keys (as key bindings write them).

export const KEYS = {
  open: 'Mod-p',
  /** Go to file with `>` typed: the commands (0192). */
  commands: 'Mod-Shift-p',
} as const;

export const S = {
  title: 'Go to file',
  field: 'Go to file',
  placeholder: 'Title or name… (> for a command)',
  nothing: (q: string) => `No file matches “${q}”.`,
  /** After `>` (0192). */
  commands: 'Commands',
  commandsField: 'Do something by its name',
  noCommand: (q: string) => `No command matches “${q}”.`,
  commandsHelp: 'Run any command by name',
  noFiles: 'No files yet.',
  /** Listed on the Markdown and shortcuts sheet with Search, Find and the Outline. */
  helpGroup: 'Finding your way',
  help: 'Go to a file by name',
};
