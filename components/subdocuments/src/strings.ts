// What Documents in documents says (0147), in one place, as the client's strings are.
const q = (s: string) => `‘${s}’`;

export const S = {
  helpGroup: 'Documents in documents',
  /** A document's menu in the file tree, and a folder's (0192). */
  newInside: 'New document inside',
  addText: 'Add text to this folder',
  showFolder: 'Show what is in it',
  split: 'Split at cursor',
  splitHere: 'Split here',
  splitHelp: 'Move what follows the cursor into a new document',
  merge: 'Merge with next',
  /** Several chosen together in the tree (1112). */
  mergeChosen: (n: number) => `Merge ${n} documents`,
  /** Asking, and saying what happened. */
  splitTitleAsk: 'Title of the new document',
  splitOk: 'Split',
  splitStart: 'Put the cursor where the new document should begin, after some text.',
  splitEmpty: 'Nothing follows the cursor.',
  splitDone: (title: string) => `Split. ${q(title)} follows this document.`,
  splitNotSaved: (why: string) => `Not split: ${why}`,
  splitChanged: (title: string) => `${q(title)} was made, but the text is still here too, as it changed meanwhile. Delete it here.`,
  mergeNothing: 'No document follows this one.',
  /** A folder after it (1155). */
  mergeFolderAsk: (n: number, folder: string) => `Merge ${n === 1 ? 'the document' : `the ${n} documents`} in ${q(folder)} into this document? Their text is added at the end, in the list’s order, and they are deleted.`,
  mergeFolderDone: (n: number, folder: string) => `Merged ${n === 1 ? 'one document' : `${n} documents`} from ${q(folder)} into this document.`,
  mergeAsk: (next: string) => `Merge ${q(next)} into this document? Its text is added at the end, and ${q(next)} is deleted.`,
  mergeOk: 'Merge',
  mergeDone: (next: string) => `Merged ${q(next)} into this document.`,
  mergeChosenAsk: (n: number, into: string) => `Merge ${n === 1 ? 'the other document' : `the other ${n} documents`} into ${q(into)}? Their text is added at its end, in the list’s order, and they are deleted.`,
  mergeChosenDone: (n: number, into: string) => `Merged ${n === 1 ? 'one document' : `${n} documents`} into ${q(into)}.`,
  mergeNotOpen: 'Open the document, then try again.',
  /** At a seam between two documents in the Text view (0192). */
  join: 'Join',
  joinTitle: 'Join this document to the one above',
  joinNotNext: 'These two are not neighbours. Merge from the file tree instead.',
  folderHasText: (folder: string) => `${folder} has a text of its own already.`,
  nested: (title: string) => `${q(title)} has documents in it now.`,
};
