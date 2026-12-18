// The JSON Schemas published for components' authors (0344) are as the host's schemas make them: one changed without
// `pnpm schemas` fails here.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { jsonSchemas } from '../src/json-schemas.js';

describe('the JSON Schemas published for authors', () => {
  it('are as the host’s schemas make them (pnpm schemas writes them)', () => {
    for (const [name, text] of Object.entries(jsonSchemas())) {
      const written = readFileSync(new URL(`../../../dev/tools/component-test/schemas/${name}`, import.meta.url), 'utf8');
      expect(written, `${name}: run pnpm schemas`).toBe(text);
    }
  });
});
