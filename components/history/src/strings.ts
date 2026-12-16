// History's words.
const quote = (s: string) => `“${s}”`;
const count = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

export const S = {
  title: 'History',
  openFile: 'Open a file to see its history.',
  merged: 'Work from elsewhere combined',
  saved: 'Saved',
  savedParts: (parts: string) => `Saved: ${parts}`,
  latest: ' · latest',
  saves: (n: number, parts: string) => `${count(n, 'save', 'saves')}${parts ? `: ${parts}` : ''}`,
  more: (shown: string, n: number) => `${shown} and ${n} more`,
  notKept: (who: string) => `Changes by ${who || 'someone'}, not kept`,
  /** Saving a version by name. */
  saveVersion: 'Save version…',
  namePrompt: 'Name this version',
  defaultName: (title: string) => `${title}, ${new Date().toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' })}`,
  save: 'Save version',
  savedVersion: (name: string) => `Saved version ${quote(name)}.`,
};

/** When, as the list says it: the time for today, else the date and time. */
export const when = (iso: string) => {
  const d = new Date(iso);
  return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString() : d.toLocaleString();
};
