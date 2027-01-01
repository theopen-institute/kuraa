// The format as a component (0333): its host half, the type, as a format from elsewhere gives one (its manifest's
// host module).
import { defineFormat } from '@kuraa-writer/format-kit';
import { webpageFile } from './index.js';

export default defineFormat({ type: webpageFile });
