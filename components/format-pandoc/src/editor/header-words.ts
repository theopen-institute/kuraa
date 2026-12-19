// What the fields form says of Pandoc's header (0766: the form is feature-ui's, its words for a header Pandoc's own).
import type { HeaderFormWords } from '@kuraa-writer/feature-ui/header-form';

export const HEADER_WORDS: HeaderFormWords = {
  title: 'Header',
  about: (name) => `${name} · what Pandoc reads from the top of the file`,
  empty: 'This document has no header yet.',
  emptyAbout: 'The title, authors, date, bibliography and export settings.',
  customAbout: 'A field of your own. Pandoc passes it to templates and filters.',
  yamlLabel: 'Header as YAML',
  discardAsk: 'The header is not valid, so your changes can’t be saved. Discard them?',
  changedMeanwhile: 'Someone changed the header meanwhile. Saving changes only your fields.',
  overwriteAsk: 'Someone changed the header meanwhile. Save yours over theirs?',
};
