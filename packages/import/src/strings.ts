// Import's words.

/** `a, b or c`. */
const anyOf = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} or ${xs.at(-1)}`);

export const S = {
  label: 'Import',
  menu: 'Import…',
  heading: (into: string | null) => (into ? `Import into “${into}”` : 'Import'),
  intro: 'A Word document becomes a folder of documents, one for each chapter. A Scrivener project becomes a folder as its binder is, with each document’s synopsis, label, status, keywords and comments, and what goes in its book.',
  /** What can be dropped, with the kinds other components bring (0194: 'a Notion export'). */
  drop: (more: string[]) => `Drop ${anyOf(['a Word document', 'a Scrivener project', ...more])} here`,
  or: 'or',
  chooseFile: 'Choose a file…',
  chooseProject: 'Choose a Scrivener project…',
  chooseFolder: 'Choose a folder…',
  kinds: 'Word (.docx), OpenDocument (.odt), RTF, EPUB or HTML; a Scrivener project, or a .zip of one.',
  notOne: (more: string[]) => `That is not ${anyOf(['a Word document', 'a Scrivener project', ...more])}.`,
  chosenWord: (name: string) => `“${name}”, a document`,
  chosenProject: (name: string, files: number) => `“${name}”, a Scrivener project (${files.toLocaleString()} files to send)`,
  chosenSource: (name: string, label: string, files: number) => `“${name}”, ${label} (${files.toLocaleString()} ${files === 1 ? 'file' : 'files'} to send)`,
  other: 'Choose another',
  split: 'Make a document of',
  splits: { chapters: 'Each chapter (Heading 1)', sections: 'Each section (Heading 2), chapters as folders', none: 'The whole file' } as Record<string, string>,
  import: 'Import',
  cancel: 'Cancel',
  close: 'Close',
  open: 'Open it',
  sending: (done: number, total: number) => `Sending… ${done.toLocaleString()} of ${total.toLocaleString()}`,
  importing: 'Making the folder… (each text converted; a long project takes a minute)',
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
  /** Devices (0181, step 5): notebooks put in the Kuraa folder on a tablet, each brought in as a document. */
  fromDevice: (label: string) => `From your ${label}`,
  fromDeviceAbout: (label: string) => `Notebooks you put in the Kuraa folder on your ${label}, each as a new document: its typed text, and its handwriting as drawings.`,
  bringIn: 'Bring in',
  bringing: 'Bringing in…',
  broughtIn: (path: string) => `Made ${path.split('/').pop()}.`,
  noneOnDevice: (label: string) => `No notebooks in the Kuraa folder on your ${label}: put one there to bring it in.`,
  big: 'This is larger than 1 GB, the most one import may send.',
};
