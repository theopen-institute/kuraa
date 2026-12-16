// What is fetched when first needed (0135): with nothing on this computer, a
// render asks for pandoc (a PDF, once pandoc is here, for Typst) rather than
// failing, and the downloads say they are not here; npm's archives are read.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pandocDownloads, pandocRenderer, untar } from '../src/index.js';

const ctx = (scratch: string) => ({ scratch, workspace: scratch, read: async () => null, timeLimitMs: 10_000, signal: new AbortController().signal, log: () => undefined, status: () => undefined });

describe('what pandoc and Typst need, fetched when first needed', () => {
  let cache: string;
  const saved = { tools: process.env.KURAA_RENDER_TOOLS, pandoc: process.env.KURAA_PANDOC_WASM, typst: process.env.KURAA_TYPST_WASM, fonts: process.env.KURAA_TYPST_FONTS };
  beforeEach(() => {
    cache = mkdtempSync(join(tmpdir(), 'kuraa-render-tools-'));
    process.env.KURAA_RENDER_TOOLS = cache;
    delete process.env.KURAA_PANDOC_WASM;
    delete process.env.KURAA_TYPST_WASM;
    delete process.env.KURAA_TYPST_FONTS;
  });
  afterEach(() => {
    for (const [k, v] of Object.entries({ KURAA_RENDER_TOOLS: saved.tools, KURAA_PANDOC_WASM: saved.pandoc, KURAA_TYPST_WASM: saved.typst, KURAA_TYPST_FONTS: saved.fonts })) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    rmSync(cache, { recursive: true, force: true });
  });

  it('a render asks for pandoc to be downloaded, nothing being unavailable meanwhile', async () => {
    expect(await pandocRenderer.unavailable('html')).toBeNull();
    const r = await pandocRenderer.render(ctx(cache), { input: join(cache, 'in.md'), format: 'html' });
    expect(r.ok).toBe(false);
    expect(r.needs).toEqual({ tool: 'pandoc' });
    expect(r.message).toMatch(/needs pandoc, which is downloaded once for this computer \(\d+ MB\)/);
  });

  it('says what it downloads, and that none is here', async () => {
    expect(pandocDownloads.map((d) => d.id)).toEqual(['pandoc', 'typst']);
    for (const d of pandocDownloads) {
      expect(d.downloadBytes).toBeGreaterThan(5_000_000);
      expect(await d.present()).toBeNull();
    }
  });

  it('reads the files of an npm archive', () => {
    const header = (name: string, size: number) => {
      const h = Buffer.alloc(512);
      h.write(name, 0);
      h.write(size.toString(8).padStart(11, '0'), 124);
      h.write('0', 156);
      return h;
    };
    const body = Buffer.from('hello');
    const tar = Buffer.concat([header('package/pkg/a.mjs', body.length), body, Buffer.alloc(512 - body.length), Buffer.alloc(1024)]);
    const files = untar(tar);
    expect(files.get('package/pkg/a.mjs')?.toString()).toBe('hello');
  });
});
