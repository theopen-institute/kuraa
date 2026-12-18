// Decision 0181's spike, after read: the Paper Pro's highlights, read from the page files themselves
// (getHighlightPages finds none there), against pdf.js's text and positions; overlay.pdf's pages as PNGs.
//   node_modules/.bin/tsx docs/spikes/remarkable/glyphs.ts docs/spikes/remarkable/out/<document id>  (after unzipping archive.zip into files/)
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { crdtKey } from 'rmapi-js';
import { parseRm } from './node_modules/rmapi-js/dist/raw.js';
import { PDFDocument } from 'pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const D = process.argv[2]!;
const id = D.split('/').pop()!;
const files = join(D, 'files');
const content = JSON.parse(readFileSync(join(files, `${id}.content`), 'utf8'));
const pdf = new Uint8Array(readFileSync(join(files, `${id}.pdf`)));
const doc = await getDocument({ data: pdf.slice() }).promise;
const norm = (s: string) => s.normalize('NFKC').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();

for (const p of content.cPages.pages) {
  let page;
  try {
    page = parseRm(new Uint8Array(readFileSync(join(files, id, `${p.id}.rm`))));
  } catch {
    continue;
  }
  if (page.version !== 6) continue;
  const redir = p.redir?.value;
  console.log(`\n== tablet page ${p.id.slice(0, 8)} → PDF page ${redir ?? '(added on the tablet)'}`);
  let pdfText = '';
  let items: { str: string; x: number; y: number }[] = [];
  let height = 0;
  if (redir !== undefined) {
    const pg = await doc.getPage(redir + 1);
    height = pg.view[3]!;
    const tc = await pg.getTextContent();
    items = tc.items.flatMap((i) => ('str' in i && i.str ? [{ str: i.str, x: i.transform[4] as number, y: height - (i.transform[5] as number) }] : []));
    pdfText = items.map((i) => i.str).join(' ');
  }
  for (const b of page.blocks) {
    if (b.type !== 'sceneGlyphItem' || !b.item.value) continue;
    const g = b.item.value;
    const r = g.rectangles[0];
    const where = norm(pdfText).indexOf(norm(g.text));
    console.log(`highlight ${crdtKey(b.item.itemId)} colour ${g.color}${g.colorRgba !== undefined ? ` rgba ${g.colorRgba.toString(16)}` : ''} start ${g.start} len ${g.length} rects ${g.rectangles.length}`);
    console.log(`  "${g.text}"`);
    console.log(`  first rect ${r ? `x ${r.x.toFixed(1)} y ${r.y.toFixed(1)} w ${r.w.toFixed(1)} h ${r.h.toFixed(1)}` : '—'}; in pdf.js's text: ${where >= 0 ? `at ${where}` : 'NOT FOUND'}`);
    // Where pdf.js puts the first word of the highlight, to compare with its rectangle.
    const first = norm(g.text).split(' ')[0]!;
    const hit = items.find((i) => norm(i.str).includes(first));
    if (hit && r) {
      const k = 612 / 1404;
      console.log(`  pdf.js: a run with "${first}" starts at x ${hit.x.toFixed(1)} pt, baseline ${hit.y.toFixed(1)} pt from top; rect in points if 1404 wide, centred: x ${((r.x + 702) * k).toFixed(1)} y ${(r.y * k).toFixed(1)}…${((r.y + r.h) * k).toFixed(1)}`);
    }
  }
}

// overlay.pdf's pages as PNGs (sips draws only a PDF's first page, so each page is cut out first).
const overlay = await PDFDocument.load(readFileSync(join(D, 'overlay.pdf')));
for (let n = 0; n < overlay.getPageCount(); n++) {
  const one = await PDFDocument.create();
  const [copied] = await one.copyPages(overlay, [n]);
  one.addPage(copied!);
  const single = join(D, `overlay-${n}.pdf`);
  writeFileSync(single, await one.save());
  execFileSync('sips', ['-s', 'format', 'png', '-Z', '1400', single, '--out', join(D, `overlay-${n}.png`)], { stdio: 'ignore' });
}
console.log('\noverlay pages written as PNGs');
