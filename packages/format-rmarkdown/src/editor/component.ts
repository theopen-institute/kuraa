// The format as a component (0333): its page half (its manifest's page module), the type and its editor module; the
// header's form and the Source view's look are Pandoc's (0428 §1), drawn by format-pandoc's page service
// (`format-pandoc.page`, 0426 step 6), asked for by name as a component asks for another's service, so that nothing
// format-pandoc draws is bundled here or drawn outside its own prefix.
import type { HeaderForm } from '@kuraa-writer/format-kit';
import { defineFormat } from '@kuraa-writer/format-kit/prosemirror';
import { PANDOC_PAGE, type PandocPage } from '@kuraa-writer/format-pandoc/editor-contract';
import { rmarkdown } from '../index.js';
import { rmarkdownEditor } from './index.js';

/** Where format-pandoc offers no page service (not here): a form that draws nothing and keeps nothing. */
const NO_FORM: HeaderForm = { commit: async () => true, escape: () => false, destroy: () => undefined };

export default defineFormat({
  type: rmarkdown,
  editor: rmarkdownEditor,
  headerForm: (element, ctx) => ctx.service<PandocPage>(PANDOC_PAGE)?.headerForm(rmarkdown, element, ctx) ?? NO_FORM,
  source: (ctx) => ctx.service<PandocPage>(PANDOC_PAGE)?.source() ?? null,
});
