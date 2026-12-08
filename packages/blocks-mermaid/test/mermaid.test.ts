// Mermaid's renderer (0196, step 12): its version Mermaid's own, which keeps what it draws apart from an older one's;
// and Mermaid downloaded when first asked for (0491), pinned as the lockfile pins it, kept in one folder whose modules
// import only each other.
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { isBlockRenderer } from '@kuraa-writer/format-kit';
import { CARRIED, MERMAID_VERSION, mermaidRenderer } from '../src/index.js';
import { flatMermaid, MERMAID_ENTRY, mermaidDownload } from '../src/host.js';
import sources from '../src/sources.json' with { type: 'json' };

const require = createRequire(import.meta.url);
const installed = dirname(require.resolve('mermaid/package.json'));

describe('Mermaid’s renderer', () => {
  it('claims ```mermaid, its version the one installed', () => {
    const pkg = JSON.parse(readFileSync(join(installed, 'package.json'), 'utf8')) as { version: string };
    expect(MERMAID_VERSION).toBe(pkg.version);
    expect(mermaidRenderer).toMatchObject({ id: 'mermaid', languages: ['mermaid'], version: pkg.version });
    expect(isBlockRenderer(mermaidRenderer)).toBe(true);
  });

  it('needs Mermaid downloaded, where the page does not carry it', () => {
    expect(CARRIED).toBe(false);
    expect(mermaidRenderer.needs).toEqual([mermaidDownload.id]);
  });
});

describe('Mermaid downloaded (0491)', () => {
  it('is the version installed, with the checksum the lockfile has for it', () => {
    expect(sources.mermaid.version).toBe(MERMAID_VERSION);
    expect(sources.mermaid.url).toBe(`https://registry.npmjs.org/mermaid/-/mermaid-${MERMAID_VERSION}.tgz`);
    const lock = readFileSync(fileURLToPath(new URL('../../../pnpm-lock.yaml', import.meta.url)), 'utf8');
    const at = lock.indexOf(`\n  mermaid@${MERMAID_VERSION}:\n`);
    expect(at).toBeGreaterThan(0);
    expect(/integrity: (sha512-[^}\s]+)/.exec(lock.slice(at))?.[1]).toBe(`sha512-${sources.mermaid.sha512}`);
  });

  it('keeps its ES build in one folder, each import naming a module beside it', () => {
    // The package's files as its archive names them.
    const files = new Map<string, Buffer>([[`package/dist/${MERMAID_ENTRY}`, readFileSync(join(installed, 'dist', MERMAID_ENTRY))]]);
    const chunks = join(installed, 'dist', 'chunks', 'mermaid.esm.min');
    for (const name of readdirSync(chunks)) files.set(`package/dist/chunks/mermaid.esm.min/${name}`, readFileSync(join(chunks, name)));
    files.set('package/dist/mermaid.core.mjs', Buffer.from('not kept'));
    const flat = flatMermaid(files);
    expect(flat.has(MERMAID_ENTRY)).toBe(true);
    expect([...flat.keys()].every((n) => n.endsWith('.mjs') && !n.includes('/'))).toBe(true);
    expect(flat.size).toBeGreaterThan(50);
    // Static and dynamic imports alike, of a relative module: each one of the folder's.
    for (const [name, data] of flat) {
      for (const m of data.toString('utf8').matchAll(/(?:from|import)\s*\(?\s*"(\.{1,2}\/[^"]+)"/g)) {
        const to = m[1]!;
        expect(to.startsWith('./') && flat.has(to.slice(2)), `${name} imports ${to}`).toBe(true);
      }
    }
  });
});
