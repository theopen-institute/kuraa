// Frozen (0434 §7): a format's host half built against format-kit 5 (kuraa.format 4.0), as an author from elsewhere
// builds one; its build (built/) committed and never made again, and run against today's host by component-test's
// frozen.test.ts. A type of lines (the shared text type's), for .frozen files.
import { defineFormat } from '@kuraa-writer/format-kit';
import { createTextType } from '@kuraa-writer/text-type';

export const notes = createTextType({
  id: 'frozen.notes',
  label: 'Frozen notes',
  description: 'Notes in .frozen files, a format built against kuraa.format 4.0',
  files: [{ extensions: ['.frozen'] }],
  newFileExtensions: ['.frozen'],
});

export default defineFormat({ type: notes });
