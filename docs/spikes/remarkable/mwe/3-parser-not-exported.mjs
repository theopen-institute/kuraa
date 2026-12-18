// 3. The .rm parser (parseRm, parseRmScene, serializeRm) is only reachable through the cloud (getRmPages):
// it is not exported from the package root, and the package's "exports" closes its own files. A page read
// from a backup, over USB or over SSH cannot be parsed without reaching around the package.
import { readFileSync } from 'node:fs';
import * as rmapi from 'rmapi-js';

const exported = ['parseRm', 'parseRmScene', 'serializeRm', 'serializeRmScene'].filter((n) => n in rmapi);
console.log(`exported from 'rmapi-js': ${exported.length ? exported.join(', ') : 'none of parseRm, parseRmScene, serializeRm, serializeRmScene'}`);
try {
  await import('rmapi-js/dist/rm6.js');
  console.log("import('rmapi-js/dist/rm6.js'): allowed");
} catch (e) {
  console.log(`import('rmapi-js/dist/rm6.js'): ${e.code ?? e.message}`);
}
const file = new URL('./fixture/554d7afd-2e5d-47a5-a558-8f78acaba934/1b5e91d2-bad6-466e-a753-18c778a4f47e.rm', import.meta.url);
console.log(`a local page file of ${readFileSync(file).length} bytes, which there is no supported way to parse`);

