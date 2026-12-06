// The format as a component (0333): its page half (its manifest's page module), the type, its editor module, and what
// it gives every surface showing its files (0428 §1): the header's form and the Source view's look.
import { defineFormat } from '@kuraa-writer/format-kit/prosemirror';
import { pandocMarkdown } from '../contract.js';
import { pandocEditor } from '../editor-contract.js';
import { pandocPage } from './page.js';

export default defineFormat({ type: pandocMarkdown, editor: pandocEditor, ...pandocPage(pandocMarkdown) });
