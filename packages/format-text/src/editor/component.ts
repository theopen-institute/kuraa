// The format as a component (0333): its page half, the type and the languages it gives (its manifest's page module).
import { defineFormat } from '@kuraa-writer/format-kit';
import { textFile } from '../index.js';
import { textLanguages } from './index.js';

export default defineFormat({ type: textFile, languages: textLanguages });
