// The sidebar's words.

export const S = {
  /** What the sidebar is, to a screen reader, with a workspace open, and with none. */
  label: 'Files',
  workspaces: 'Workspaces',
  /** ＋ in the header: a new document at once. */
  newDocument: 'New document',
  /** ＋'s tooltip (0378): where the new document goes, a folder's name ('' the top level), and its keys. */
  newDocumentIn: (folder: string, keys: string) => (folder ? `New document in ${folder} (${keys})` : `New document (${keys})`),
  /** ▾ beside ＋: its menu, of a file of another kind, a folder, and what the views add (0156). */
  newMore: 'More: a new file or folder',
  /** ⚙ at the sidebar's foot, at its right (0186, 0190). */
  settings: 'Settings',
  /** At the sidebar's foot, at its left (0190): the sidebar put away. */
  hide: 'Hide the sidebar',
  /** The view's name in the bar, a menu of the views (0232). */
  views: 'Show another view',
  /** ‹ in the bar above Search (0190, 0276): back to the view it was opened over. */
  back: (first: string) => `Back to ${first}`,
  /** × in the search field: what is typed cleared (0156). */
  clearSearch: 'Clear the search',
};
