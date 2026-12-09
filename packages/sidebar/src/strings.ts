// The sidebar's words.

export const S = {
  /** What the sidebar is, to a screen reader: its frame's label, as the shell draws it (0417 §2). */
  surface: 'Sidebar',
  /** ＋ in the header: a new document at once. */
  newDocument: 'New document',
  /** ＋'s tooltip (0378): where the new document goes, a folder's name ('' the top level), and its keys. */
  newDocumentIn: (folder: string, keys: string) => (folder ? `New document in ${folder} (${keys})` : `New document (${keys})`),
  /** ▾ beside ＋: its menu, of a file of another kind, a folder, and what the views add (0156). */
  newMore: 'More: a new file or folder',
  /** At the header's right (0564; at its foot before, 0190): the sidebar put away. */
  hide: 'Hide the sidebar',
  /** At its foot (0564): whose window this is, where several people are signed in; pressed, their settings. */
  whoseWindow: (name: string) => `${name}’s window: Settings › You`,
  /** The view's name in the bar, a menu of the workspace's views (0232). */
  views: 'Show another view',
  /** Above one of your views (0429): the workspace what is done there goes into. */
  into: 'Into',
  /** Its tooltip: which, and that another may be chosen. */
  intoTip: (name: string) => `What you do here goes into ${name}: choose another workspace`,
  /** ‹ in the bar above Search (0190, 0276): back to the view it was opened over. */
  back: (first: string) => `Back to ${first}`,
  /** × in the search field: what is typed cleared (0156). */
  clearSearch: 'Clear the search',
};
