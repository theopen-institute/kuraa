// The office format's run component (decision 0219): its service in the host, LibreOffice for `office` documents,
// for the programs that start a host to load with the others (@kuraa-writer/run-components).
import { defineRunComponent } from '@kuraa-writer/run-kit';
import { officeService } from './service.js';

export default defineRunComponent({
  name: '@kuraa-writer/office',
  formats: [officeService],
  acknowledges: [{ name: 'LibreOffice', licence: 'MPL-2.0', url: 'https://www.libreoffice.org', about: 'Opening and saving Office documents: Word, Excel and PowerPoint files, and their open formats.', group: 'programs' }],
});
