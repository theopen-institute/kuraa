// The JSON Schemas of what a component's author writes (0344), made from the schemas the host checks it with, into the
// published test kit (packages/component-test/schemas/), where an author's editor or own checks find them; a theme or a
// language pack may name its own at its top:
//   "$schema": "./node_modules/@kuraa-writer/component-test/schemas/theme.schema.json"
// `pnpm schemas` writes them; packages/host/test/json-schemas.test.ts fails while one written is not as made.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { jsonSchemas } from '../packages/host/src/json-schemas.js';

const dir = fileURLToPath(new URL('../packages/component-test/schemas/', import.meta.url));
mkdirSync(dir, { recursive: true });
for (const [name, text] of Object.entries(jsonSchemas())) {
  writeFileSync(`${dir}${name}`, text);
  console.log(`schemas/${name}`);
}
