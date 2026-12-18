// Kuraa's own English pack written from the code (docs/decisions/0269-languages-as-components.md):
//
//   pnpm english      writes components/language-en/en.json
//   pnpm english --check   says whether it is as the code makes it, writing nothing (lint-made.mjs, `pnpm lint`)
//
// Run it after changing any translated table's English (a `strings.ts` made with `messages()`); `pnpm lint` and a test
// fail until en.json is the same as the code.
import console from 'node:console';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { englishPack, sourceFiles } from '../../components/language-en/src/sources.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const pack = await englishPack(ROOT);
const file = join(ROOT, 'components/language-en/en.json');
const made = `${JSON.stringify(pack, null, 2)}\n`;
if (process.argv.includes('--check')) {
  let was = '';
  try {
    was = readFileSync(file, 'utf8');
  } catch {
    // None yet: not as made.
  }
  if (was !== made) {
    console.error('components/language-en/en.json is not the English in the code');
    process.exit(1);
  }
  process.exit(0);
}
writeFileSync(file, made);
const count = Object.values(pack.messages).reduce((n, keys) => n + Object.keys(keys).length, 0);
console.log(`en.json: ${count} messages, from ${sourceFiles(ROOT).join(', ')}`);
