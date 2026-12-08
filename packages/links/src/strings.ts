// What Links says (0182), in one place, as the client's strings are.
const q = (s: string) => `‘${s}’`;

export const S = {
  // Bookmarks, in the inspector (0210).
  bookmarks: 'Bookmarks',
  projectBookmarks: 'Project bookmarks',
  noBookmarks: 'Nothing bookmarked from this document yet.',
  noProjectBookmarks: 'Nothing bookmarked for the workspace yet.',
  addBookmark: 'Add a document or web address…',
  removeBookmark: (what: string) => `Remove the bookmark ${what}`,
  bookmarkMissing: 'The bookmarked document is not in the workspace.',
  missingBookmark: (b: string) => `Not found (${b})`,
  label: 'Links',
  /** The bubble beside the link the cursor is in (0250; this component's since 0316): its name, Open and Edit. */
  bubble: 'Link',
  open: 'Open',
  openKeys: (keys: string) => `Open the link (${keys})`,
  /** A link to a document here, opened over the page without leaving it (0490). */
  sidePeek: 'Side peek',
  sidePeekTitle: 'Open the document in a peek at the side, over this one (Esc closes it)',
  centerPeek: 'Centre peek',
  centerPeekTitle: 'Open the document in a peek in the middle, over this one (Esc closes it)',
  edit: 'Edit',
  /** A link's tip, and what the bubble beside it says of where it goes (0250: Open there says how else to open it). */
  opens: (title: string) => q(title),
  missing: (id: string) => `No document here has the id ${id}. It may have been deleted, or be in a folder you cannot read.`,
  loading: 'Looking for the document…',
  noHeading: (anchor: string, title: string) => `No heading #${anchor} in ${q(title)} now: it opens the document.`,
  /** A link to a heading of the document it is in (`#the-harbour`) that names none there now (0250). */
  noHeadingHere: (anchor: string) => `No heading #${anchor} in this document now.`,
  /** A copy made outside the app, given an id of its own (the commit's message). */
  copyGiven: (path: string, of: string) => `Give ${path} an id of its own: it was a copy of ${of}`,
  /** Settings: rendering outside Kuraa. */
  outside: 'Outside Kuraa',
  outsideAbout: 'For Pandoc or Quarto outside Kuraa: this filter (pandoc --lua-filter=kuraa-links.lua) turns links between documents into links to their files.',
  saveFilter: 'Save the Pandoc filter',
  /** Linked from: the documents that link to the open one. */
  linkedFrom: 'Linked from',
  noneLinks: 'No document links to this one.',
  noDocument: 'Open a document to see what links to it.',
  looking: 'Looking…',
  /** The list `[[` opens, said to a screen reader. */
  pickerLabel: 'Documents to link to',
  /** Link to document…: the selected words a link to a document. */
  linkDocument: 'Link to document…',
  linkDocumentHelp: 'Make the selected words a link to a document (with nothing selected, a link showing its title)',
  chooserPlaceholder: 'Find a document by its title',
  /** The `[[` list. */
  noMatch: 'No document by that name',
  noHeadingMatch: 'No heading by that name in it',
  byPath: (title: string) => `Linked to ${q(title)} by where it is: you may not change it, so it could not be given an id. The link works until it is moved.`,
  twice: (id: string, paths: string[]) => `More than one document has the id ${id} (${paths.join(', ')}): this link opens the first.`,
  /** Documents of other workspaces (0415): the chooser's choice of workspace, and the banner over an import. */
  thisWorkspace: 'This workspace',
  chooseWorkspace: 'Which workspace to link to a document of',
  importing: 'Importing…',
  noDocuments: 'No documents in it',
  importFailed: (why: string) => `It could not be imported: ${why}`,
  anotherWorkspace: 'another workspace',
  /** Where an import is, in a list of documents. */
  imported: 'Imported',
  importedFrom: (workspace: string) => `Imported from ${workspace}`,
  importedAbout: (workspace: string, path: string | null) =>
    `A copy of ${path ? q(path) : 'a document'} in ${workspace}, as it was then: it does not change when that does. Everyone in this workspace can read it`,
};
