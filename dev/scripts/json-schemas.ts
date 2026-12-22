// The JSON Schemas of what a component's author writes (0344), made from the schemas the host checks it with (a shape's
// from the Shapes component's), into the
// published test kit (dev/tools/component-test/schemas/), where an author's editor or own checks find them; a theme or a
// language pack may name its own at its top:
//   "$schema": "./node_modules/@kuraa-writer/component-test/schemas/theme.schema.json"
// `pnpm schemas` writes them; core/host/test/json-schemas.test.ts fails while one written is not as made, and so does
// `--check` (which `pnpm lint` runs, dev/scripts/lint-made.mjs, 0470), saying which, without writing.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { shapeJsonSchema } from '../../components/shapes/src/json-schema.js';
import { jsonSchemas } from '../../core/host/src/json-schemas.js';

/** The host's, and a shape's, the Shapes component's (1000 M5): the core imports no component. */
const schemas = { ...jsonSchemas(), 'shape.schema.json': `${JSON.stringify(shapeJsonSchema(), null, 2)}\n` };

const dir = fileURLToPath(new URL('../tools/component-test/schemas/', import.meta.url));
if (process.argv.includes('--check')) {
  const stale = Object.entries(schemas).filter(([name, text]) => !existsSync(`${dir}${name}`) || readFileSync(`${dir}${name}`, 'utf8') !== text);
  for (const [name] of stale) console.log(`dev/tools/component-test/schemas/${name} is not as pnpm schemas makes it`);
  process.exit(stale.length ? 1 : 0);
}
mkdirSync(dir, { recursive: true });
for (const [name, text] of Object.entries(schemas)) {
  writeFileSync(`${dir}${name}`, text);
  console.log(`schemas/${name}`);
}
