// What Templates says (0211), in one place, as the client's strings are.
const q = (s: string) => `‘${s}’`;

export const S = {
  helpGroup: 'Templates',
  /** A folder's menu, and the top level's (＋). */
  newFromTemplate: 'New from template…',
  makeFolder: 'Use as templates folder',
  unmakeFolder: 'Stop using as templates folder',
  unmakeAsk: (name: string) => `Stop using ${q(name)} as a templates folder? Its documents stay.`,
  unmakeOk: 'Stop using',
  madeFolder: (name: string) => `${q(name)} is a templates folder. New documents fill in {{date}}, {{name}} and {{folder}}.`,
  /** A folder's menu, and the top level's: the template its new documents begin with (step 2). */
  chooseDefault: 'Template for new documents…',
  defaultHeading: (where: string | null) => (where ? `New documents in ${q(where)} begin with` : 'New documents at the top level begin with'),
  blank: 'A blank document',
  /** First in an inner folder's list (1110): what the nearest folder above that has a choice begins its new documents with. */
  asAbove: (where: string | null, title: string) => `As ${where ? `in ${q(where)}` : 'at the top level'}: ${title}`,
  save: 'Save',
  defaultSet: (template: string, where: string | null) => `New documents ${where ? `in ${q(where)}` : 'at the top level'} begin with ${q(template)}.`,
  defaultCleared: (where: string | null) => `New documents ${where ? `in ${q(where)}` : 'at the top level'} are blank.`,
  /** A document's menu. */
  saveAsTemplate: 'Save as template',
  saved: (title: string, folder: string) => `Saved ${q(title)} as a template, in ${q(folder)}.`,
  /** The templates folder's mark in the file tree. */
  mark: 'Templates folder',
  /** The dialog. */
  heading: (where: string | null) => (where ? `New from template in ${q(where)}` : 'New from template'),
  chooseTemplate: 'Template',
  /** The shapes offered after the templates (0591 §2): a document begun with what its shape requires. */
  shapesGroup: 'Shapes',
  titleLabel: 'Title',
  titlePlaceholder: 'Title of the new document',
  savedAs: 'Saved as',
  none: 'No templates yet. Use Save as template in a document’s menu.',
  needsTitle: 'Give it a title.',
  needsTemplate: 'Choose a template.',
  create: 'Create',
  cancel: 'Cancel',
  loading: 'Finding templates…',
  /** The host's words. */
  notTemplate: (path: string) => `${path} is not a template here.`,
  notShape: (id: string) => `${id} is not a shape here.`,
  alreadyFolder: (folder: string) => `${folder} is a templates folder already.`,
  notFolder: (folder: string) => `${folder} is not a templates folder.`,
  topLevel: 'Only a folder can hold templates.',
  /** The folder Save as template makes where there is none. */
  defaultFolder: 'Templates',
};
