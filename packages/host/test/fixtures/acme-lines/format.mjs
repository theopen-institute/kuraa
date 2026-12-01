// A format from a package (0196, step 7): its type, the same for the host's half and the page's, made with the format
// contract's own text type; its id its publisher's. The contract is the host's and the page's, imported by name.
import { createTextType } from '@kuraa/editor-kit';

export const lines = createTextType({
  id: 'acme.lines',
  label: 'Lines',
  description: 'A list, one item a line (.lines)',
  files: [{ extensions: ['.lines'] }],
  newFileExtensions: ['.lines'],
});
