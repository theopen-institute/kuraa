// What Side by side says (0178), in one place, as the client's strings are; and its keys, as key bindings write them.

export const KEYS = {
  /** The pane beside shown, or put away. */
  pane: 'Mod-Alt-b',
} as const;

export const S = {
  label: 'Side by side',
  description: 'A second document beside the one open, or beside a folder’s view: both written in, the page shared between them.',
  pane: 'Document beside',
  help: 'Show or put away a document beside the one open',
  /** On a file's menu, and the open document's ⋯ menu. */
  openBeside: 'Open beside',
  choose: 'Choose a document to show beside',
  field: 'A document to show beside, by its title or name',
  placeholder: 'Title or name…',
  nothing: (q: string) => `No document matches “${q}”.`,
  noFiles: 'There are no documents yet.',
  empty: 'Drag a document here from the file tree, or choose one above. Open beside on a document’s menu shows it here too.',
  change: (title: string) => `${title}: choose another document`,
  swap: 'Swap with the document open',
  close: 'Put the pane beside away',
  gone: 'The document beside was deleted.',
  cannot: 'This app cannot show a document beside another.',
};
