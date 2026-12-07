// The standard formats' page halves (0428 §1), as each format's component gives its own (its manifest's page module):
// what each does in the page, its editor module or view module (0198, 0209, 0219) and the neutral members (the header's
// form, the languages, the Source view's look). Browser only; the host never loads this.
import type { EditorFormat } from '@kuraa-writer/prosemirror-kit';
import pandocPage from '@kuraa-writer/format-pandoc/page-half';
import rmarkdownPage from '@kuraa-writer/format-rmarkdown/page-half';
import textPage from '@kuraa-writer/format-text/page-half';
import pdfPage from '@kuraa-writer/format-pdf/page-half';
import imagePage from '@kuraa-writer/format-image/page-half';
import epubPage from '@kuraa-writer/format-epub/page-half';
import officePage from '@kuraa-writer/format-office/page-half';

export const standardPages: EditorFormat[] = [pandocPage, rmarkdownPage, textPage, pdfPage, imagePage, epubPage, officePage];
