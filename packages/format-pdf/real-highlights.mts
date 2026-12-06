// Not part of the app, and not committed: 0251's step 5, read only. Highlights the owner made in Zotero, beside the
// lines Kuraa draws from the PDF's glyphs for the same words: how far each edge is from Zotero's, in points, with the
// top at the font's cap height and at its ascent, for fonts that give a cap height and fonts that do not. Prints
// numbers only, never the papers' text.
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { ShownGlyph } from '@kuraa-writer/kernel';
import { pdfGlyphs } from './src/glyphs.ts';

const key = (JSON.parse(readFileSync(join(homedir(), '.kuraa/features.references-zotero/key.json'), 'utf8')) as { credential: string }).credential;
const H = { 'Zotero-API-Key': key, 'Zotero-API-Version': '3' };
const LIB = '/users/5536518';
const PARENTS = Number(process.argv[2] ?? 8);

type Annot = { key: string; data: { parentItem: string; annotationType: string; annotationPosition: string; annotationSortIndex: string; annotationText?: string } };
const all: Annot[] = [];
for (let start = 0; start < 1000; start += 100) {
  const page = await (await fetch(`https://api.zotero.org${LIB}/items?itemType=annotation&limit=100&start=${start}`, { headers: H })).json() as Annot[];
  all.push(...page.filter((a) => a.data.annotationType === 'highlight'));
  if (page.length < 100) break;
}
const byParent = new Map<string, Annot[]>();
for (const a of all) byParent.set(a.data.parentItem, [...(byParent.get(a.data.parentItem) ?? []), a]);
const parents = [...byParent].sort((a, b) => b[1].length - a[1].length).slice(0, PARENTS);
console.log(`${all.length} highlights on ${byParent.size} files; the ${parents.length} with most`);

const med = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]! : NaN);
const r2 = (n: number) => Math.round(n * 100) / 100;
let n = 0;
for (const [parent, hs] of parents) {
  n++;
  try {
    const r = await fetch(`https://api.zotero.org${LIB}/items/${parent}/file`, { headers: H, redirect: 'manual' });
    const to = r.headers.get('location');
    if (!to) { console.log(`#${n}: no file`); continue; }
    const pages = await pdfGlyphs(new Uint8Array(await (await fetch(to)).arrayBuffer()));
    const d = { left: [] as number[], right: [] as number[], bottom: [] as number[], topCap: [] as number[], topAsc: [] as number[], offset: [] as number[] };
    let lines = 0, capless = 0, found = 0;
    for (const h of hs) {
      const pos = JSON.parse(h.data.annotationPosition) as { pageIndex: number; rects: number[][] };
      const page = pages[pos.pageIndex];
      if (!page) continue;
      const [bx0, , , by1] = page.box;
      let first: number | null = null;
      for (const [l, b, rr, t] of pos.rects as [number, number, number, number][]) {
        // The glyphs whose middle lies in Zotero's rectangle, in the page's own space.
        const on = page.glyphs.map((g, i) => ({ g, i })).filter(({ g }) => g.text.trim() && (bx0 + (g.x0 + g.x1) / 2) >= l && (bx0 + (g.x0 + g.x1) / 2) <= rr && (by1 - g.base) >= b - 2 && (by1 - g.base) <= t + 1);
        if (!on.length) continue;
        lines++;
        first ??= on[0]!.i;
        const gs: ShownGlyph[] = on.map((x) => x.g);
        const g0 = gs[0]!;
        if (g0.cap === null) capless++;
        d.left.push(bx0 + Math.min(...gs.map((g) => g.x0)) - l);
        d.right.push(bx0 + Math.max(...gs.map((g) => g.x1)) - rr);
        d.bottom.push(by1 - Math.max(...gs.map((g) => g.base + g.descent)) - b);
        d.topCap.push(by1 - Math.min(...gs.map((g) => g.base - (g.cap ?? g.ascent))) - t);
        d.topAsc.push(by1 - Math.min(...gs.map((g) => g.base - g.ascent)) - t);
      }
      if (first !== null) {
        found++;
        const ours = page.glyphs.slice(0, first).filter((g) => g.text.trim()).length;
        d.offset.push(ours - Number(h.data.annotationSortIndex.split('|')[1]));
      }
    }
    const abs = (xs: number[]) => r2(med(xs.map(Math.abs)));
    const within = (xs: number[], e: number) => (xs.length ? Math.round((xs.filter((x) => Math.abs(x) <= e).length / xs.length) * 100) : 0);
    console.log(`#${n}: ${hs.length} highlights, ${found} found, ${lines} lines (${capless} in a font with no cap height); median |Δ| left ${abs(d.left)}, right ${abs(d.right)}, bottom ${abs(d.bottom)}, top at cap ${abs(d.topCap)}, top at ascent ${abs(d.topAsc)}; within 0.1 pt: left ${within(d.left, 0.1)}%, right ${within(d.right, 0.1)}%, bottom ${within(d.bottom, 0.1)}%, top at cap ${within(d.topCap, 0.1)}%, at ascent ${within(d.topAsc, 0.1)}%; sort offset equal ${within(d.offset, 0)}% (median Δ ${med(d.offset)})`);
  } catch (e) {
    console.log(`#${n}: FAILED: ${(e as Error).message}`);
  }
}
