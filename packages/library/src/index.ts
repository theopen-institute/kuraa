// The Library (docs/decisions/0173-reference-libraries.md, step 2): your
// reference libraries (Zotero), browsed in the sidebar: their collections, an
// item's details, and Cite, which puts it in the document last written in, as
// typing @ does. A feature with a client half only: the libraries are the
// core's (reference sources, reached with your own key); this, its host half,
// says what it is and that it is on by default.
import { defineFeature } from '@kuraa/feature-kit/host';

export const libraryFeature = defineFeature({
  id: 'library',
  label: 'Library',
  description: 'Your reference libraries (Zotero), browsed in the sidebar, to cite from.',
  onByDefault: true,
});
