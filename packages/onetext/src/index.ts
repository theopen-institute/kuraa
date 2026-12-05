// One text (docs/decisions/0148-a-folder-as-one-text.md): a folder's documents, all
// through it, as one text to write in, each where the file tree has it. A feature with a page half alone (0417 §4):
// its name and its being on by default are its manifest's; what it shows is navigation's (the files, their order,
// folders' own texts), and each document is edited in its own room, by the core's own editor (`mountEditor`). This
// module is its package's own: how a folder's documents are cut into sections, for whoever reads them.
export { nextDocument, sections, type Section } from './sections.js';
