// Decision 0252's spike: how the tablet counts a PDF page's characters (a highlight's `start`), from the highlights it
// wrote on the field note's first page, against pdf.js's text. Run from the repository's top:
//   node_modules/.bin/tsx docs/spikes/remarkable/offsets.ts
import { readFileSync } from 'node:fs';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const pdf = new Uint8Array(readFileSync('components/device-remarkable/test/fixtures/field-note/554d7afd-2e5d-47a5-a558-8f78acaba934.pdf'));
const doc = await getDocument({ data: pdf }).promise;
const tc = await (await doc.getPage(1)).getTextContent();
const items = tc.items.filter((i) => 'str' in i) as { str: string; hasEOL: boolean; transform: number[] }[];
const T: [string, number][] = [['I never trusted the council', 133], ['reached the affluent streets first', 372], ['Her neighbour put it', 438], ['mattered to him. He', 541], ['described the same sequence:', 1195]];
const text = items.map((i) => i.str + (i.hasEOL ? '\n' : '')).join('');
for (const [s, want] of T) {
  const at = text.indexOf(s);
  const before = text.slice(0, at);
  const count = (re: RegExp) => (before.match(re) ?? []).length;
  void count;
  console.log(`${s.slice(0, 14).padEnd(14)} tablet-ours ${want - at}  EOLs ${count(/\n/g)}  runs ${items.filter((_, k) => items.slice(0, k + 1).map((i) => i.str + (i.hasEOL ? '\n' : '')).join('').length <= at).length}  spaces ${count(/ /g)}  non-ASCII ${count(/[^\x00-\x7f]/g)}  empty runs ${items.filter((i, k) => !i.str && items.slice(0, k).map((x) => x.str + (x.hasEOL ? '\n' : '')).join('').length < at).length}`);
}

// Each run up to the last target, to see where the tablet counts more than pdf.js.
let pos = 0;
for (const i of items) {
  if (pos > 1200) break;
  console.log(String(pos).padStart(5), JSON.stringify(i.str).slice(0, 90), i.hasEOL ? 'EOL' : '', 'x', i.transform[4]!.toFixed(1));
  pos += i.str.length + (i.hasEOL ? 1 : 0);
}
