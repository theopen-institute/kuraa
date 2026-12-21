#!/usr/bin/env node
// kuraa-component check [folder] [--published <folder>]: what is wrong with a built component before anyone adds it
// (checkComponent), each said; nothing said, and exit 0, where it is ready to add. With --published, the package of the
// version published (unpacked), whose own points this one's are held to: none taking a new major (1000).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { checkComponent } from './index.js';

const args = process.argv.slice(2);
const at = args.indexOf('--published');
const publishedDir = at >= 0 ? args[at + 1] : undefined;
const [command, dir = '.'] = args.filter((_, i) => at < 0 || (i !== at && i !== at + 1));
if (command !== 'check' || (at >= 0 && !publishedDir)) {
  console.error('kuraa-component check [folder] [--published <folder>]   what is wrong with a built component before anyone adds it');
  process.exit(2);
}
let published: { [point: string]: string } | undefined;
if (publishedDir) {
  try {
    published = (JSON.parse(readFileSync(join(publishedDir, 'package.json'), 'utf8')) as { kuraa?: { provides?: { [point: string]: string } } }).kuraa?.provides ?? {};
  } catch {
    console.error(`${publishedDir} has no package.json that can be read`);
    process.exit(2);
  }
}
const problems = await checkComponent(dir, published ? { published } : {});
for (const p of problems) console.error(`- ${p}`);
if (!problems.length) console.log('Ready to add.');
process.exit(problems.length ? 1 : 0);
