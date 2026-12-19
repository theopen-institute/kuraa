// Kuraa's components released on their own (0931 §2, §3): a folder zipped to the same bytes each time, and the next
// catalogue made from the last and signed, as the host reads it.
import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ed25519 } from '@noble/curves/ed25519.js';
import { readCatalogue, type CatalogueVersion } from '../../../../core/host/src/catalogue.js';
import { OFFERED } from '../../../../core/host/src/manifest-schema.js';
import { catalogueBytes, nextCatalogue, publicKeyOf, sha256, writeCatalogue, zipFolder } from '../../../scripts/component-release.js';

const version = (v: string): CatalogueVersion => ({
  version: v,
  package: '@example/words',
  manifest: { id: 'example.words', label: 'Words', page: './dist/client.js', brings: { features: ['example.words'] }, requires: { 'kuraa.page': OFFERED['kuraa.page'] } },
  writes: [],
  archive: { url: `https://example.org/words-${v}.zip`, size: 10, sha256: 'b'.repeat(64) },
  withdrawn: false,
});
const words = { id: 'example.words', label: 'Words', description: '', author: { name: 'Example' } };

describe('a folder zipped (0931 §2)', () => {
  it('to the same bytes, whenever its files were written', () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-zip-'));
    try {
      mkdirSync(join(dir, 'dist'));
      writeFileSync(join(dir, 'package.json'), '{}');
      writeFileSync(join(dir, 'dist', 'client.js'), 'export default {};');
      const first = sha256(zipFolder(dir));
      utimesSync(join(dir, 'package.json'), new Date(2001, 1, 1), new Date(2001, 1, 1));
      expect(sha256(zipFolder(dir))).toBe(first);
      writeFileSync(join(dir, 'package.json'), '{ }');
      expect(sha256(zipFolder(dir))).not.toBe(first);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('the next catalogue (0931 §2)', () => {
  const now = new Date('2026-12-19T10:00:00Z');

  it('is the first, serial 1, good for thirty days; then one higher with each version added', () => {
    const first = nextCatalogue(null, words, version('1.0.0'), now);
    expect(first).toMatchObject({ catalogue: 1, serial: 1, issued: '2026-12-19T10:00:00.000Z', expires: '2027-01-18T10:00:00.000Z' });
    const second = nextCatalogue(first, words, version('1.1.0'), now);
    expect(second.serial).toBe(2);
    expect(second.components[0]!.versions.map((v) => v.version)).toEqual(['1.0.0', '1.1.0']);
    expect(first.components[0]!.versions).toHaveLength(1);
  });

  it('refuses a version listed already: a version names one archive for good', () => {
    const first = nextCatalogue(null, words, version('1.0.0'), now);
    expect(() => nextCatalogue(first, words, version('1.0.0'), now)).toThrow('listed already');
  });

  it('is written signed, and read by the host with the key’s public half', () => {
    const secret = ed25519.utils.randomSecretKey();
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-catalogue-'));
    try {
      const c = nextCatalogue(null, words, version('1.0.0'), now);
      writeCatalogue(c, dir, secret);
      const bytes = readFileSync(join(dir, 'catalogue.json'));
      expect(new Uint8Array(bytes)).toEqual(catalogueBytes(c));
      const read = readCatalogue(bytes, readFileSync(join(dir, 'catalogue.json.sig'), 'utf8'), { keys: [publicKeyOf(secret)], now });
      expect(read.catalogue.components[0]!.id).toBe('example.words');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
