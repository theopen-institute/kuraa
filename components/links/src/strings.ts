// What Links says (0182), in one place, as the client's strings are.
const q = (s: string) => `‘${s}’`;

export const S = {
  // Bookmarks, in the inspector (0210).
  bookmarks: 'Bookmarks',
  projectBookmarks: 'Project bookmarks',
  noBookmarks: 'No bookmarks yet.',
  noProjectBookmarks: 'No bookmarks yet.',
  addBookmark: 'Add a document or web address…',
  removeBookmark: (what: string) => `Remove the bookmark ${what}`,
  bookmarkMissing: 'Document not found.',
  missingBookmark: (b: string) => `Not found (${b})`,
  label: 'Links',
  /** The bubble beside the link the cursor is in (0250; this component's since 0316): its name, Open and Edit. */
  bubble: 'Link',
  open: 'Open',
  openKeys: (keys: string) => `Open the link (${keys})`,
  /** A link to a document here, opened over the page without leaving it (0490), shown as the last peek was (0596). */
  peek: 'Peek',
  peekTitle: 'Open over this document (Esc closes it)',
  edit: 'Edit',
  /** A link's tip, and what the bubble beside it says of where it goes (0250: Open there says how else to open it). */
  opens: (title: string) => q(title),
  missing: (id: string) => `Document not found (${id}). It may be deleted, or you can’t read it.`,
  /** A link to a file shared with fewer people, not you (0960): its tip, and what it shows in a doc link's place. */
  notYours: 'Not available to you',
  notYoursShort: 'Not available',
  loading: 'Looking for the document…',
  noHeading: (anchor: string, title: string) => `No heading #${anchor} in ${q(title)}.`,
  /** A link to a heading of the document it is in (`#the-harbour`) that names none there now (0250). */
  noHeadingHere: (anchor: string) => `No heading #${anchor} in this document.`,
  /** A copy made outside the app, given an id of its own (the commit's message). */
  copyGiven: (path: string, of: string) => `Give ${path} an id of its own: it was a copy of ${of}`,
  /** Settings: rendering outside Kuraa. */
  outside: 'Outside Kuraa',
  outsideAbout: 'Makes links between documents work in Pandoc or Quarto: pandoc --lua-filter=kuraa-links.lua',
  saveFilter: 'Save the Pandoc filter',
  /** Linked from: the documents that link to the open one. */
  linkedFrom: 'Linked from',
  noneLinks: 'No document links here.',
  noDocument: 'No document open.',
  looking: 'Looking…',
  /** The list `[[` opens, said to a screen reader. */
  pickerLabel: 'Documents to link to',
  /** Link to document…: the selected words a link to a document. */
  linkDocument: 'Link to document…',
  linkDocumentHelp: 'Link the selection to a document',
  chooserPlaceholder: 'Find a document',
  /** The `[[` list. */
  noMatch: 'No document by that name',
  noHeadingMatch: 'No heading by that name in it',
  byPath: (title: string) => `This link to ${q(title)} breaks if it is moved. You can’t change that document.`,
  twice: (id: string, paths: string[]) => `Several documents have the id ${id} (${paths.join(', ')}). This link opens the first.`,
  /** Documents of other workspaces (0415): the chooser's choice of workspace, and the banner over an import. */
  thisWorkspace: 'This workspace',
  chooseWorkspace: 'Workspace',
  importing: 'Importing…',
  noDocuments: 'No documents in it',
  importFailed: (why: string) => `Not imported: ${why}`,
  anotherWorkspace: 'another workspace',
  /** Where an import is, in a list of documents. */
  imported: 'Imported',
  importedFrom: (workspace: string) => `Imported from ${workspace}`,
  importedAbout: (workspace: string, path: string | null) =>
    `A copy of ${path ? q(path) : 'a document'} in ${workspace}. It does not update. Everyone in this workspace can read it.`,
};
