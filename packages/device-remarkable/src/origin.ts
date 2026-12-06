// Where a document sent came from, in the PDF itself (decision 0181; the device's since 0242, the host's before): its
// document information says it (`KuraaOrigin`), so any of the person's computers paired with the device can tell,
// and the workspace keeps no record of what was sent.
import { PDFDict, PDFDocument, PDFName, PDFString } from 'pdf-lib';
import type { PdfOrigin } from '@kuraa-writer/devices/contract';

/** The key in a PDF's document information that says where Kuraa made it from. */
export const ORIGIN_KEY = 'KuraaOrigin';

/** A PDF's document information (pdf-lib's own, made where there is none: private in its types, public in its code). */
const infoOf = (doc: PDFDocument): PDFDict => (doc as unknown as { getInfoDict(): PDFDict }).getInfoDict();

/** The PDF with where it came from in its document information. Nothing else of it is changed. */
export async function withOrigin(pdf: Uint8Array, origin: PdfOrigin): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdf, { updateMetadata: false });
  infoOf(doc).set(PDFName.of(ORIGIN_KEY), PDFString.of(JSON.stringify(origin)));
  return doc.save();
}

/** Where a PDF says it came from; null where it says nothing Kuraa wrote. */
export async function originOf(pdf: Uint8Array): Promise<PdfOrigin | null> {
  try {
    const doc = await PDFDocument.load(pdf, { updateMetadata: false });
    const v = infoOf(doc).lookup(PDFName.of(ORIGIN_KEY));
    if (!(v instanceof PDFString)) return null;
    const o = JSON.parse(v.decodeText()) as Partial<PdfOrigin>;
    return typeof o.workspace === 'string' && typeof o.path === 'string' ? (o as PdfOrigin) : null;
  } catch {
    return null;
  }
}
