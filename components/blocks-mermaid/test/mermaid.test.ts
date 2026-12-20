// Mermaid's renderer (0196, step 12): its version Mermaid's own, which keeps what it draws apart from an older one's;
// and Mermaid downloaded when first asked for (0492), pinned as the lockfile pins it, kept in one folder whose modules
// import only each other.
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { isBlockRenderer } from '@kuraa-writer/format-kit';
import { CARRIED, loadsFromOutside, MERMAID_VERSION, mermaidRenderer, mermaidSettings } from '../src/index.js';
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

describe('Mermaid downloaded (0492)', () => {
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

// 0972 (security audit of 2026-12-20, CP-2): a diagram had every reader's page load an address as it was drawn.
describe('a diagram loads nothing from the web as it is drawn', () => {
  it('cannot turn on HTML labels, CSS or fonts of its own, by a directive or its front matter', async () => {
    const { default: mermaid } = await import('mermaid');
    mermaid.initialize(mermaidSettings({ id: 'm1', scheme: 'light', tokens: {} }));
    const directive = '%%{init: {"htmlLabels": true, "themeCSS": "g { mask-image: url(https://t.example/a) }", "fontFamily": "x", "dompurifyConfig": {"ADD_TAGS": ["img"]}, "flowchart": {"htmlLabels": true, "curve": "step"}, "theme": "forest"}}%%\nflowchart LR\n  A --> B';
    const front = '---\nconfig:\n  htmlLabels: true\n  themeCSS: "g { fill: red }"\n  flowchart:\n    htmlLabels: true\n---\nflowchart LR\n  A --> B';
    for (const text of [directive, front]) {
      await mermaid.parse(text);
      const c = mermaid.mermaidAPI.getConfig();
      expect(c.htmlLabels).toBe(false);
      expect(c.flowchart?.htmlLabels).toBe(false);
      expect(c.themeCSS).toBeUndefined();
      expect(c.dompurifyConfig).toBeUndefined();
    }
    // What is harmless it still may: its theme, its curves.
    await mermaid.parse(directive);
    expect(mermaid.mermaidAPI.getConfig()).toMatchObject({ theme: 'forest', flowchart: { curve: 'step' } });
  });

  it('is refused where it names a picture or CSS on the web, however written', () => {
    for (const text of [
      'flowchart LR\n  A@{ img: "https://t.example/a.png", label: "x" } --> B',
      "flowchart LR\n  A@{ label: '}', img: //t.example/a.png }",
      'flowchart LR\n  A@{ img: HTTP:t.example }',
      'flowchart LR\n  A@{ "\\x69mg": "x" }',
      'flowchart LR\n  A@{ label: &a "https://t.example/a.png", img: *a }',
      'flowchart LR\n  A@{ img: >-\n    https://t.example/a.png\n  }',
      'sequenceDiagram\n  participant A\n  properties A: {"icon": "https://t.example/a.png"}',
      'flowchart LR\n  A --> B\n  classDef c mask-image:url(https://t.example/a)',
      'flowchart LR\n  A --> B\n  style A mask-image:u\\72l(//t.example/a)',
      'flowchart LR\n  A --> B\n  style A mask-image:image-set("a.png" 1x, "ht\ttps://t.example/a" 2x)',
      '%%{init: {"themeCSS": "g { filter: url(https://t.example/f.svg#f) }"}}%%\nflowchart LR\n  A --> B',
    ]) expect(loadsFromOutside(text), text).toBe(true);
  });

  it('is drawn where its pictures are icons by name and its addresses are only text', () => {
    for (const text of [
      'flowchart LR\n  A["https://example.org/ is a site"] -- "see //example.org" --> B',
      'flowchart LR\n  A@{ icon: "fa:user", form: "square", label: "User" } --> B@{ shape: rect }',
      'flowchart LR\n  A@{ img: "pictures/a.png" }',
      'sequenceDiagram\n  participant A\n  properties A: {"class": "x", "icon": "@clock"}\n  links A: {"Site": "https://example.org/"}',
      'flowchart LR\n  A --> B\n  click A href "https://example.org/"\n  classDef c fill:#f9f,stroke:#333,stroke-width:4px',
    ]) expect(loadsFromOutside(text), text).toBe(false);
  });
});
