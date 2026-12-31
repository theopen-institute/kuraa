// The corkboard's and the outline's words.

const n = (x: number) => x.toLocaleString();

export const S = {
  corkboard: 'Corkboard',
  outline: 'Outline',
  top: 'Workspace',
  crumbs: 'The folders above it',
  empty: 'Nothing in this folder yet.',
  /** Files and folders chosen together in the file tree (0150, 1117). */
  chosenFiles: (count: number) => `${n(count)} chosen`,
  /** All of those moved elsewhere or deleted since. */
  gone: 'No longer here.',
  /** A card or a row chosen with others, to a screen reader. */
  chosen: 'Chosen',
  /** Its documents and their words; and the other files in it (0853: PDFs, pictures), which have no words to count. */
  summary: (documents: number, words: number, files = 0) =>
    [
      ...(documents || !files ? [`${n(documents)} ${documents === 1 ? 'document' : 'documents'} · ${n(words)} ${words === 1 ? 'word' : 'words'}`] : []),
      ...(files ? [`${n(files)} ${files === 1 ? 'file' : 'files'}`] : []),
    ].join(' · '),
  noSynopsis: 'Synopsis…',
  synopsisPlaceholder: 'Synopsis…',
  /** A folder's card's foot (0908: its first few things above it), the card's icon saying it is a folder. */
  folderCounts: (documents: number, words: number) => `${n(documents)} ${documents === 1 ? 'document' : 'documents'} · ${n(words)} ${words === 1 ? 'word' : 'words'}`,
  /** Below the first few things in a folder: how many more there are. */
  andMore: (more: number) => `and ${n(more)} more`,
  folderCard: (documents: number, words: number) => `Folder · ${n(documents)} ${documents === 1 ? 'document' : 'documents'} · ${n(words)} ${words === 1 ? 'word' : 'words'}`,
  file: 'File',
  words: (x: number, target: number | null) => (target ? `${n(x)} / ${n(target)} words` : `${n(x)} ${x === 1 ? 'word' : 'words'}`),
  columns: { title: 'Title', synopsis: 'Synopsis', label: 'Label', status: 'Status', keywords: 'Keywords', words: 'Words', target: 'Target' },
  chooseColumns: 'Columns',
  /** The edge after a heading, dragged or moved with ← and → (1131). */
  edge: (name: string) => `Width of ${name}`,
  sortHeader: (name: string) => `Sort by ${name}`,
  open: (title: string) => `Open ${title}`,
  openFolder: (name: string) => `Show ${name}`,
  dragHint: 'Drag to arrange, or press Alt+↑ or Alt+↓',
  saveFailed: (why: string) => `Not saved: ${why}`,
};
