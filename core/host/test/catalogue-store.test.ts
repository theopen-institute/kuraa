// The catalogue as a host keeps it (0931 §2, §4): fetched, checked, and kept in the Components folder in place of the
// one before; one older than that kept, or not signed by a key the host carries, refused, the one kept staying.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ed25519 } from '@noble/curves/ed25519.js';
import { CATALOGUE_DIR, fetchCatalogue, storedCatalogue } from '../src/catalogue-store.js';

const secret = ed25519.utils.randomSecretKey();
const KEY = Buffer.from(ed25519.getPublicKey(secret)).toString('base64');
const URL = 'https://example.org/components/catalogue.json';
const NOW = new Date('2026-12-20T00:00:00Z');

const catalogue = (serial: number) => ({ catalogue: 1, serial, issued: '2026-12-19T10:00:00Z', expires: '2027-01-18T10:00:00Z', components: [] });

/** A fetch answering the catalogue and its signature as published, signed by `by`. */
function published(serial: number, by = secret): typeof fetch {
  const bytes = new TextEncoder().encode(JSON.stringify(catalogue(serial)));
  const sig = Buffer.from(ed25519.sign(bytes, by)).toString('base64');
  return (async (url: string | URL | Request) => {
    const u = String(url);
    if (u === URL) return new Response(bytes);
    if (u === `${URL}.sig`) return new Response(sig);
    return new Response('', { status: 404 });
  }) as typeof fetch;
}

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'kuraa-catalogue-store-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('the catalogue kept (0931 §4)', () => {
  it('is none before the first fetch; fetched, it is kept, and read back checked', async () => {
    expect(await storedCatalogue(dir, { keys: [KEY], now: NOW })).toBeNull();
    const r = await fetchCatalogue(dir, { keys: [KEY], url: URL, now: NOW, fetch: published(3) });
    expect(r.problem).toBeNull();
    expect(r.read?.catalogue.serial).toBe(3);
    expect((await storedCatalogue(dir, { keys: [KEY], now: NOW }))?.catalogue.serial).toBe(3);
  });

  it('stays as it was where the one fetched is older, signed by another key, or not there', async () => {
    await fetchCatalogue(dir, { keys: [KEY], url: URL, now: NOW, fetch: published(5) });
    const older = await fetchCatalogue(dir, { keys: [KEY], url: URL, now: NOW, fetch: published(4) });
    expect(older.problem).toContain('older (4) than one already read here (5)');
    expect(older.read?.catalogue.serial).toBe(5);
    const other = await fetchCatalogue(dir, { keys: [KEY], url: URL, now: NOW, fetch: published(6, ed25519.utils.randomSecretKey()) });
    expect(other.problem).toContain('not signed by Kuraa’s key');
    const gone = await fetchCatalogue(dir, { keys: [KEY], url: 'https://example.org/elsewhere.json', now: NOW, fetch: published(6) });
    expect(gone.problem).toContain('answered 404');
    expect((await storedCatalogue(dir, { keys: [KEY], now: NOW }))?.catalogue.serial).toBe(5);
    expect((await fetchCatalogue(dir, { keys: [KEY], url: URL, now: NOW, fetch: published(6) })).read?.catalogue.serial).toBe(6);
  });

  it('is not read back where changed on the disk', async () => {
    await fetchCatalogue(dir, { keys: [KEY], url: URL, now: NOW, fetch: published(2) });
    writeFileSync(join(dir, CATALOGUE_DIR, 'catalogue.json'), JSON.stringify(catalogue(9)));
    expect(await storedCatalogue(dir, { keys: [KEY], now: NOW })).toBeNull();
  });

  it('fetches nothing where the host carries no key', async () => {
    const r = await fetchCatalogue(dir, { keys: [], url: URL, now: NOW, fetch: published(1) });
    expect(r).toEqual({ read: null, problem: 'this Kuraa carries no catalogue key yet' });
  });
});
