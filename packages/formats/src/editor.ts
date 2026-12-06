// The editor modules for the standard document types, and the view modules for
// the standard shown types (0198, 0209, 0219), by type id: what each format does in
// the client. Browser only; the host never loads this.
import type { FormatEditor, FormatView } from '@kuraa-writer/editor-kit';
import { pandocEditor } from '@kuraa-writer/format-pandoc/editor';
import { rmarkdownEditor } from '@kuraa-writer/format-rmarkdown/editor';
import { textEditor } from '@kuraa-writer/format-text/editor';
import { pdfView } from '@kuraa-writer/format-pdf/view';
import { imageView } from '@kuraa-writer/format-image/view';
import { officeView } from '@kuraa-writer/office/view';

export const standardEditors: Record<string, FormatEditor> = {
  'pandoc-markdown': pandocEditor,
  rmarkdown: rmarkdownEditor,
  text: textEditor,
};

export const standardViews: Record<string, FormatView> = {
  pdf: pdfView,
  image: imageView,
  office: officeView,
};
