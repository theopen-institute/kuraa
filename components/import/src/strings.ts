// Import's words.

export const S = {
  label: 'Import',
  menu: 'Import…',
  heading: (into: string | null) => (into ? `Import into “${into}”` : 'Import'),
  /** What can be dropped or chosen, listed under the drop area: each kind's name and how to give one. */
  kindsHeading: 'You can import',
  ownKinds: [
    { name: 'Documents', hint: 'Word, OpenDocument, RTF, EPUB or HTML' },
    { name: 'Scrivener', hint: 'A project, or a .zip of one' },
  ],
  /** Last in the list (0571): what is none of those kinds. */
  anyOther: { name: 'Any other file', hint: 'A PDF, a picture, a recording: added as it is' },
  /** One line for every kind: what an import makes, and what is added as it is (0571). */
  makes: 'Each of these becomes a new folder of documents. Any other file, or several files at once, is added to the folder as it is.',
  drop: 'Drop files or a folder here',
  or: 'or',
  chooseFile: 'Choose files…',
  chooseProject: 'Choose a Scrivener project…',
  chooseFolder: 'Choose a folder…',
  chosenWord: (name: string) => `“${name}”, a document`,
  chosenProject: (name: string, files: number) => `“${name}”, a Scrivener project (${files.toLocaleString()} files to send)`,
  chosenSource: (name: string, label: string, files: number) => `“${name}”, ${label} (${files.toLocaleString()} ${files === 1 ? 'file' : 'files'} to send)`,
  other: 'Choose another',
  /** One thing that could be made documents of (0571): made so, or added as it is. */
  how: 'What to do with it',
  howMake: 'Make documents of it, in a new folder',
  howKeep: 'Add it as it is',
  keepInstead: 'Add it as it is instead',
  split: 'Make a document of',
  splits: { chapters: 'Each chapter (Heading 1)', sections: 'Each section (Heading 2), chapters as folders', none: 'The whole file' } as Record<string, string>,
  import: 'Import',
  add: 'Add',
  cancel: 'Cancel',
  close: 'Close',
  open: 'Open it',
  sending: (done: number, total: number) => `Sending… ${done.toLocaleString()} of ${total.toLocaleString()}`,
  importing: 'Making the folder… (a long project takes a minute)',
  made: (folder: string) => `Made “${folder}”`,
  counts: (r: { documents: number; folders: number; images: number; others: number; comments?: number }) => [
    `${r.documents.toLocaleString()} ${r.documents === 1 ? 'document' : 'documents'}`,
    r.folders > 1 ? `${(r.folders - 1).toLocaleString()} ${r.folders === 2 ? 'folder' : 'folders'} in it` : null,
    r.images ? `${r.images.toLocaleString()} ${r.images === 1 ? 'image' : 'images'}` : null,
    r.others ? `${r.others.toLocaleString()} other ${r.others === 1 ? 'file' : 'files'}` : null,
    r.comments ? `${r.comments.toLocaleString()} ${r.comments === 1 ? 'comment' : 'comments'}` : null,
  ].filter(Boolean).join(', ') + '.',
  commentsShown: 'Its comments show where Annotations is on (Settings › Components).',
  left: 'Not brought:',
  big: 'This is larger than 1 GB, the most one import may send.',
};
