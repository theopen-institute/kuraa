// 3b. Reached around the package (by file path), rm6.js alone is not enough where Uint8Array has no toHex()
// (Node 24): it uses toHex(), whose core-js polyfill only raw.js imports, so a page's author table (block 9)
// fails to parse and is kept as an unknown block, `authors` empty, with no error. Exported, the parser should
// import what it uses. Run on its own (nothing of rmapi-js loaded before it).
import { readFileSync } from 'node:fs';

const dist = new URL('./node_modules/rmapi-js/dist/', import.meta.url);
const file = new URL('./fixture/554d7afd-2e5d-47a5-a558-8f78acaba934/1b5e91d2-bad6-466e-a753-18c778a4f47e.rm', import.meta.url);
console.log(`Node ${process.version}: Uint8Array.prototype.toHex ${typeof Uint8Array.prototype.toHex === 'function' ? 'built in' : 'missing'}`);
const { parseRmScene } = await import(new URL('rm6.js', dist).href);
const bytes = new Uint8Array(readFileSync(file));
const alone = parseRmScene(bytes);
console.log(`rm6.js alone: first block ${alone.blocks[0].type}${alone.blocks[0].blockType ? ` (block ${alone.blocks[0].blockType})` : ''}, authors ${alone.authors.size}`);
await import(new URL('raw.js', dist).href);
const after = parseRmScene(bytes);
console.log(`with raw.js (and its polyfills) loaded: first block ${after.blocks[0].type}, authors ${after.authors.size}`);
