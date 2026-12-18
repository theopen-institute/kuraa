// Decision 0252's spike: the colours the tablet keeps for highlights (a glyph's colour code and packed RGBA), and what
// rmapi-js names the codes. Run from the repository's top:
//   node_modules/.bin/tsx docs/spikes/remarkable/colours.ts <file.rm> [...]
import { readFileSync } from 'node:fs';
import { rmColors } from 'rmapi-js';
import { parseRm } from './node_modules/rmapi-js/dist/raw.js';

console.log('rmColors:', JSON.stringify(rmColors));
for (const f of process.argv.slice(2)) {
  const page = parseRm(new Uint8Array(readFileSync(f)));
  if (page.version !== 6) continue;
  for (const b of page.blocks) {
    if (b.type === 'sceneGlyphItem' && b.item.value) console.log('glyph', b.item.value.color, b.item.value.colorRgba?.toString(16), b.item.value.text.slice(0, 20));
    if (b.type === 'sceneLineItem' && b.item.value?.colorRgba !== undefined) console.log('line', b.item.value.tool, b.item.value.color, b.item.value.colorRgba.toString(16));
  }
}
