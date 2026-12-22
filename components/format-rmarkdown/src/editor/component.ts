// The format as a component (0333): its page half (its manifest's page module), the type and its editor module; the
// Source view's look is Pandoc's (0428 §1), given by format-pandoc's page service
// (`format-pandoc.page`, 0426 step 6), asked for by name as a component asks for another's service, so that nothing
// format-pandoc draws is bundled here or drawn outside its own prefix.
import { defineFormat } from '@kuraa-writer/prosemirror-kit';
import { PANDOC_PAGE } from '@kuraa-writer/format-pandoc/editor-contract';
import { rmarkdown } from '../index.js';
import { rmarkdownEditor } from './index.js';

export default defineFormat({
  type: rmarkdown,
  editor: rmarkdownEditor,
  source: (ctx) => ctx.service(PANDOC_PAGE)?.source() ?? null,
});
