// The format as a component (0333): its host half, the type, as a format from elsewhere gives one (its manifest's
// host module). Kuraa's own hosts take the type from @kuraa-writer/formats as before.
import { defineFormat } from '@kuraa-writer/editor-kit';
import { textTypes } from './index.js';

export default textTypes.map((type) => defineFormat({ type }));
