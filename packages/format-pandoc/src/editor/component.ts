// The format as a component (0333): its page half, the type and its editor module (its manifest's client module).
import { defineFormat } from '@kuraa-writer/format-kit';
import { pandocMarkdown } from '../index.js';
import { pandocEditor } from './index.js';

export default defineFormat({ type: pandocMarkdown, editor: pandocEditor });
