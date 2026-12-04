// One text (docs/decisions/0148-a-folder-as-one-text.md): a folder's documents, all
// through it, as one text to write in, each where the file tree has it. Its
// host half only names it: what it shows is navigation's (the files, their
// order, folders' own texts), and each document is edited in its own room, by
// the core's own editor (`mountEditor`).
import { defineFeature } from '@kuraa/feature-kit/host';
import { S } from './strings.js';

export { nextDocument, sections, type Section } from './sections.js';

export const oneTextFeature = defineFeature({
  id: 'onetext',
  label: S.label,
  description: S.description,
  onByDefault: true,
});

// Its manifest's host module (0332): the feature, as a component from elsewhere gives one.
export default oneTextFeature;
