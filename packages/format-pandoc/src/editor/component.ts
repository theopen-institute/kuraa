// The format as a component (0333): its page half (its manifest's page module), the type, its editor module, what it
// gives every surface showing its files (0428 §1: the header's form and the Source view's look), its look (0426 H5: what
// its editor module draws, R Markdown's documents' too, as they are drawn by the same module), and its page service
// (`format-pandoc.page`, 0426 step 6), by which R Markdown's page half has the header's form and the Source view's look.
import { defineFormat } from '@kuraa-writer/prosemirror-kit';
import { pandocMarkdown } from '../contract.js';
import { pandocEditor, PANDOC_PAGE } from '../editor-contract.js';
import { pandocPage, pandocPageService } from './page.js';
import STYLES from './styles.css?inline';

export default defineFormat({ type: pandocMarkdown, editor: pandocEditor, ...pandocPage(pandocMarkdown), styles: STYLES, services: [{ point: PANDOC_PAGE, service: pandocPageService }] });
