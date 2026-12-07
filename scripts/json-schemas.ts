// The JSON Schemas of what a component's author writes (0344), made from the schemas the host checks it with, into the
// published test kit (packages/component-test/schemas/), where an author's editor or own checks find them; a theme or a
// language pack may name its own at its top:
//   "$schema": "./node_modules/@kuraa-writer/component-test/schemas/theme.schema.json"
// `pnpm schemas` writes them; packages/host/test/json-schemas.test.ts fails while one written is not as made, and so does
// `--check` (which `pnpm lint` runs, scripts/lint-made.mjs, 0470), saying which, without writing.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { jsonSchemas } from '../packages/host/src/json-schemas.js';

const dir = fileURLToPath(new URL('../packages/component-test/schemas/', import.meta.url));
if (process.argv.includes('--check')) {
  const stale = Object.entries(jsonSchemas()).filter(([name, text]) => !existsSync(`${dir}${name}`) || readFileSync(`${dir}${name}`, 'utf8') !== text);
  for (const [name] of stale) console.log(`packages/component-test/schemas/${name} is not as the host's schemas make it`);
  process.exit(stale.length ? 1 : 0);
}
mkdirSync(dir, { recursive: true });
for (const [name, text] of Object.entries(jsonSchemas())) {
  writeFileSync(`${dir}${name}`, text);
  console.log(`schemas/${name}`);
}
