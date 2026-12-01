// The office format's run component (decision 0200): its service in the host, LibreOffice for `office` documents,
// for the programs that start a host to load with the others (@kuraa/run-components).
import { defineRunComponent } from '@kuraa/run-kit';
import { officeService } from './service.js';

export default defineRunComponent({
  name: '@kuraa/office',
  formats: [officeService],
});
