// The fields form's words (0766: format-pandoc's header form until then, the client's `S.header` until 0298). Those that
// say what the fields are and where they are kept are the form's user's (`HeaderFormWords`): a format's header (Pandoc's
// says "header" and what Pandoc reads), or a file's fields kept in it or beside it (the core's, for any file).
export const S = {
  keptOnClose: 'Saved when you close Settings',
  fixToKeep: 'Fix this to keep your changes',
  add: 'Add a field',
  discard: 'Discard changes',
  notSaved: (why: string) => `Not saved: ${why.replace(/[.\s]+$/, '')}. Discard your changes?`,
  editAs: 'Edit as',
  fields: 'Fields',
  yaml: 'YAML',
  search: 'Search fields, or type a new name',
  searchLabel: 'Search fields',
  addCustom: (key: string) => `Add “${key}”`,
  noMatch: 'No field matches. A new name starts with a letter.',
  datePlaceholder: '2026-01-31, or January 2026',
  today: 'Today',
  yes: 'Yes',
  no: 'No',
  asYaml: (list: boolean) => `Edited as YAML: it has more than ${list ? 'lines of text' : 'one value'}.`,
  own: 'A field of your own.',
  removeField: (label: string) => `Remove ${label}`,
  addField: '＋ Add a field…',
  saveMine: 'Save mine',
  needs: (labels: string[]) => `A document needs a ${labels.join(' and a ')}.`,
  notFields: 'These can only be edited as YAML.',
  removeOne: 'Remove this one',
  removeItem: (label: string, n: number) => `Remove ${label} ${n}`,
  item: (label: string, n: number) => `${label} ${n}`,
  another: '＋ Another',
};

/** What the form says of the fields it edits: what they are called, and where they are kept. */
export interface HeaderFormWords {
  /** Its heading: 'Header', 'Fields'. */
  title: string;
  /** Under the heading, of the file by its name: what the fields are, or where they are kept. */
  about(name: string): string;
  /** Where there are none yet, and what they would hold. */
  empty: string;
  emptyAbout: string;
  /** Of a field named by the person, not one the form knows. */
  customAbout: string;
  /** The YAML box, to a screen reader. */
  yamlLabel: string;
  /** Asked where what was changed cannot be written. */
  discardAsk: string;
  /** Said where someone else changed them while the form was open. */
  changedMeanwhile: string;
  /** Asked before writing them whole over someone else's change. */
  overwriteAsk: string;
}

/** The words for fields of any file, kept in it or beside it. */
export const FIELDS_WORDS: HeaderFormWords = {
  title: 'Fields',
  about: (name) => `${name} · what describes it`,
  empty: 'No fields yet.',
  emptyAbout: 'Fields describe a file: its status, author, date.',
  customAbout: 'A field of your own.',
  yamlLabel: 'Fields as YAML',
  discardAsk: 'A field is not valid, so your changes can’t be saved. Discard them?',
  changedMeanwhile: 'Someone changed the fields meanwhile. Saving changes only your fields.',
  overwriteAsk: 'Someone changed the fields meanwhile. Save yours over theirs?',
};

/** Back, as the client says it. */
export const BACK = 'Back';
