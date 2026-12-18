// 0251's step 5, read only (run from the repository's top: node_modules/.bin/tsx docs/spikes/zotero-remarkable/real-highlights.ts [how many]). The owner's own Zotero highlights given to
// `highlightAsDrawn` as if a tablet had drawn them (their rectangles as its boxes, their text as its text), and what
// it draws compared with what Zotero drew: each edge, and the sort index. Prints numbers only.
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pdfFile } from '../../components/format-pdf/src/index.ts';
import { highlightAsDrawn } from '../../core/host/src/pdf-marks.ts';

const key = (JSON.parse(readFileSync(join(homedir(), '.kuraa/references/zotero.json'), 'utf8')) as { credential: string }).credential;
const H = { 'Zotero-API-Key': key, 'Zotero-API-Version': '3' };
// The person's own library, the one their key may write to, as Kuraa keeps it.
const LIB = `/${(JSON.parse(readFileSync(join(homedir(), '.kuraa/references/zotero.json'), 'utf8')) as { account: { libraries: { id: string; write: boolean }[] } }).account.libraries.find((l) => l.id.startsWith('users/'))!.id}`;
const PARENTS = Number(process.argv[2] ?? 8);

type Annot = { key: string; data: { parentItem: string; annotationType: string; annotationPosition: string; annotationSortIndex: string; annotationText?: string } };
const all: Annot[] = [];
for (let start = 0; start < 1000; start += 100) {
  const page = await (await fetch(`https://api.zotero.org${LIB}/items?itemType=annotation&limit=100&start=${start}`, { headers: H })).json() as Annot[];
  all.push(...page.filter((a) => a.data.annotationType === 'highlight' && a.data.annotationText));
  if (page.length < 100) break;
}
const byParent = new Map<string, Annot[]>();
for (const a of all) byParent.set(a.data.parentItem, [...(byParent.get(a.data.parentItem) ?? []), a]);
const parents = [...byParent].sort((a, b) => b[1].length - a[1].length).slice(0, PARENTS);
console.log(`${all.length} highlights with text on ${byParent.size} files; the ${parents.length} with most`);
const pct = (xs: boolean[]) => (xs.length ? Math.round((xs.filter(Boolean).length / xs.length) * 100) : 0);
const tally = { rects: [] as boolean[], edges: [] as boolean[], offset: [] as boolean[], top: [] as boolean[] };
let n = 0;
for (const [parent, hs] of parents) {
  n++;
  try {
    const r = await fetch(`https://api.zotero.org${LIB}/items/${parent}/file`, { headers: H, redirect: 'manual' });
    const to = r.headers.get('location');
    if (!to) { console.log(`#${n}: no file`); continue; }
    const pages = await pdfFile.glyphs!(new Uint8Array(await (await fetch(to)).arrayBuffer()));
    const t = { rects: [] as boolean[], edges: [] as boolean[], worst: [] as number[], offset: [] as boolean[], top: [] as boolean[], none: 0, sides: [[], [], [], []] as number[][], dOff: [] as number[], dTop: [] as number[], lineDiff: [] as number[] };
    for (const h of hs) {
      const pos = JSON.parse(h.data.annotationPosition) as { pageIndex: number; rects: [number, number, number, number][] };
      const page = pages[pos.pageIndex];
      if (!page) continue;
      const [bx0, , , by1] = page.box;
      const rects = pos.rects.map(([l, b, rr, tt]) => ({ x: l - bx0 - page.width / 2, y: by1 - tt, w: rr - l, h: tt - b }));
      const a = highlightAsDrawn(page, pos.pageIndex, { kind: 'highlight', id: h.key, text: h.data.annotationText!, colour: 'yellow', rects }, h.key);
      if (!a?.rects) { t.none++; continue; }
      const theirs = [...pos.rects].sort((p, q) => q[3] - p[3]);
      const ours = [...a.rects].sort((p, q) => q[3] - p[3]);
      t.rects.push(ours.length === theirs.length);
      if (ours.length !== theirs.length) t.lineDiff.push(ours.length - theirs.length);
      if (ours.length === theirs.length) {
        ours.forEach((o, i) => o.forEach((v, j) => {
          const d = Math.abs(v - theirs[i]![j]!);
          t.edges.push(d <= 0.01);
          t.worst.push(d);
          if (d > 0.01) t.sides[j]!.push(Math.round((v - theirs[i]![j]!) * 100) / 100);
        }));
      }
      const [, off, top] = h.data.annotationSortIndex.split('|').map(Number);
      t.offset.push(a.order.offset === off);
      t.top.push(Math.floor(a.order.top) === top);
      if (a.order.offset !== off) t.dOff.push(a.order.offset - off!);
      if (Math.floor(a.order.top) !== top) t.dTop.push(Math.floor(a.order.top) - top!);
    }
    const worst = [...t.worst].sort((p, q) => p - q);
    const q = (f: number) => (worst.length ? Math.round(worst[Math.floor(f * (worst.length - 1))]! * 1000) / 1000 : NaN);
    const few = (xs: number[]) => (xs.length ? `${xs.length}× [${xs.slice(0, 8).join(', ')}${xs.length > 8 ? ', …' : ''}]` : '–');
    console.log(`   left ${few(t.sides[0]!)}; bottom ${few(t.sides[1]!)}; right ${few(t.sides[2]!)}; top ${few(t.sides[3]!)}; lines (ours − theirs) ${few(t.lineDiff)}; offset Δ ${few(t.dOff)}; top Δ ${few(t.dTop)}`);
    console.log(`#${n}: ${hs.length} highlights (${t.none} not found); as many lines ${pct(t.rects)}%; edges within 0.01 pt ${pct(t.edges)}% (median ${q(0.5)}, 90th ${q(0.9)}, worst ${q(1)}); sort offset equal ${pct(t.offset)}%, top equal ${pct(t.top)}%`);
    tally.rects.push(...t.rects);
    tally.edges.push(...t.edges);
    tally.offset.push(...t.offset);
    tally.top.push(...t.top);
  } catch (e) {
    console.log(`#${n}: FAILED: ${(e as Error).message}`);
  }
}
console.log(`all: as many lines ${pct(tally.rects)}%; edges within 0.01 pt ${pct(tally.edges)}%; sort offset equal ${pct(tally.offset)}%; top equal ${pct(tally.top)}%`);
