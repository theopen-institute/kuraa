// What a host is given of Kuraa's own formats besides their types (0634: the host has none of its own; each program
// that starts one gives them): their services (0428 §6), what the host does for a shown type's files beyond serving
// their bytes, each its format's own member (office's LibreOffice, 0219), by the type it serves; and their manifests
// (each package's `kuraa`, 0403), read by the hub as any component's are: what each acknowledges (PDF.js, format-pdf's:
// 0474 §2) among them. The page never loads this.
import type { FormatService } from '@kuraa-writer/format-kit/host';
import { officeService } from '@kuraa-writer/format-office/service';
import pandocPackage from '@kuraa-writer/format-pandoc/package.json' with { type: 'json' };
import rmarkdownPackage from '@kuraa-writer/format-rmarkdown/package.json' with { type: 'json' };
import textPackage from '@kuraa-writer/format-text/package.json' with { type: 'json' };
import pdfPackage from '@kuraa-writer/format-pdf/package.json' with { type: 'json' };
import imagePackage from '@kuraa-writer/format-image/package.json' with { type: 'json' };
import epubPackage from '@kuraa-writer/format-epub/package.json' with { type: 'json' };
import officePackage from '@kuraa-writer/format-office/package.json' with { type: 'json' };

export const standardFormatServices: [type: string, service: FormatService][] = [['office', officeService]];

/** The manifests of the formats in `standardTypes`, in its order. */
export const standardFormatManifests: readonly { readonly id: string }[] = [pandocPackage.kuraa, rmarkdownPackage.kuraa, textPackage.kuraa, pdfPackage.kuraa, imagePackage.kuraa, epubPackage.kuraa, officePackage.kuraa];
