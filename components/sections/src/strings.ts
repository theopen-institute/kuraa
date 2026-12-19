// What Sections says (0685), in one place, as the client's strings are.
const q = (s: string) => `‘${s}’`;

export const S = {
  /** A folder's menu. */
  make: 'Make a section',
  unmake: 'No longer a section',
  /** The top level's menu (＋'s), and a folder's: a new folder, made a section (as Create document set… makes a set, 0571). */
  create: 'Create section…',
  createAsk: 'Name of the new section',
  createOk: 'Create',
  /** A name taken by a folder there already (a tester: the warning stayed, the dialog gone): asked again, the name kept. */
  createTaken: (name: string) => `There is a folder called ${name} already: another name for the new section`,
  /** The mark, said on pointing at the heading and to screen readers. */
  mark: 'Section',
  /** Refusals. */
  topLevel: 'The top level is no section: make one of a folder.',
  taken: (folder: string) => `There is a folder called ${folder} already`,
  notSection: (folder: string) => `${q(folder)} is not a section.`,
};
