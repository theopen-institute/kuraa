// References' words, in its panel (Settings › Components › Library, under Library sources: 0667).
export const S = {
  label: 'Library sources',
  about: 'For citing with @ and browsing in the Library.',
  noSources: 'No reference library here. They open on a computer of yours.',
  noKey: (label: string) => `Add your ${label} key:`,
  addKey: (label: string) => `${label}’s key ›`,
  libraries: 'Searched when you type @',
  librariesAbout: 'What you cite is copied into the workspace’s bibliography.',
  writes: (source: string) => `Written back to ${source}`,
  edits: (_source: string) => 'Edit its notes from the Library',
  marks: (_source: string) => 'Save marks made on its PDFs on your devices',
  access: (l: { notes: boolean; write: boolean }) => (l.write ? 'can read and change it' : l.notes ? 'can read it, notes too' : 'can read it'),
  cannotRead: 'your key can’t read it',
  copy: (n: number, when: string) => `${n.toLocaleString()} ${n === 1 ? 'item' : 'items'}, updated ${when}`,
  copying: 'copying…',
  updateNow: 'Update now',
  updating: 'Updating…',
};

/** A time: hours and minutes if today, the date and time otherwise. */
export const when = (iso: string) => {
  const d = new Date(iso);
  return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : d.toLocaleString();
};
