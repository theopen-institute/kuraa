// What Scrivenings says (0145), in one place, as the client's strings are.
export const S = {
  label: 'Scrivenings',
  description: 'A folder’s documents, all through it, as one text to write in: each document where the file tree has it, edited in place.',
  view: 'Scrivenings',
  top: 'Workspace',
  crumbs: 'Folders above',
  empty: 'No documents in this folder to write in.',
  summary: (n: number) => `${n.toLocaleString()} ${n === 1 ? 'document' : 'documents'}`,
  open: (title: string) => `Open ${title} on its own`,
  opening: 'Opening…',
  cannot: 'Documents cannot be written in here: this app cannot draw their editors in a view.',
};
