// The format as a component (0333): its host half, the type, as a format from elsewhere gives one (its manifest's
// host module). Kuraa's own hosts take it from here too (@kuraa-writer/own-components, 0841).
import { defineFormat } from '@kuraa-writer/format-kit';
import { pandocMarkdown } from './contract.js';

export default defineFormat({ type: pandocMarkdown });
