// Reading order: pdf.js's item order against a geometric order (XY-cut, layout.ts), and against a tagged PDF's
// structure tree where there is one. tsx order.ts [file.pdf ...] [--show]
import { load, path, SAMPLES } from './load.ts';
import { disorder, geometricOrder, linesOf, columnSplit, taggedOrder, type Line } from './layout.ts';

const args = process.argv.slice(2);
const show = args.includes('--show');
const names = args.filter((a) => !a.startsWith('--'));
const cut = (s: string, n = 60) => (s.length > n ? s.slice(0, n) + '…' : s);

for (const name of names.length ? names : SAMPLES) {
  const d = await load(path(name), { struct: true });
  let twoCol = 0;
  let lines = 0;
  let back = 0;
  let pagesDiffer = 0;
  const tag = { pages: 0, pdfjsBack: 0, geoBack: 0, pairs: 0, artifacts: 0, pdfjsK: 0, geoK: 0 };
  const shown: string[] = [];
  for (const page of d.pages) {
    const ls = linesOf(page).filter((l) => !l.rotated);
    lines += ls.length;
    if (columnSplit(page, ls) !== null) twoCol++;
    const geo = geometricOrder(page, ls);
    // pdf.js's order measured against the geometric one: each backward step is a place they disagree.
    const dis = disorder(ls, geo);
    back += dis.backwards;
    if (dis.backwards) pagesDiffer++;
    if (show && dis.backwards) {
      const pos = new Map(geo.map((l, i) => [l, i]));
      for (let i = 1; i < ls.length; i++)
        if (pos.get(ls[i]!)! < pos.get(ls[i - 1]!)!)
          shown.push(`  p${page.n}: ${JSON.stringify(cut(ls[i - 1]!.text, 40))} (y ${ls[i - 1]!.y.toFixed(0)}) -> ${JSON.stringify(cut(ls[i]!.text, 40))} (x ${ls[i]!.x0.toFixed(0)} y ${ls[i]!.y.toFixed(0)})`);
    }
    const t = taggedOrder(page, ls);
    if (t) {
      tag.pages++;
      tag.artifacts += t.artifacts.length;
      const inTree = ls.filter((l) => t.order.includes(l));
      const a = disorder(inTree, t.order);
      const g = disorder(geometricOrder(page, inTree), t.order);
      tag.pdfjsBack += a.backwards;
      tag.geoBack += g.backwards;
      tag.pairs += a.pairs;
      tag.pdfjsK += a.kendall;
      tag.geoK += g.kendall;
      if (show && t.artifacts.length) shown.push(`  p${page.n} artifacts: ${t.artifacts.map((l) => JSON.stringify(cut(l.text, 30))).join(', ')}`);
      if (show && a.backwards) {
        const pos = new Map(t.order.map((l, i) => [l, i]));
        for (let i = 1; i < inTree.length; i++)
          if (pos.get(inTree[i]!)! < pos.get(inTree[i - 1]!)!)
            shown.push(`  p${page.n} pdf.js vs tags: ${JSON.stringify(cut(inTree[i - 1]!.text, 40))} -> ${JSON.stringify(cut(inTree[i]!.text, 40))}`);
      }
    }
  }
  console.log(`${name}: ${d.pages.length} pages (${twoCol} two-column), ${lines} lines; pdf.js order vs geometric: ${back} backward steps on ${pagesDiffer} pages`);
  if (tag.pages)
    console.log(
      `  tagged (${tag.pages} pages): backward steps against the structure tree: pdf.js ${tag.pdfjsBack}, geometric ${tag.geoBack} of ${tag.pairs} line pairs;` +
        ` mean Kendall distance pdf.js ${(tag.pdfjsK / tag.pages).toFixed(3)}, geometric ${(tag.geoK / tag.pages).toFixed(3)}; lines outside the tree (artifacts) ${tag.artifacts}`,
    );
  if (show) console.log(shown.slice(0, 60).join('\n'));
}
