// The personal backup's words, in its panel (Settings › Components › You).
export const S = {
  label: 'Personal backup',
  forThis: 'Backups of the workspace open now. Each of your computers copies to them when it opens the workspace.',
  noWorkspace: 'Open a workspace to add a backup of it.',
  notHere: 'This host can’t keep backups: add them in the desktop app on a computer of yours.',
  syncing: 'syncing…',
  behind: 'not up to date',
  upToDate: (t: string) => `up to date ${t}`,
  notYet: 'not yet',
  address: (label: string) => `The address for the ${label.toLowerCase()}`,
  add: 'Add',
  remove: 'Remove',
  /** What git itself said about a sync that did not go through, folded away. */
  details: 'Details',
};
