// Decision 0252's spike: where reMarkable's own export of a notebook (its PDF) draws the page's strokes and typed text,
// against the page file, to set how the Devices view lays a notebook's page out (the frame, the typed text's lines,
// where a group hung from the text is). Run from the repository's top:
//   node_modules/.bin/tsx docs/spikes/remarkable/frame.ts <page.rm> <export.pdf> [ops]
// The export is read by pdf.js (which evaluates nothing of it); nothing is written.
import { readFileSync } from 'node:fs';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { parseRm } from './node_modules/rmapi-js/dist/raw.js';
import { drawnPage } from '../../components/device-remarkable/src/pages.ts';

const [rmFile, pdfFile, mode] = process.argv.slice(2) as [string, string, string | undefined];
const scene = parseRm(new Uint8Array(readFileSync(rmFile)));
if (scene.version !== 6) throw new Error('not v6');
const page = drawnPage(scene as never, { id: 'p', pdfPage: null, template: null });
const doc = await getDocument({ data: new Uint8Array(readFileSync(pdfFile)) }).promise;
const pdf = await doc.getPage(1);
const [, , W, H] = pdf.view as number[];
console.log(`export page ${W} × ${H} pt; page file ${scene.paperSize}; scale ${(W / 1404).toFixed(4)} pt a unit`);

const names = Object.fromEntries(Object.entries(OPS).map(([k, v]) => [v, k]));
const list = await pdf.getOperatorList();
if (mode === 'ops') {
  for (let i = 0; i < Math.min(60, list.fnArray.length); i++) console.log(names[list.fnArray[i]!], JSON.stringify(list.argsArray[i])?.slice(0, 200));
  process.exit(0);
}

// Every path's points, in the page's units from its top left (the export's first transform is the page's: units to points).
type M = [number, number, number, number, number, number];
const mul = (a: M, b: M): M => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
let ctm: M = [1, 0, 0, 1, 0, 0];
const stack: M[] = [];
let first = true;
const paths: [number, number][][] = [];
for (let i = 0; i < list.fnArray.length; i++) {
  const fn = names[list.fnArray[i]!];
  const args = list.argsArray[i] as unknown[];
  if (fn === 'save') stack.push(ctm);
  else if (fn === 'restore') ctm = stack.pop() ?? ctm;
  else if (fn === 'transform') {
    if (first) first = false;
    else ctm = mul(ctm, args as M);
  } else if (fn === 'constructPath') {
    const data = Object.values((args[1] as object[])[0] ?? {}) as number[];
    const pts: [number, number][] = [];
    for (let i2 = 0; i2 < data.length;) {
      const op = data[i2++]!;
      const n = op === 0 || op === 1 ? 2 : op === 2 ? 6 : op === 3 ? 4 : 0;
      for (let j = 0; j + 1 < n; j += 2) {
        const x = data[i2 + j]!, y = data[i2 + j + 1]!;
        pts.push([ctm[0] * x + ctm[2] * y + ctm[4], ctm[1] * x + ctm[3] * y + ctm[5]]);
      }
      i2 += n;
    }
    if (pts.length > 2) paths.push(pts);
  }
}
const all = paths.flat();
console.log(`${paths.length} paths of more than two points`);

/** The vertical offset that puts most of a set of strokes' points on the export's, at the x they have plus `dx`. */
function offsetOf(strokes: { points: number[] }[], dx: number): { dy: number; votes: number; of: number } {
  const votes = new Map<number, number>();
  let of = 0;
  for (const s of strokes) {
    for (let i = 0; i + 1 < s.points.length; i += 6) {
      of++;
      const x = s.points[i]! + dx + 702, y = s.points[i + 1]!;
      const seen = new Set<number>();
      for (const [px, py] of all) if (Math.abs(px - x) < 0.6) seen.add(Math.round(py - y));
      for (const d of seen) votes.set(d, (votes.get(d) ?? 0) + 1);
    }
  }
  const [dy, n] = [...votes].sort((a, b) => b[1] - a[1])[0] ?? [NaN, 0];
  return { dy, votes: n, of };
}

console.log(`\nloose strokes (on the page itself): offset ${JSON.stringify(offsetOf(page.strokes, 0))}`);

// The typed text as the export draws it: each run's baseline and size, in units from the top.
const k = W / 1404;
const tc = await pdf.getTextContent();
console.log('\ntyped text in the export (units: x from the left, baseline from the top, size):');
for (const it of tc.items) {
  if (!('str' in it) || !it.str.trim()) continue;
  const t = it.transform as number[];
  console.log(`  ${(t[4]! / k).toFixed(1).padStart(7)} ${((H - t[5]!) / k).toFixed(1).padStart(7)} ${(Math.abs(t[3]!) / k).toFixed(1).padStart(5)}  ${JSON.stringify(it.str)}`);
}
console.log(`\ntext block in the page file: x ${page.text?.x} y ${page.text?.y} width ${page.text?.width}`);
page.text?.paragraphs.forEach((p, i) => console.log(`  ¶${i} ${p.style.padEnd(8)} ${JSON.stringify(p.text)}`));

console.log('\ngroups hung from the text: where the tablet hangs each (its y from the top), against its character');
for (const g of page.groups) {
  const o = offsetOf(g.strokes, g.originX);
  console.log(`  ${g.id.padEnd(7)} anchor ${JSON.stringify(g.anchor).padEnd(32)} originX ${g.originX} → hung at y ${o.dy} (${o.votes}/${o.of} points agree)`);
}
