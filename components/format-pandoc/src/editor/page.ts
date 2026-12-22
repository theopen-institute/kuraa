// What format-pandoc's page half gives every surface showing its files (0428 §1, format-kit's `FormatPage`), beside its
// editor module: the Source view's look (CodeMirror's). Apart from the editor module, which does not import it, so that
// its contract (`/editor-contract`) is ProseMirror's alone. A type built on Pandoc's (R Markdown) has it through the
// service format-pandoc's page half offers (`format-pandoc.page`, 0426 step 6). The look is loaded as a Source view is
// first shown (0997): given as it comes.
import type { PandocPage } from '../editor-contract.js';

/** The service format-pandoc's page half offers (`format-pandoc.page` 1.0): its Source view's look. */
export const pandocPageService: PandocPage = {
  // Not drawn since 1008 (the form is the core's), and so nothing: there for a type built on it before.
  headerForm: () => ({ commit: async () => true, escape: () => false, destroy: () => undefined }),
  // The Source view's Markdown, as it comes (source.ts, with the page's CodeMirror).
  source: () => import('./source.js').then((m) => m.markdownSource()),
};
