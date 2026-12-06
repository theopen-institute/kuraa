// Office documents as a component (0333): its host half, the shown type and its service in the host (0428 §6:
// LibreOffice, a member of the format, no run component's), as a package from elsewhere gives them (its manifest's
// host module). Kuraa's own hosts take both from @kuraa-writer/formats (and its /host).
import { defineFormat } from '@kuraa-writer/format-kit/host';
import { officeFile } from './index.js';
import { officeService } from './service.js';

export default defineFormat({ type: officeFile, service: officeService });
