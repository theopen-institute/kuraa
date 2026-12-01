// What Documents in documents says (0147), in one place, as the client's strings are.
const q = (s: string) => `‘${s}’`;

export const S = {
  label: 'Documents in documents',
  description: 'A document can have documents in it, and a folder text of its own (its index.md, shown as the folder). Split a document at the cursor, or merge one with the next.',
  helpGroup: 'Documents in documents',
  /** A document's menu in the file tree, and a folder's (0192). */
  newInside: 'New document inside',
  addText: 'Add text to this folder',
  showFolder: 'Show what is in it',
  split: 'Split at cursor',
  splitHelp: 'Split the document at the cursor: what follows goes into a new document after it (a selection becomes its title)',
  merge: 'Merge with next document',
  /** Asking, and saying what happened. */
  splitTitleAsk: 'Title of the new document (what follows the cursor goes into it)',
  splitOk: 'Split',
  splitStart: 'Put the cursor in the text, after where the new document should begin: something has to stay in this one.',
  splitEmpty: 'Nothing follows the cursor to put in a new document.',
  splitDone: (title: string) => `Split: what followed the cursor is now ${q(title)}, after this document.`,
  splitNotSaved: (why: string) => `Not split: ${why}`,
  splitChanged: (title: string) => `${q(title)} was made, but what followed the cursor was changed meanwhile, so it is still here too: take out what you moved.`,
  mergeNothing: 'No document follows this one in its folder to merge with it.',
  mergeAsk: (next: string) => `Merge ${q(next)} into this document? Its text is added at the end, under its title, and ${q(next)} is deleted (its history stays).`,
  mergeOk: 'Merge',
  mergeDone: (next: string) => `Merged ${q(next)} into this document.`,
  mergeNotOpen: 'The document could not be opened to merge into it. Try again once it is open.',
  /** At a seam between two documents in the Text view (0192). */
  join: 'Join',
  joinTitle: 'Join this document to the one above: one document, the one above',
  joinNotNext: 'These two are not next to each other in their folder: merge from the file tree instead.',
  folderHasText: (folder: string) => `${folder} has a text of its own already.`,
  nested: (title: string) => `${q(title)} has documents in it now.`,
};
