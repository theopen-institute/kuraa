// What a Pandoc type's page half gives every surface showing its files (0428 §1, format-kit's `FormatPage`), beside its
// editor module: the header's form (Vue) and the Source view's look (CodeMirror). Apart from the editor module, which
// imports neither, so that its contract (`/editor-contract`) is ProseMirror's alone.
import type { DocumentType, FormatPage } from '@kuraa-writer/format-kit';
import { mountHeaderForm } from './header-form/index.js';
import { markdownSource } from './source.js';

/** The header's form, of the type's header's fields (Pandoc's and an extension's), and the Source view's look. R Markdown's too. */
export function pandocPage(type: DocumentType): Pick<FormatPage, 'headerForm' | 'source'> {
  const spec = { fields: type.header?.fields ?? [], required: type.header?.required };
  return {
    headerForm: (element, ctx) => mountHeaderForm(spec, element, ctx),
    source: markdownSource,
  };
}
