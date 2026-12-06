// The standard formats' services in the host (0428 §6): what the host does for a shown type's files beyond serving their
// bytes, each its format's own member (office's LibreOffice, 0219), by the type it serves. The host takes these where it
// is given none, as it takes `standardTypes`; the page never loads this.
import type { FormatService } from '@kuraa-writer/format-kit/host';
import { officeService } from '@kuraa-writer/format-office/service';

export const standardFormatServices: [type: string, service: FormatService][] = [['office', officeService]];
