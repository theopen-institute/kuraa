// What the Devices view and a device's document say.
export const S = {
  title: 'Devices',
  loading: 'Loading…',
  none: 'This version of Kuraa has no devices.',
  /** Where devices are paired: the words made a link to there (0183). */
  settingsPlace: 'Settings › Components › Devices',
  settingsPlaceTitle: 'Open Settings at Devices',
  notPaired: (labels: string) => `Pair your ${labels} in Settings › Components › Devices to see it here.`,
  account: (name: string) => `Paired with ${name}`,
  refresh: 'Look again',
  refreshing: 'Looking…',

  library: 'Library',
  filter: 'Filter by name',
  own: 'Kuraa’s folder',
  empty: 'Nothing here.',
  nothingFound: 'Nothing by that name.',
  documentPage: 'A document on your device',

  reading: (label: string) => `Reading from your ${label}…`,
  readFailed: (why: string) => `It could not be read: ${why}`,
  tryAgain: 'Try again',
  epub: 'An EPUB is not shown in Kuraa. Save a copy to read it elsewhere.',
  saveCopy: 'Save a copy…',
  page: (n: number) => `Page ${n}`,
  blankPage: 'Nothing on this page that Kuraa reads.',
  handwriting: 'Handwriting',
  notInWorkspace: (label: string) => `Read from your ${label}: not in the workspace.`,
};
