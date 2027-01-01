// The file tree's words.

const rules = new Intl.PluralRules('en');
const count = (n: number, one: string, other: string) => `${n.toLocaleString()} ${rules.select(n) === 'one' ? one : other}`;

/** Its keys, as key bindings write them. */
export const KEYS = {
  /** The files shown, in the sidebar's strip (0176). */
  show: 'Mod-Shift-e',
} as const;

export const S = {
  label: 'Files',
  /** The space below the files, with none yet: its menu has a new file or folder. */
  space: 'New file or folder…',
  /** The workspace's files asked for and not come yet (0911). */
  coming: 'Loading files…',
  conflicts: (n: number) => count(n, 'conflict', 'conflicts'),
  conflictsTitle: (n: number) => `${count(n, 'passage was', 'passages were')} changed both here and elsewhere. Click to choose between them.`,
  noType: (path: string) => `${path}: opens in your computer’s own app`,
  untitled: (path: string) => `${path}: no title yet`,
  /** The field a row's name is typed in (0310): a document's title, another file's name. */
  titleOf: (name: string) => `Title of ${name}`,
  nameOf: (name: string) => `Name of ${name}`,
  readers: (words: string) => `Who can read it: ${words}`,
  writers: (words: string) => `Who can change it: ${words}`,
  /** A file changed on this computer and not synced (0373); the host says why, in its tip. */
  notSynced: 'not synced',
  /** A file or folder kept beside a document that is not there (0800): its comments, say, or its pictures. */
  besideGone: (doc: string) => `Kept beside ${doc}, which is no longer here`,
  /** ⌘V of files copied (⌘C) while another workspace was open (1111). */
  copiedElsewhere: 'Files can be copied only within a workspace.',
  fold: 'Close the folder',
  unfold: 'Open the folder',
  /** The group of its keys on the Markdown and shortcuts sheet: the client's own. */
  helpGroup: 'File list',
  help: {
    show: 'Show the files',
    move: 'Move through files',
    folder: 'Open or close a folder',
    open: 'Open the file',
    peek: 'Open it over the page',
    rename: 'Rename',
    remove: 'Delete',
    copy: 'Copy, and paste a copy',
    menu: 'More',
    menuNote: 'new, move, the header',
  },
};
