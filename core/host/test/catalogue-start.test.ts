// Kuraa's own components from the catalogue (0944 §4, step 4): a version fetched only as the catalogue lists it (its
// size, hash, package and manifest), run in the carried copy's place as the host starts, where newer and not withdrawn;
// one that cannot be loaded, or whose host stopped within its first minute, marked bad here and the carried copy kept.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { ed25519 } from '@noble/curves/ed25519.js';
import { zipSync, strToU8 } from 'fflate';
import type { HostFeature } from '@kuraa-writer/host-kit';
import { badVersions, fetchVersion, fetchedVersions, pruneFetched, toFetch } from '../src/catalogue-fetched.js';
import { carriedOf, trialPassed, withCatalogueComponents } from '../src/catalogue-start.js';
import { CATALOGUE_DIR } from '../src/catalogue-store.js';
import type { Catalogue } from '../src/catalogue.js';

const secret = ed25519.utils.randomSecretKey();
const KEY = Buffer.from(ed25519.getPublicKey(secret)).toString('base64');

const manifest = { id: 'demo', host: './host.mjs', brings: { features: ['demo'] }, requires: { 'kuraa.host': '6.0' } };

/** A built component's zip: its package.json and its host half, saying which it is (or throwing as it is loaded). */
function zipOf(version: string, o: { throws?: boolean; manifest?: object } = {}): Uint8Array {
  return zipSync({
    'package.json': strToU8(JSON.stringify({ name: '@kuraa-writer/demo', version, type: 'module', kuraa: o.manifest ?? manifest })),
    'host.mjs': strToU8(o.throws ? "throw new Error('broken');\n" : `export default { id: 'demo', label: 'fetched ${version}', workspace: () => ({}) };\n`),
  });
}

const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
const urlOf = (v: string) => `https://example.org/components/demo/demo-${v}.zip`;

function catalogueOf(zips: { [version: string]: Uint8Array }, withdrawn: string[] = []): Catalogue {
  return {
    catalogue: 1, serial: 1, issued: '2026-12-19T10:00:00Z', expires: '2099-01-01T00:00:00Z',
    components: [{
      id: 'demo', label: 'Demo', description: '', author: { name: 'Kuraa' },
      versions: Object.entries(zips).map(([version, bytes]) => ({ version, manifest, package: '@kuraa-writer/demo', writes: [], archive: { url: urlOf(version), size: bytes.byteLength, sha256: sha(bytes) }, withdrawn: withdrawn.includes(version) })),
    }],
  };
}

const serving = (zips: { [version: string]: Uint8Array }): typeof fetch => (async (url: string | URL | Request) => {
  const v = Object.keys(zips).find((k) => urlOf(k) === String(url));
  return v ? new Response(Buffer.from(zips[v]!)) : new Response('', { status: 404 });
}) as typeof fetch;

/** The catalogue kept, as fetchCatalogue keeps it, signed. */
function keep(dir: string, c: Catalogue): void {
  const bytes = new TextEncoder().encode(JSON.stringify(c));
  mkdirSync(join(dir, CATALOGUE_DIR), { recursive: true });
  writeFileSync(join(dir, CATALOGUE_DIR, 'catalogue.json.sig'), Buffer.from(ed25519.sign(bytes, secret)).toString('base64'));
  writeFileSync(join(dir, CATALOGUE_DIR, 'catalogue.json'), bytes);
}

/** A host's options carrying demo 1.0.0. */
const carried = () => ({
  features: [{ id: 'demo', label: 'carried', workspace: () => ({}) } as unknown as HostFeature, { id: 'other', label: 'other' } as unknown as HostFeature],
  manifests: [{ ...manifest, version: '1.0.0' }, { id: 'other', version: '2.0.0' }],
});

const labels = (o: { features?: HostFeature[] }) => (o.features ?? []).map((f) => (f as { label?: string }).label);

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'kuraa-catalogue-start-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('a version fetched (0944 §2, §4)', () => {
  it('is kept only as the catalogue lists it: its hash, its package, its manifest', async () => {
    const good = zipOf('1.1.0');
    const c = catalogueOf({ '1.1.0': good });
    const v = c.components[0]!.versions[0]!;
    await expect(fetchVersion(dir, 'demo', v, serving({ '1.1.0': zipOf('1.1.0', { throws: true }) }))).rejects.toThrow(/size|hash/);
    await expect(fetchVersion(dir, 'demo', { ...v, archive: { ...v.archive, size: zipOf('1.1.0', { manifest: { ...manifest, brings: { features: ['demo', 'x'] } } }).byteLength, sha256: sha(zipOf('1.1.0', { manifest: { ...manifest, brings: { features: ['demo', 'x'] } } })) } }, serving({ '1.1.0': zipOf('1.1.0', { manifest: { ...manifest, brings: { features: ['demo', 'x'] } } }) }))).rejects.toThrow('manifest is not the one the catalogue lists');
    expect(await fetchedVersions(dir, 'demo')).toEqual([]);
    await fetchVersion(dir, 'demo', v, serving({ '1.1.0': good }));
    expect(await fetchedVersions(dir, 'demo')).toEqual(['1.1.0']);
  });

  it('is the newest this host would run, newer than the one in use, not withdrawn', async () => {
    const zips = { '0.9.0': zipOf('0.9.0'), '1.1.0': zipOf('1.1.0'), '1.2.0': zipOf('1.2.0') };
    expect((await toFetch(dir, catalogueOf(zips, ['1.2.0']), carriedOf(carried()), 'node')).map((x) => x.version.version)).toEqual(['1.1.0']);
    expect(await toFetch(dir, catalogueOf({ '0.9.0': zips['0.9.0'] }), carriedOf(carried()), 'node')).toEqual([]);
  });

  it('is taken away once neither in use nor the newest', async () => {
    const zips = { '1.1.0': zipOf('1.1.0'), '1.2.0': zipOf('1.2.0'), '1.3.0': zipOf('1.3.0') };
    const c = catalogueOf(zips);
    for (const v of c.components[0]!.versions) await fetchVersion(dir, 'demo', v, serving(zips));
    await pruneFetched(dir, new Map([['demo', ['1.1.0']]]));
    expect(await fetchedVersions(dir, 'demo')).toEqual(['1.3.0', '1.1.0']);
  });
});

