// The type both halves give (built into each): lines, for .frozenpm files.
import { createTextType } from '@kuraa-writer/text-type';

export const edited = createTextType({
  id: 'frozen.edited',
  label: 'Frozen edited notes',
  description: 'Notes in .frozenpm files, with an editor module built against kuraa.prosemirror 1.0',
  files: [{ extensions: ['.frozenpm'] }],
  newFileExtensions: ['.frozenpm'],
});
