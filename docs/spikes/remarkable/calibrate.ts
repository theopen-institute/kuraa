// Decision 0252's spike: a highlight's rectangles and offset, worked out from pdf.js the way Kuraa would make one,
// against those the tablet wrote for the same words (the field note's recorded page). Run from the repository's top:
//   node_modules/.bin/tsx docs/spikes/remarkable/calibrate.ts
import { readFileSync } from 'node:fs';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { parseRm } from './node_modules/rmapi-js/dist/raw.js';

const FIX = 'components/device-remarkable/test/fixtures/field-note/554d7afd-2e5d-47a5-a558-8f78acaba934';
const DPI = 229;
const K = DPI / 72;

export interface Run { str: string; x: number; top: number; w: number; h: number; start: number }

/** A PDF page's text as pdf.js gives it, each run with where it is (points from the top left) and its offset in the joined text. */
export async function pageRuns(pdf: Uint8Array, n: number): Promise<{ runs: Run[]; text: string; width: number; height: number }> {
  const doc = await getDocument({ data: pdf.slice() }).promise;
  const page = await doc.getPage(n + 1);
  const [, , width, height] = page.view as [number, number, number, number];
  const tc = await page.getTextContent();
  const runs: Run[] = [];
  let text = '';
  for (const i of tc.items) {
    if (!('str' in i)) continue;
    const h = Math.abs(i.transform[3] as number);
    runs.push({ str: i.str, x: i.transform[4] as number, top: height - (i.transform[5] as number) - h, w: i.width, h, start: text.length });
    text += i.str + (i.hasEOL ? '\n' : '');
  }
  return { runs, text, width, height };
}

/** The tablet's rectangles (its units, from the page's top centre) for `length` characters from `start`, one per run touched. */
export function rects(runs: Run[], start: number, length: number, pageWidth: number) {
  const out: { x: number; y: number; w: number; h: number }[] = [];
  for (const r of runs) {
    const a = Math.max(start, r.start), b = Math.min(start + length, r.start + r.str.length);
    if (a >= b) continue;
    const per = r.w / Math.max(1, r.str.length); // characters taken as equally wide: a first approximation
    const x0 = r.x + per * (a - r.start), x1 = r.x + per * (b - r.start);
    out.push({ x: x0 * K - (pageWidth * K) / 2, y: r.top * K, w: (x1 - x0) * K, h: r.h * K });
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const pdf = new Uint8Array(readFileSync(`${FIX}.pdf`));
  const { runs, text, width } = await pageRuns(pdf, 0);
  const page = parseRm(new Uint8Array(readFileSync(`${FIX}/1b5e91d2-bad6-466e-a753-18c778a4f47e.rm`)));
  if (page.version !== 6) throw new Error('not v6');
  for (const b of page.blocks) {
    if (b.type !== 'sceneGlyphItem' || !b.item.value) continue;
    const g = b.item.value;
    const at = text.indexOf(g.text);
    const flat = text.replace(/\n/g, ' ');
    console.log(`"${g.text.slice(0, 40)}" tablet start ${g.start} len ${g.length}; pdf.js text: at ${at}, with newlines as spaces at ${flat.indexOf(g.text)}`);
    console.log(`  tablet: ${g.rectangles.map((r) => `${r.x.toFixed(0)},${r.y.toFixed(0)} ${r.w.toFixed(0)}x${r.h.toFixed(0)}`).join(' | ')}`);
    const i = at >= 0 ? at : flat.indexOf(g.text);
    if (i >= 0) console.log(`  ours:   ${rects(runs, i, g.text.length, width).map((r) => `${r.x.toFixed(0)},${r.y.toFixed(0)} ${r.w.toFixed(0)}x${r.h.toFixed(0)}`).join(' | ')}`);
  }
}
