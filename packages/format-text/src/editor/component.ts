// The format as a component (0333): its page half, the type and its editor module (its manifest's client module).
import { defineFormat } from '@kuraa-writer/format-kit';
import { textFile } from '../index.js';
import { textEditor } from './index.js';

export default defineFormat({ type: textFile, editor: textEditor });
