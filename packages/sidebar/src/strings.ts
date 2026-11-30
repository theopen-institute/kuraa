// The sidebar's words.

export const S = {
  /** What the sidebar is, to a screen reader, with a workspace open, and with none. */
  label: 'Files',
  workspaces: 'Workspaces',
  /** ＋ in the header: a new document at once. */
  newDocument: 'New document',
  /** The workspace's tile, the sidebar put away (0183): what it does, and where. */
  newDocumentIn: (workspace: string) => `New document in ${workspace}`,
  /** ▾ beside ＋: its menu, of a file of another kind, a folder, what the views add, and Settings (0156). */
  newMore: 'More: a new file or folder, Settings',
  /** × in the search field: what is typed cleared (0156). */
  clearSearch: 'Clear the search',
  /** The strip of the views' icons down the far left (0176), with more than one. */
  views: 'Ways of seeing the files',
};
