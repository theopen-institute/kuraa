#!/usr/bin/env node
// What Lucide's icons mean (1155): their tags, for an icon to be found by its meaning (the icon picker's search). Lucide
// keeps them apart from the `lucide` package the app has, in `lucide-static`, 60 MB of pictures; so they are taken from
// that once, for the version of `lucide` installed, and kept in the repository. Run after raising `lucide`:
//   node dev/scripts/lucide-tags.mjs
import console from 'node:console';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const editor = join(import.meta.dirname, '..', '..', 'components', 'text-editor');
const at = createRequire(join(editor, 'package.json')).resolve('lucide');
const lucide = at.slice(0, at.lastIndexOf('/lucide/') + '/lucide'.length);
const { version } = JSON.parse(readFileSync(join(lucide, 'package.json'), 'utf8'));
const answer = await globalThis.fetch(`https://unpkg.com/lucide-static@${version}/tags.json`);
if (!answer.ok) throw new Error(`Lucide's tags for ${version}: ${answer.status}`);
const tags = Object.entries(await answer.json()).sort(([a], [b]) => (a < b ? -1 : 1));
const out = join(editor, 'src', 'lucide-tags.json');
// One icon to a line, its tags apart by commas: small, and a change of Lucide's read as one.
writeFileSync(out, `{\n${tags.map(([name, words]) => `${JSON.stringify(name)}:${JSON.stringify(words.join(','))}`).join(',\n')}\n}\n`);
console.log(`${tags.length} icons' tags, of lucide ${version}`);
