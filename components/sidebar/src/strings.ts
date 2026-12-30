// The sidebar's words.

export const S = {
  /** What the sidebar is, to a screen reader: its frame's label, as the shell draws it (0417 §2). */
  surface: 'Sidebar',
  /** ＋ in the header: a new document at once. */
  newDocument: 'New document',
  /** ＋'s tooltip (0378): where the new document goes, a folder's name ('' the top level), and its keys. */
  newDocumentIn: (folder: string, keys: string) => (folder ? `New document in ${folder} (${keys})` : `New document (${keys})`),
  /** The view's name, a menu of what ＋ makes besides a document: a file of another kind, a folder, what the views add (0156, 0568). */
  newMore: 'New file or folder',
  /** The view's name, a menu of the workspace's views and what ＋ makes (0568). */
  viewsAndNew: 'Views, and new files',
  /** At the foot's right (0565; at the header's right, 0564; at the foot's left, 0190): the sidebar put away. */
  hide: 'Hide the sidebar',
  /** The gear at the top line's right (0590): Settings, opened at the open workspace. */
  settings: 'Settings',
  /** The view's name in the bar, a menu of the workspace's views (0232). */
  views: 'Show another view',
  /** Above one of your views (0429): the workspace what is done there goes into. */
  into: 'Into',
  /** Its tooltip: which, and that another may be chosen. */
  intoTip: (name: string) => `Goes into ${name}. Click to choose another workspace.`,
  /** ‹ in the bar above Search (0190, 0276): back to the view it was opened over. */
  back: (first: string) => `Back to ${first}`,
  /** The field built in above a notes workspace's files (1108), where Return makes a note of what is typed. */
  searchOrMake: 'Search or create',
  /** × in the search field: what is typed cleared (0156). */
  clearSearch: 'Clear the search',
};
