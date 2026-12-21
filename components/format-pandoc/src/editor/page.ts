// What a Pandoc type's page half gives every surface showing its files (0428 §1, format-kit's `FormatPage`), beside its
// editor module: the header's form (Vue) and the Source view's look (CodeMirror). Apart from the editor module, which
// imports neither, so that its contract (`/editor-contract`) is ProseMirror's alone. A type built on Pandoc's (R Markdown)
// has both through the service format-pandoc's page half offers (`format-pandoc.page`, 0426 step 6), drawn by this code.
// The Source view's look is CodeMirror's, loaded as a Source view is first shown (0997): given as it comes.
import type { DocumentType, FormatPage } from '@kuraa-writer/format-kit';
import type { PandocPage } from '../editor-contract.js';
import { mountHeaderForm } from '@kuraa-writer/feature-ui/header-form';
import { HEADER_WORDS } from './header-words.js';

/** The Source view's Markdown, as it comes (source.ts, with the page's CodeMirror). */
const markdownSource = () => import('./source.js').then((m) => m.markdownSource());

/** The header's form, of a type's header's fields (Pandoc's and an extension's), drawn into `element`. */
const headerForm: PandocPage['headerForm'] = (type: DocumentType, element, ctx) => mountHeaderForm({ fields: type.header?.fields ?? [], required: type.header?.required }, element, ctx, HEADER_WORDS);

/** The service format-pandoc's page half offers (`format-pandoc.page` 1.0): its header's form and its Source view's look. */
export const pandocPageService: PandocPage = { headerForm, source: markdownSource };

/** Pandoc's own type's header's form and Source view's look. */
export function pandocPage(type: DocumentType): Pick<FormatPage, 'headerForm' | 'source'> {
  return {
    headerForm: (element, ctx) => headerForm(type, element, ctx),
    source: markdownSource,
  };
}
