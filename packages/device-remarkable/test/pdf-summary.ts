// What a PDF sent to a device holds, as a test compares it (0242: the same as the host made before): its pages, each
// page's annotations (kind, place, colour, who, what it says, and the drawing it is shown as), what each page added at
// the end draws, and where it says it came from. Dates are left out (an annotation's says when it was drawn).
import { decodePDFRawStream, PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFNumber, PDFRawStream, PDFStream, PDFString, type PDFObject } from 'pdf-lib';

const round = (n: number) => Math.round(n * 1000) / 1000;

/** A PDF object as plain data: numbers rounded, names and strings as text, streams by what they draw. */
function plain(doc: PDFDocument, o: PDFObject | undefined, depth = 0): unknown {
  if (o === undefined || depth > 6) return null;
  const v = o instanceof PDFDict || o instanceof PDFArray || o instanceof PDFStream ? o : doc.context.lookup(o);
  if (v instanceof PDFNumber) return round(v.asNumber());
  if (v instanceof PDFName) return v.asString();
  if (v instanceof PDFString || v instanceof PDFHexString) return v.decodeText();
  if (v instanceof PDFArray) return v.asArray().map((x) => plain(doc, x, depth + 1));
  if (v instanceof PDFRawStream) return { stream: Buffer.from(decodePDFRawStream(v).decode()).toString('latin1'), dict: plain(doc, v.dict, depth + 1) };
  if (v instanceof PDFStream) return { stream: Buffer.from(v.getContents()).toString('latin1'), dict: plain(doc, v.dict, depth + 1) };
  if (v instanceof PDFDict) {
    const out: Record<string, unknown> = {};
    for (const [k, x] of v.entries()) {
      const key = k.asString();
      // Not when it was drawn, nor the fonts (their subsets, by reference), nor what points back up.
      if (key === '/M' || key === '/Font' || key === '/Parent' || key === '/P') continue;
      out[key] = plain(doc, x, depth + 1);
    }
    return out;
  }
  return v === undefined ? null : String(v);
}

export async function pdfSummary(bytes: Uint8Array): Promise<unknown> {
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const info = (doc as unknown as { getInfoDict(): PDFDict }).getInfoDict();
  const origin = info.lookup(PDFName.of('KuraaOrigin'));
  return {
    origin: origin instanceof PDFString || origin instanceof PDFHexString ? JSON.parse(origin.decodeText()) as unknown : null,
    pages: doc.getPages().map((p) => ({
      size: [round(p.getWidth()), round(p.getHeight())],
      annots: (p.node.lookupMaybe(PDFName.of('Annots'), PDFArray)?.asArray() ?? []).map((r) => plain(doc, r)),
      contents: (() => {
        const c = p.node.Contents();
        const streams = c instanceof PDFArray ? c.asArray().map((x) => doc.context.lookup(x)) : c ? [c] : [];
        return streams.map((s) => (s instanceof PDFRawStream ? Buffer.from(decodePDFRawStream(s).decode()).toString('latin1') : s instanceof PDFStream ? Buffer.from(s.getContents()).toString('latin1') : null));
      })(),
    })),
  };
}
