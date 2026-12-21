// format-pandoc's editor contract (0003, 0428 §7): its extension point in the editor, what a type built on its contract
// (`@kuraa-writer/format-pandoc/contract`) does there: Pandoc's editor module with its own fences, keys, cues and nodes'
// looks (`createPandocEditor`). Published and shared with the page alone, at the same point (`format-pandoc.extension`):
// it imports ProseMirror's editor packages, which a host half never loads.
//
// And its page service's name and type (`format-pandoc.page`, 0426 step 6): the header's form and the Source view's look
// of a type built on Pandoc's (R Markdown's), drawn by format-pandoc's own code (Vue and CodeMirror, which this module
// does not import), asked for by its token from a format's page context (`ctx.service(PANDOC_PAGE)`).
import { serviceToken, type DocumentType, type HeaderForm, type HeaderFormContext } from '@kuraa-writer/format-kit';

export { createPandocEditor, insertNode, pandocEditor, pandocViews, type PandocEditorExtension } from './editor/index.js';

/** `format-pandoc.page` 1.x, a service point: format-pandoc's page service, which its page half offers (`FormatPage.services`). @since format-pandoc.page 1.0 */
export const PANDOC_PAGE = serviceToken<PandocPage>('format-pandoc.page', 1);

/**
 * format-pandoc's page service (`format-pandoc.page` 1.0): what its page half draws for a type built on Pandoc's
 * Markdown, so that the type's own page half gives them without a copy of format-pandoc's code. What it draws is
 * format-pandoc's, under its own classes and styled by its `styles`; the header's form is feature-ui's, in Pandoc's words (0766).
 * @since format-pandoc.page 1.0
 */
export interface PandocPage {
  /**
   * The header's form (Settings › Document) for a document of this type, of its header's fields (Pandoc's, and the
   * type's own after them), drawn into `element` against the open document's header: a format's `headerForm`.
   */
  headerForm(type: DocumentType, element: HTMLElement, ctx: HeaderFormContext): HeaderForm;
  /**
   * The Source view's look of Pandoc's Markdown (a CodeMirror `Extension`, the page's, or a promise of one, as it comes
   * since 0997): a format's `source`.
   */
  source(): unknown;
}
