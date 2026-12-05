// What One text says (0148), in one place, as the client's strings are.
export const S = {
  view: 'Text',
  top: 'Workspace',
  /** Files and folders chosen together in the file tree (0150). */
  chosen: (n: number) => `${n.toLocaleString()} chosen`,
  crumbs: 'Folders above',
  empty: 'No documents in this folder to write in.',
  summary: (n: number) => `${n.toLocaleString()} ${n === 1 ? 'document' : 'documents'}`,
  open: (title: string) => `Open ${title} on its own`,
  opening: 'Opening…',
  cannot: 'Documents cannot be written in here: this app cannot draw their editors in a view.',
};
