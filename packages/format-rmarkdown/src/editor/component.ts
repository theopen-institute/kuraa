// The format as a component (0333): its page half (its manifest's page module), the type, its editor module, and the
// header's form and the Source view's look, Pandoc's (0428 §1).
import { defineFormat } from '@kuraa-writer/format-kit/prosemirror';
import { pandocPage } from '@kuraa-writer/format-pandoc/page';
import { rmarkdown } from '../index.js';
import { rmarkdownEditor } from './index.js';

export default defineFormat({ type: rmarkdown, editor: rmarkdownEditor, ...pandocPage(rmarkdown) });
