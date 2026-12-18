// Decision 0252's spike: a `.rm` page file's blocks as the tablet wrote them, one line each, to see its
// conventions (authors, the tree, where strokes and highlights hang, how deletions are written).
//   node_modules/.bin/tsx docs/spikes/remarkable/dump.ts <file.rm> [...]
import { readFileSync } from 'node:fs';
import { crdtKey } from 'rmapi-js';
import { parseRm } from './node_modules/rmapi-js/dist/raw.js';
import type { RmBlock, SceneItem } from './node_modules/rmapi-js/dist/rm6.js';

const k = crdtKey;
const env = (i: SceneItem<unknown>) => `item ${k(i.itemId)} left ${k(i.leftId)} right ${k(i.rightId)} del ${i.deletedLength}`;

export function describe(b: RmBlock): string {
  const v = `v${b.minVersion}/${b.currentVersion}${b.extraData.length ? ` +${b.extraData.length}B` : ''}`;
  switch (b.type) {
    case 'migrationInfo': return `migrationInfo ${k(b.migrationId)} device ${b.isDevice} ${v}`;
    case 'sceneTree': return `sceneTree tree ${k(b.treeId)} node ${k(b.nodeId)} parent ${k(b.parentId)} update ${b.isUpdate} ${v}`;
    case 'treeNode': return `treeNode ${k(b.nodeId)} label "${b.label.value}"@${k(b.label.timestamp)} visible ${b.visible.value}${b.anchor ? ` anchor ${k(b.anchor.id.value)} type ${b.anchor.type.value} thr ${b.anchor.threshold.value} ox ${b.anchor.originX.value.toFixed(1)}` : ''} ${v}`;
    case 'sceneGroupItem': return `groupItem parent ${k(b.parentId)} ${env(b.item)} child ${b.item.value ? k(b.item.value) : '—'} ${v}`;
    case 'sceneLineItem': {
      const l = b.item.value;
      return `line parent ${k(b.parentId)} ${env(b.item)} ${l ? `tool ${l.tool} colour ${l.color} thick ${l.thicknessScale} pts ${l.points.length} first (${l.points[0]?.x.toFixed(0)},${l.points[0]?.y.toFixed(0)} w${l.points[0]?.width} p${l.points[0]?.pressure})${l.timestampId ? ` ts ${k(l.timestampId)}` : ''}${l.moveId ? ` move ${k(l.moveId)}` : ''}${l.colorRgba !== undefined ? ` rgba ${l.colorRgba.toString(16)}` : ''}` : 'NO VALUE'} ${v}`;
    }
    case 'sceneGlyphItem': {
      const g = b.item.value;
      return `glyph parent ${k(b.parentId)} ${env(b.item)} ${g ? `"${g.text.slice(0, 30)}" start ${g.start} len ${g.length} colour ${g.color} rects ${g.rectangles.map((r) => `${r.x.toFixed(0)},${r.y.toFixed(0)} ${r.w.toFixed(0)}x${r.h.toFixed(0)}`).join(' ')}` : 'NO VALUE'} ${v}`;
    }
    case 'sceneTextItem': return `textItem parent ${k(b.parentId)} ${env(b.item)} ${v}`;
    case 'sceneTombstone': return `tombstone parent ${k(b.parentId)} ${env(b.item)} ${v}`;
    case 'rootText': {
      const t = b.text;
      return `rootText ${k(b.blockId)} pos ${t.posX},${t.posY} width ${t.width} items ${t.items.map((i) => `[${env(i)} ${JSON.stringify(i.value)}]`).join(' ')} styles ${[...t.styles].map(([c, s]) => `${c}=${s.value}@${k(s.timestamp)}`).join(' ')} ${v}`;
    }
    case 'pageInfo': return `pageInfo loads ${b.loadsCount} merges ${b.mergesCount} chars ${b.textCharsCount} lines ${b.textLinesCount} folio ${b.typeFolioUseCount} ${v}`;
    case 'authorIds': return `authorIds ${[...b.authors].map(([n, u]) => `${n}=${u}`).join(' ')} ${v}`;
    case 'sceneInfo': return `sceneInfo layer ${k(b.currentLayer.value)} bg ${b.backgroundVisible?.value} root ${b.rootDocumentVisible?.value} paper ${b.paperSize} ${v}`;
    case 'unknown': return `unknown type ${b.blockType} ${b.data.length}B ${v}`;
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const f of process.argv.slice(2)) {
    const page = parseRm(new Uint8Array(readFileSync(f)));
    console.log(`== ${f} (version ${page.version})`);
    if (page.version !== 6) continue;
    for (const b of page.blocks) console.log(describe(b));
  }
}
