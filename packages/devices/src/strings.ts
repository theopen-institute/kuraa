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

  sent: 'Sent from this workspace',
  sentNone: (label: string) => `Nothing sent from this workspace yet. Send a document from its Preview, with Send to ${label}.`,
  marks: (highlights: number, drawings: number) => [
    highlights ? `${highlights} ${highlights === 1 ? 'highlight' : 'highlights'}` : '',
    drawings ? `${drawings} ${drawings === 1 ? 'drawing' : 'drawings'}` : '',
  ].filter(Boolean).join(' · ') || 'No marks yet',
  notKept: (n: number) => `${n} not kept`,
  notKeptTitle: 'Marks made on the device that no comment of yours keeps yet: open the document to see them, and keep them in its Comments panel.',
  wholeWorkspace: 'The whole workspace',
  gone: 'no longer in the workspace',

  notebooks: 'Notebooks to bring in',
  notebooksNone: (label: string) => `None in the Kuraa folder. Put a notebook there on your ${label} to bring it in as a document.`,
  bringIn: 'Bring in',
  bringing: 'Bringing in…',
  broughtIn: (path: string) => `Made ${path.split('/').pop()}.`,
  open: 'Open',

  library: 'Library',
  libraryAbout: 'Everything on it. A document is read from it when you open it here, and never put in the workspace.',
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
