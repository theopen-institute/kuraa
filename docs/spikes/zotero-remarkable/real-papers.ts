// 0251's step 5, read only (run from the repository's top: node_modules/.bin/tsx docs/spikes/zotero-remarkable/real-papers.ts [how many]). A dozen PDFs from the owner's Zotero library,
// downloaded to memory, read by `pdfGlyphs`, compared with pdf.js's own text: how much of the text the glyph reader
// finds, how many glyphs have a cap height, any failure. Prints counts only, never the papers' text.
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { getDocument } from '../../components/format-pdf/node_modules/pdfjs-dist/legacy/build/pdf.mjs';
import { pdfGlyphs } from '../../components/format-pdf/src/glyphs.ts';

const key = (JSON.parse(readFileSync(join(homedir(), '.kuraa/references/zotero.json'), 'utf8')) as { credential: string }).credential;
const H = { 'Zotero-API-Key': key, 'Zotero-API-Version': '3' };
// The person's own library, the one their key may write to, as Kuraa keeps it.
const LIB = `/${(JSON.parse(readFileSync(join(homedir(), '.kuraa/references/zotero.json'), 'utf8')) as { account: { libraries: { id: string; write: boolean }[] } }).account.libraries.find((l) => l.id.startsWith('users/'))!.id}`;
const N = Number(process.argv[2] ?? 12);

const list = await (await fetch(`https://api.zotero.org${LIB}/items?itemType=attachment&limit=100&sort=dateAdded&direction=desc`, { headers: H })).json() as { key: string; data: { contentType?: string; linkMode?: string; md5?: string } }[];
const pdfs = list.filter((a) => a.data.contentType === 'application/pdf' && a.data.linkMode === 'imported_file' && a.data.md5).slice(0, N);
console.log(`${pdfs.length} stored PDFs to read`);
const squash = (s: string) => s.normalize('NFKC').replace(/\s+/g, '');
let n = 0;
for (const a of pdfs) {
  n++;
  try {
    const r = await fetch(`https://api.zotero.org${LIB}/items/${a.key}/file`, { headers: H, redirect: 'manual' });
    const to = r.headers.get('location');
    if (!to) { console.log(`#${n}: no file (${r.status})`); continue; }
    const bytes = new Uint8Array(await (await fetch(to)).arrayBuffer());
    const t0 = Date.now();
    const pages = await pdfGlyphs(bytes);
    const ms = Date.now() - t0;
    const doc = await getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise;
    let textChars = 0, glyphChars = 0, withCap = 0, glyphs = 0, offPage = 0, rotated = 0;
    for (let i = 0; i < pages.length; i++) {
      const page = await doc.getPage(i + 1);
      if (page.rotate) rotated++;
      const tc = await page.getTextContent();
      textChars += squash((tc.items as { str?: string }[]).map((x) => x.str ?? '').join('')).length;
      const g = pages[i]!.glyphs;
      glyphs += g.length;
      glyphChars += squash(g.map((x) => x.text).join('')).length;
      withCap += g.filter((x) => x.cap !== null).length;
      offPage += g.filter((x) => x.x1 < -5 || x.x0 > pages[i]!.width + 5 || x.base < -5 || x.base > pages[i]!.height + 5).length;
    }
    const cover = textChars ? Math.round((glyphChars / textChars) * 1000) / 10 : 0;
    console.log(`#${n}: ${pages.length} pages, ${Math.round(bytes.length / 1024)} kB, read in ${ms} ms; text ${textChars} chars, glyphs give ${glyphChars} (${cover}%); ${glyphs ? Math.round((withCap / glyphs) * 100) : 0}% with a cap height; ${offPage} off the page; ${rotated} pages rotated; box ${pages[0]?.box.join(' ')}; labels ${pages[0]?.label ?? 'none'}`);
  } catch (e) {
    console.log(`#${n}: FAILED: ${(e as Error).message}`);
  }
}
