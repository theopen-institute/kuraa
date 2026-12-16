// What the fields form says of Pandoc's header (0766: the form is feature-ui's, its words for a header Pandoc's own).
import type { HeaderFormWords } from '@kuraa-writer/feature-ui/header-form';

export const HEADER_WORDS: HeaderFormWords = {
  title: 'Header',
  about: (name) => `${name} · what Pandoc reads from the top of the file`,
  empty: 'This document has no header yet.',
  emptyAbout: 'A header holds the title, authors and date, a bibliography, and settings for the PDF or web page Pandoc makes.',
  customAbout: 'A field of your own. Pandoc passes it to templates and filters.',
  yamlLabel: 'Header as YAML',
  discardAsk: 'The header has something that is not valid, so your changes to it cannot be saved. Discard them?',
  changedMeanwhile: 'Someone changed the header while this was open. Saving changes only the fields you changed.',
  overwriteAsk: 'Someone changed the header while you were editing it. Save yours over theirs?',
};
