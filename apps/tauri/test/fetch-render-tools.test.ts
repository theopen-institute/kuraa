// What pnpm install fetches for rendering (dev/scripts/fetch-render-tools.mjs
// --quiet-fail): being offline is forgiven; a download that is not what its
// checksum says is not (0136). Either way nothing half fetched is left; Mermaid,
// placed from node_modules with no network (0492), is there whole either way.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execPath } from 'node:process';
import { describe, expect, it } from 'vitest';

const SCRIPT = resolve(import.meta.dirname, '../../../dev/scripts/fetch-render-tools.mjs');

/** Run the script as pnpm install does, with nothing fetched yet and the network answering as `fetch` (a module's text) says. */
function install(fetch: string): { status: number | null; stderr: string; left: string[] } {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-render-tools-'));
  const cache = join(dir, 'cache');
  const network = join(dir, 'network.mjs');
  writeFileSync(network, `globalThis.fetch = ${fetch};\n`);
  const run = spawnSync(execPath, ['--import', pathToFileURL(network).href, SCRIPT, '--quiet-fail'], { env: { ...process.env, KURAA_RENDER_TOOLS: cache }, encoding: 'utf8' });
  let left: string[] = [];
  try {
    // Mermaid is placed whole from node_modules before anything is fetched, needing no network (0492): not something
    // half fetched. A half-placed one would still be a mermaid-….tmp left behind.
    left = readdirSync(cache).filter((name) => !/^mermaid-[^/]+$/.test(name) || name.endsWith('.tmp'));
  } catch {
    // Nothing was made.
  }
  return { status: run.status, stderr: run.stderr, left };
}

describe('fetching pandoc and Typst’s fonts as pnpm install does', () => {
  it('goes on when offline, saying so, with nothing left behind', () => {
    const r = install(`async () => { throw new TypeError('fetch failed'); }`);
    expect(r.status).toBe(0);
    expect(r.stderr).toMatch(/Could not fetch pandoc and Typst's fonts \(https:\S+: fetch failed\)/);
    expect(r.left).toEqual([]);
  });

  it('fails on a download that is not what its checksum says, with nothing left behind', () => {
    const r = install(`async () => new Response('not pandoc')`);
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/What was downloaded is not what was expected, and was not kept: https:\/\/github\.com\/jgm\/pandoc\/.*checksum [0-9a-f]{64}, expected [0-9a-f]{64}/);
    expect(r.stderr).not.toContain('Could not fetch');
    expect(r.left).toEqual([]);
  });
});
