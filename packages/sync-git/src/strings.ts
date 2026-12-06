// The personal backup's words, in its panel (Settings › Components › You).
export const S = {
  label: 'Personal backup',
  forThis: 'Backups of the workspace open now, kept with your settings: each of your computers copies to them as it opens it.',
  noWorkspace: 'Open a workspace to add a backup of it.',
  notHere: 'Your backups are kept with your settings, which this host doesn’t keep: add them on a computer of yours that does (the desktop app).',
  syncing: 'syncing…',
  behind: 'not up to date',
  upToDate: (t: string) => `up to date ${t}`,
  notYet: 'not yet',
  address: (label: string) => `The address for the ${label.toLowerCase()}`,
  add: 'Add',
  remove: 'Remove',
};
