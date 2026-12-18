#!/usr/bin/env node
// kuraa-component check [folder]: what is wrong with a built component before anyone adds it (checkComponent), each
// said; nothing said, and exit 0, where it is ready to add.
import process from 'node:process';
import { checkComponent } from './index.js';

const [command, dir = '.'] = process.argv.slice(2);
if (command !== 'check') {
  console.error('kuraa-component check [folder]   what is wrong with a built component before anyone adds it');
  process.exit(2);
}
const problems = await checkComponent(dir);
for (const p of problems) console.error(`- ${p}`);
if (!problems.length) console.log('Ready to add.');
process.exit(problems.length ? 1 : 0);
