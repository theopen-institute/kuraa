// The personal backup's words, in its panel (Settings › Components).
export const S = {
  label: 'Personal backup',
  /** What a backup holds, said where one is added (0757): what you read, as it is, readable by whoever reads the repository. */
  forThis: 'Backups of the open workspace. Anyone who can read a backup’s repository can read everything you can here.',
  noWorkspace: 'Open a workspace first.',
  notHere: 'Add backups in the desktop app on a computer of yours.',
  syncing: 'syncing…',
  behind: 'not up to date',
  upToDate: (t: string) => `up to date ${t}`,
  notYet: 'not yet',
  address: (label: string) => `The address for the ${label.toLowerCase()}`,
  add: 'Add',
  remove: 'Remove',
  cancel: 'Cancel',
  /** Removing a backup whose repository Kuraa made (0544): asked first, its repository kept unless ticked. */
  removeAsk: (url: string) => `Remove the backup at ${url}?`,
  alsoDelete: (site: string) => `Also delete its repository on ${site}`,
  deleteNote: 'Your workspace here is not touched. GitHub keeps a deleted repository for 90 days.',
  removeAndDelete: 'Remove and delete',
  /** What git itself said about a sync that did not go through, folded away. */
  details: 'Details',
};
