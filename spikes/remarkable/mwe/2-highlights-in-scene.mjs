// 2. A PDF highlighted on a reMarkable Paper Pro (software 3.x, 2026): its highlights are glyph items in the
// page's own .rm scene, and the document has no .highlights/ files. getHighlightPages() reads only those files,
// so it finds none; getRmPages() shows all five. (The fixture is that document, with the owner's handwriting taken
// out and the tablet's id in the page's author table replaced by a made-up one.)
import { remarkable, register } from 'rmapi-js';
import { startStub } from './stub.mjs';

const stub = await startStub();
const api = await remarkable(await register('abcdefgh', { authHost: stub.url }), stub.hosts);
const [doc] = await api.listItems(true);
console.log(`document: ${doc.visibleName} (${doc.fileType})`);

const highlights = await api.getHighlightPages(doc);
console.log(`getHighlightPages(): ${highlights.size} page(s) with highlights`);

const pages = await api.getRmPages(doc);
for (const [id, page] of pages) {
  const glyphs = page.blocks.filter((b) => b.type === 'sceneGlyphItem' && b.item.value).map((b) => b.item.value.text);
  console.log(`getRmPages(): page ${id.slice(0, 8)}… holds ${glyphs.length} highlight(s):`);
  for (const t of glyphs) console.log(`   “${t}”`);
}
stub.close();
