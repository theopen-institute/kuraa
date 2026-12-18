// Decision 0181, step 4's question: does a reMarkable show a PDF's own annotations? The field note, rendered as
// Kuraa renders it, with three kinds of PDF annotation on its first page, each with its own appearance drawn
// (so a reader that draws annotations has something to draw): a sticky note (Text) by "I never trusted the
// council", a highlight with a comment (Highlight) on "Nobody came for three days.", a text box (FreeText) in the
// margin by "Her neighbour put it differently". Sent to Kuraa/Spike by the component. Run from the repository's top:
//   node_modules/.bin/tsx docs/spikes/remarkable/annotations.ts
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFString, PDFHexString, StandardFonts,
  beginText, endText, fill, moveText, popGraphicsState, pushGraphicsState, rectangle, setFillingRgbColor,
  setFontAndSize, setGraphicsState, setStrokingRgbColor, setLineWidth, showText, stroke, type PDFOperator,
} from 'pdf-lib';
import { pandocRenderer, pandocWasm, typstParts } from '../../components/render-pandoc/src/index.ts';
import { lineText } from '../../components/device-remarkable/src/place.ts';
import { pdfLayout as pdfText } from '../../components/format-pdf/src/text.ts';
import { remarkableDevice } from '../../components/device-remarkable/src/index.ts';

const HERE = new URL('.', import.meta.url).pathname;

async function render(): Promise<Uint8Array> {
  if (!pandocWasm() || !typstParts()) throw new Error('pandoc and Typst are not fetched here.');
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-rm-'));
  try {
    const ws = join(dir, 'workspace');
    const scratch = join(dir, 'scratch');
    mkdirSync(ws);
    mkdirSync(scratch);
    writeFileSync(join(ws, 'sample.md'), readFileSync(join(HERE, 'sample.md')));
    const r = await pandocRenderer.render({ scratch, workspace: ws, timeLimitMs: 120_000, signal: new AbortController().signal, log: () => {}, status: () => {}, read: async (p) => readFileSync(join(ws, p)) }, { input: join(ws, 'sample.md'), format: 'pdf' });
    if (!r.ok || !r.output) throw new Error(r.message);
    return new Uint8Array(readFileSync(join(scratch, r.output)));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const pdf = await render();
const text = (await pdfText(pdf))[0]!;
/** Where a phrase is on page 1: its left, right, top and bottom, in PDF space (from the bottom). */
const where = (phrase: string) => {
  const line = text.lines.find((l) => lineText(l).includes(phrase))!;
  const t = line.chars.map((c) => c.ch).join('');
  const i = t.indexOf(phrase);
  return { x0: line.chars[i]!.x0, x1: line.chars[i + phrase.length - 1]!.x1, top: text.height - line.y0, bottom: text.height - line.y1 };
};

const doc = await PDFDocument.load(pdf);
const ctx = doc.context;
const page = doc.getPage(0);
const W = page.getWidth();
const annots: PDFDict[] = [];
// Helvetica, as pdf-lib embeds it: its encodeText writes what the font reads (WinAnsi), not UTF-16.
const font = await doc.embedFont(StandardFonts.Helvetica);
const helv = font.ref;
const appearance = (w: number, h: number, ops: PDFOperator[], extra: Record<string, unknown> = {}) =>
  ctx.register(ctx.formXObject(ops, { BBox: [0, 0, w, h], Resources: { ExtGState: { GS0: { ca: 0.4, CA: 0.4, BM: 'Multiply' } }, Font: { Helv: helv } }, ...extra }));
const annot = (o: Record<string, unknown>) => annots.push(ctx.obj({ Type: 'Annot', F: 4, T: PDFHexString.fromText('Ana'), M: PDFString.of('D:20261130120000'), ...o }) as PDFDict);

// 1. A sticky note, by the passage, in the right margin.
const a = where('I never trusted the council');
annot({
  Subtype: 'Text', Name: 'Comment', Open: false, Rect: [W - 60, a.bottom - 4, W - 42, a.bottom + 14], C: [1, 0.85, 0],
  Contents: PDFHexString.fromText('Ana: Is this the 2019 council, or the new one?'),
  AP: { N: appearance(18, 18, [setFillingRgbColor(1, 0.85, 0), rectangle(0, 0, 18, 18), fill(), setStrokingRgbColor(0.4, 0.3, 0), setLineWidth(1), rectangle(0.5, 0.5, 17, 17), stroke()]) },
});

// 2. A highlight with a comment, on the passage.
const b = where('Nobody came for three days.');
const bw = b.x1 - b.x0;
const bh = b.top - b.bottom;
annot({
  Subtype: 'Highlight', Rect: [b.x0, b.bottom, b.x1, b.top], C: [1, 0.9, 0],
  QuadPoints: [b.x0, b.top, b.x1, b.top, b.x0, b.bottom, b.x1, b.bottom],
  Contents: PDFHexString.fromText('Ana: Three days is in every account.'),
  AP: { N: appearance(bw, bh, [pushGraphicsState(), setGraphicsState('GS0'), setFillingRgbColor(1, 0.9, 0), rectangle(0, 0, bw, bh), fill(), popGraphicsState()], { Matrix: [1, 0, 0, 1, 0, 0] }) },
});

// 3. A text box, in the right margin by the passage, its text drawn on the page.
const c = where('Her neighbour put it differently');
const cw = W - 40 - (W - 92);
annot({
  Subtype: 'FreeText', Rect: [W - 92, c.bottom - 20, W - 40, c.top], DA: PDFString.of('/Helv 7 Tf 0 0 0 rg'),
  Contents: PDFHexString.fromText('Ana: Compare P04.'),
  AP: { N: appearance(cw, c.top - c.bottom + 20, [setStrokingRgbColor(0.6, 0.1, 0.1), setLineWidth(0.8), rectangle(0.5, 0.5, cw - 1, c.top - c.bottom + 19), stroke(), beginText(), setFontAndSize('Helv', 7), moveText(3, c.top - c.bottom + 10), showText(font.encodeText('Ana: Compare')), moveText(0, -9), showText(font.encodeText('P04.')), endText()]) },
});

const refs = annots.map((d) => ctx.register(d));
page.node.set(PDFName.of('Annots'), ctx.obj(refs) as PDFArray);
const out = await doc.save();
mkdirSync(join(HERE, 'out'), { recursive: true });
writeFileSync(join(HERE, 'out', 'annotated.pdf'), out);
console.log(`annotated: ${refs.length} annotations, ${out.length} bytes (out/annotated.pdf)`);

if (process.env.SEND === '0') process.exit(0);
const token = readFileSync(join(homedir(), '.config/kuraa-spike/remarkable-token'), 'utf8').trim();
const cacheDir = mkdtempSync(join(tmpdir(), 'kuraa-rm-annot-'));
const c2 = remarkableDevice().open(token, { cacheDir, log: (m) => console.log('log:', m) });
const now = new Date();
const name = `Annotations test 2 · ${now.getDate()} ${now.toLocaleString('en-GB', { month: 'short' })} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
const item = await c2.send!.send(out, 'pdf', name, ['Spike']);
console.log(`sent: ${item.name} in Kuraa/${item.folder.join('/')}`);
void PDFNumber;
c2.close();
process.exit(0);
