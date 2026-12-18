// The frozen test components (0434 §7), each built once by the template's build (tools/component-template/build.mjs), as an
// author builds one, into its built/, which is committed and never made again: frozen.test.ts runs each against today's
// host and page, so that the major it was built against still working is a tested claim.
//
//   node dev/tools/component-test/frozen/build.mjs <folder>    build a new one (one with built/ already is refused)
//
// A new one is made at a point's new major, beside the old (`page-kit-2` beside `page-kit-1`), and the old kept.
import console from 'node:console';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import process from 'node:process';
import { buildComponent } from '../../../tools/component-template/build.mjs';

const names = process.argv.slice(2);
if (!names.length) throw new Error('Which? node dev/tools/component-test/frozen/build.mjs <folder> (one of its folders without built/)');
for (const name of names) {
  const root = join(import.meta.dirname, name);
  if (!existsSync(join(root, 'package.json'))) throw new Error(`${name} is not a frozen component's folder`);
  if (existsSync(join(root, 'built'))) throw new Error(`${name} is built already, and frozen: its build is never made again (make a new one beside it)`);
  await buildComponent(root, { outDir: join(root, 'built') });
  console.log(`frozen: ${name} built into ${name}/built`);
}
