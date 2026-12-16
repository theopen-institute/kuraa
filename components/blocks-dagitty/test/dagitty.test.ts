// DAGitty's block (0475): its renderer as the core takes it, and its library fetched, checked and served, never carried.
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isBlockRenderer } from '@kuraa-writer/format-kit';
import { DAGITTY_VERSION, dagittyRenderer } from '../src/index.js';
import { dagittyDownload, dagittyFile } from '../src/host.js';
import sources from '../src/sources.json' with { type: 'json' };

describe('DAGitty’s renderer', () => {
  it('claims ```dagitty, needs its library downloaded and changes its block in the drawing', () => {
    expect(isBlockRenderer(dagittyRenderer)).toBe(true);
    expect(dagittyRenderer).toMatchObject({ id: 'dagitty', languages: ['dagitty'], needs: [dagittyDownload.id], version: DAGITTY_VERSION });
    expect(typeof dagittyRenderer.edit).toBe('function');
    expect(dagittyDownload.version).toBe(DAGITTY_VERSION);
  });

  it('pins a file of DAGitty’s own repository at one commit', () => {
    const f = sources.dagitty.files['dagitty.js'];
    expect(f.url).toBe(`https://raw.githubusercontent.com/jtextor/dagitty/${sources.dagitty.commit}/gui/js/dagitty.js`);
    expect(f.sha256).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('DAGitty’s library, a download', () => {
  let cache: string;
  beforeEach(() => {
    cache = mkdtempSync(join(tmpdir(), 'kuraa-dagitty-'));
    vi.stubEnv('KURAA_RENDER_TOOLS', cache);
    vi.stubEnv('KURAA_DAGITTY', '');
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    rmSync(cache, { recursive: true, force: true });
  });
  const answering = (body: string) => vi.stubGlobal('fetch', vi.fn(async () => new Response(body)));

  it('keeps nothing that is not what it should be', async () => {
    answering('not DAGitty');
    await expect(dagittyDownload.fetch({ progress: () => {} })).rejects.toThrow(/not what it should be/);
    expect(await dagittyDownload.present()).toBeNull();
    expect(dagittyFile()).toBeNull();
    // Nor half a file.
    expect(readdirSync(cache).flatMap((d) => readdirSync(join(cache, d)))).toEqual([]);
  });

  it('keeps what it pinned, and serves pages that file alone', async () => {
    // The pinned sum made to be this body's, as the real file's is.
    const body = 'window.DAGitty = {};';
    const f = sources.dagitty.files['dagitty.js'];
    const was = f.sha256;
    f.sha256 = createHash('sha256').update(body).digest('hex');
    try {
      answering(body);
      await dagittyDownload.fetch({ progress: () => {} });
    } finally {
      f.sha256 = was;
    }
    const kept = dagittyFile();
    expect(kept && existsSync(kept)).toBe(true);
    expect(await dagittyDownload.present()).toMatchObject({ size: body.length });
    expect(await dagittyDownload.served!('dagitty.js')).toBe(kept);
    expect(await dagittyDownload.served!('host.js')).toBeNull();
    // Fetched once: a second ask finds it here.
    await dagittyDownload.fetch({ progress: () => {} });
    expect(fetch).toHaveBeenCalledTimes(1);
    await dagittyDownload.remove();
    expect(dagittyFile()).toBeNull();
  });

  it('uses a copy of one’s own where KURAA_DAGITTY names one', async () => {
    const own = join(cache, 'mine.js');
    writeFileSync(own, '//');
    vi.stubEnv('KURAA_DAGITTY', own);
    expect(await dagittyDownload.served!('dagitty.js')).toBe(own);
    await dagittyDownload.remove(); // never one's own
    expect(existsSync(own)).toBe(true);
  });
});
