// What Templates says (0211), in one place, as the client's strings are.
const q = (s: string) => `‘${s}’`;

export const S = {
  label: 'Templates',
  description: 'Documents to start new ones from: a templates folder\'s documents, copied with the title you give. Make any folder a templates folder from its menu, or save a document as a template.',
  helpGroup: 'Templates',
  /** A folder's menu, and the top level's (＋). */
  newFromTemplate: 'New from template…',
  makeFolder: 'Use as templates folder',
  unmakeFolder: 'Stop using as templates folder',
  unmakeAsk: (name: string) => `Stop using ${q(name)} as a templates folder? Its documents stay as they are; they are no longer offered as templates.`,
  unmakeOk: 'Stop using',
  madeFolder: (name: string) => `${q(name)} is a templates folder: its documents are offered by New from template.`,
  /** A folder's menu, and the top level's: the template its new documents begin with (step 2). */
  chooseDefault: 'Template for new documents…',
  defaultHeading: (where: string | null) => (where ? `New documents in ${q(where)} begin with` : 'New documents at the top level begin with'),
  defaultNote: 'A new document here (＋, New document) begins with the template’s text, its title left for you to type. New file… still makes a blank one.',
  blank: 'Nothing: a blank document',
  save: 'Save',
  defaultSet: (template: string, where: string | null) => `New documents ${where ? `in ${q(where)}` : 'at the top level'} begin with ${q(template)}.`,
  defaultCleared: (where: string | null) => `New documents ${where ? `in ${q(where)}` : 'at the top level'} are blank.`,
  /** A document's menu. */
  saveAsTemplate: 'Save as template',
  saved: (title: string, folder: string) => `Saved ${q(title)} as a template, in ${q(folder)}.`,
  /** The templates folder's mark in the file tree. */
  mark: 'Templates folder: its documents are templates',
  /** The dialog. */
  heading: (where: string | null) => (where ? `New from template in ${q(where)}` : 'New from template'),
  chooseTemplate: 'Template',
  titleLabel: 'Title',
  titlePlaceholder: 'Title of the new document',
  savedAs: 'Saved as',
  none: 'No templates yet. Make a folder a templates folder from its menu (Use as templates folder), or save a document as a template from its menu; its documents are then offered here.',
  needsTitle: 'Give the new document a title.',
  needsTemplate: 'Choose a template.',
  create: 'Create',
  cancel: 'Cancel',
  loading: 'Finding templates…',
  /** The host's words. */
  notTemplate: (path: string) => `${path} is not a template here.`,
  alreadyFolder: (folder: string) => `${folder} is a templates folder already.`,
  notFolder: (folder: string) => `${folder} is not a templates folder.`,
  topLevel: 'The top level cannot be a templates folder: make a folder for them.',
  /** The folder Save as template makes where there is none. */
  defaultFolder: 'Templates',
};