describe('the host started with the catalogue’s versions (0944 §4)', () => {
  async function fetched(zips: { [version: string]: Uint8Array }, withdrawn: string[] = []): Promise<void> {
    const c = catalogueOf(zips, withdrawn);
    keep(dir, c);
    for (const v of c.components[0]!.versions) await fetchVersion(dir, 'demo', v, serving(zips));
  }

  it('runs the newest fetched in the carried copy’s place, on trial until it has run a minute', async () => {
    await fetched({ '1.1.0': zipOf('1.1.0') });
    const r = await withCatalogueComponents(carried(), dir, undefined, { keys: [KEY] });
    // At the carried copy's place in the order (1000 K10), not after every other.
    expect(labels(r.hosts)).toEqual(['fetched 1.1.0', 'other']);
    expect((r.hosts.manifests as { id: string }[]).map((m) => m.id)).toEqual(['demo', 'other']);
    expect(r.replaced.get('demo')).toEqual({ version: '1.1.0', carried: '1.0.0' });
    expect(carriedOf(r.hosts).get('demo')).toBe('1.1.0');
    expect(r.trial).toEqual({ demo: '1.1.0' });
    expect(existsSync(join(dir, CATALOGUE_DIR, 'trials', `${process.pid}.json`))).toBe(true);
    await trialPassed(dir, r.trial);
    expect(existsSync(join(dir, CATALOGUE_DIR, 'trials', `${process.pid}.json`))).toBe(false);
    // Passed: not on trial as the host starts with it again.
    expect((await withCatalogueComponents(carried(), dir, undefined, { keys: [KEY] })).trial).toEqual({});
  });

  it('keeps the carried copy where the fetched one is withdrawn, not newer, or the catalogue is not Kuraa’s', async () => {
    await fetched({ '1.1.0': zipOf('1.1.0') }, ['1.1.0']);
    expect(labels((await withCatalogueComponents(carried(), dir, undefined, { keys: [KEY] })).hosts)).toEqual(['carried', 'other']);
    rmSync(dir, { recursive: true });
    await fetched({ '1.1.0': zipOf('1.1.0') });
    expect(labels((await withCatalogueComponents({ ...carried(), manifests: [{ ...manifest, version: '1.1.0' }] }, dir, undefined, { keys: [KEY] })).hosts)).toEqual(['carried', 'other']);
    expect(labels((await withCatalogueComponents(carried(), dir, undefined, { keys: [Buffer.from(ed25519.getPublicKey(ed25519.utils.randomSecretKey())).toString('base64')] })).hosts)).toEqual(['carried', 'other']);
  });

  it('marks bad one that cannot be loaded, and runs the carried copy', async () => {
    await fetched({ '1.1.0': zipOf('1.1.0', { throws: true }) });
    const r = await withCatalogueComponents(carried(), dir, undefined, { keys: [KEY] });
    expect(labels(r.hosts)).toEqual(['carried', 'other']);
    expect((await badVersions(dir)).get('demo')?.get('1.1.0')).toContain('broken');
  });

  it('marks bad the versions of a host that stopped on trial, and starts with the carried copy', async () => {
    await fetched({ '1.1.0': zipOf('1.1.0') });
    // A process that has ended, its trial left as it was.
    const gone = spawnSync(process.execPath, ['-e', '']).pid!;
    mkdirSync(join(dir, CATALOGUE_DIR, 'trials'), { recursive: true });
    writeFileSync(join(dir, CATALOGUE_DIR, 'trials', `${gone}.json`), JSON.stringify({ versions: { demo: '1.1.0' }, since: 0 }));
    // One still running (this process's) is left as it is.
    writeFileSync(join(dir, CATALOGUE_DIR, 'trials', `${process.ppid}.json`), JSON.stringify({ versions: { demo: '1.1.0' }, since: 0 }));
    const r = await withCatalogueComponents(carried(), dir, undefined, { keys: [KEY] });
    expect(labels(r.hosts)).toEqual(['carried', 'other']);
    expect((await badVersions(dir)).get('demo')?.has('1.1.0')).toBe(true);
    expect(existsSync(join(dir, CATALOGUE_DIR, 'trials', `${gone}.json`))).toBe(false);
    expect(JSON.parse(readFileSync(join(dir, CATALOGUE_DIR, 'trials', `${process.ppid}.json`), 'utf8')).versions).toEqual({ demo: '1.1.0' });
  });
});
