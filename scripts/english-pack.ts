// Kuraa's own English pack written from the code (docs/decisions/0269-languages-as-components.md):
//
//   pnpm english      writes components/language-en/en.json
//
// Run it after changing any translated table's English (a `strings.ts` made with `messages()`); a test fails until
// en.json is the same as the code.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { englishPack, sourceFiles } from '../components/language-en/src/sources.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const pack = await englishPack(ROOT);
writeFileSync(join(ROOT, 'components/language-en/en.json'), `${JSON.stringify(pack, null, 2)}\n`);
const count = Object.values(pack.messages).reduce((n, keys) => n + Object.keys(keys).length, 0);
console.log(`en.json: ${count} messages, from ${sourceFiles(ROOT).join(', ')}`);
