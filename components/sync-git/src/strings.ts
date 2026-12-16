// The personal backup's words, in its panel (Settings › Components).
export const S = {
  label: 'Personal backup',
  /** What a backup holds, said where one is added (0757): what you read, as it is, readable by whoever reads the repository. */
  forThis: 'Backups of the workspace open now. Each of your computers copies to them when it opens the workspace. A backup holds what you read here as it is: whoever can read its repository reads it, others’ work among it.',
  noWorkspace: 'Open a workspace to add a backup of it.',
  notHere: 'This host can’t keep backups: add them in the desktop app on a computer of yours.',
  syncing: 'syncing…',
  behind: 'not up to date',
  upToDate: (t: string) => `up to date ${t}`,
  notYet: 'not yet',
  address: (label: string) => `The address for the ${label.toLowerCase()}`,
  add: 'Add',
  remove: 'Remove',
  cancel: 'Cancel',
  /** Removing a backup whose repository Kuraa made (0544): asked first, its repository kept unless ticked. */
  removeAsk: (url: string) => `Remove the backup at ${url}? Your computers stop copying to it.`,
  alsoDelete: (site: string) => `Also delete its repository on ${site}`,
  deleteNote: 'Kuraa made this repository for this workspace, so it may delete it: that one alone, and only while it is private and shared with no one. Your workspace here is not touched. GitHub keeps a deleted repository for 90 days, to restore from your account’s Settings › Repositories.',
  removeAndDelete: 'Remove and delete',
  /** What git itself said about a sync that did not go through, folded away. */
  details: 'Details',
};
