// References' words, in its panel (Settings › Components › You › Reference libraries).
export const S = {
  label: 'Reference libraries',
  about: 'Your reference libraries, for citing with @ and browsing in the Library: each source’s key, and which of its libraries are searched. What you choose here follows you to each of your computers; each key stays on the computer it is given to unless you share it.',
  noSources: 'No reference library can be reached here: Kuraa reaches Zotero on a computer of yours.',
  noKey: (label: string) => `Add your ${label} key to see its libraries:`,
  addKey: (label: string) => `${label}’s key ›`,
  libraries: 'Searched when you type @',
  librariesAbout: 'What you cite is copied into the workspace’s bibliography (.kuraa/references.json, read with every document), so anyone renders it, with or without your library.',
  writes: (source: string) => `Written back to ${source}`,
  edits: (source: string) => `Edit its notes from the Library (each change goes to ${source})`,
  marks: (source: string) => `Write what you mark on its PDFs on your devices to ${source}, as their annotations`,
  access: (l: { notes: boolean; write: boolean }) => (l.write ? 'can read and change it' : l.notes ? 'can read it, notes too' : 'can read it'),
  cannotRead: 'your key cannot read it',
  copy: (n: number, when: string) => `${n.toLocaleString()} ${n === 1 ? 'item' : 'items'} on this computer, up to date ${when}`,
  copying: 'being copied to this computer…',
  updateNow: 'Update now',
  updating: 'Updating…',
};

/** A time: hours and minutes if today, the date and time otherwise. */
export const when = (iso: string) => {
  const d = new Date(iso);
  return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : d.toLocaleString();
};
