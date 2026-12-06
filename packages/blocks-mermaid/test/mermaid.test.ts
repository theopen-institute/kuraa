// Mermaid's renderer (0196, step 12): its version Mermaid's own, which keeps what it draws apart from an older one's.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { isBlockRenderer } from '@kuraa-writer/editor-kit';
import { MERMAID_VERSION, mermaidRenderer } from '../src/index.js';

describe('Mermaid’s renderer', () => {
  it('claims ```mermaid, its version the one installed', () => {
    const require = createRequire(import.meta.url);
    const pkg = JSON.parse(readFileSync(require.resolve('mermaid/package.json'), 'utf8')) as { version: string };
    expect(MERMAID_VERSION).toBe(pkg.version);
    expect(mermaidRenderer).toMatchObject({ id: 'mermaid', languages: ['mermaid'], version: pkg.version });
    expect(isBlockRenderer(mermaidRenderer)).toBe(true);
  });
});
