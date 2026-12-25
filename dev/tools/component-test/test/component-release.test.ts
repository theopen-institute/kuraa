// Kuraa's components released on their own (0944 §2, §3): a folder zipped to the same bytes each time, and the next
// catalogue made from the last and signed, as the host reads it.
import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ed25519 } from '@noble/curves/ed25519.js';
import { readCatalogue, type CatalogueVersion } from '../../../../core/host/src/catalogue.js';
import { OFFERED } from '../../../../core/host/src/manifest-schema.js';
import { catalogueBytes, fromTag, nextCatalogue, pageProblem, publicKeyOf, renewedCatalogue, sha256, tagOf, tagProblem, withdrawnFrom, writeCatalogue, zipFolder, type Run } from '../../../scripts/component-release.js';
import { isAbout, releasesToTry } from '../../../scripts/component-tests.js';

describe('a release’s tag (0944 §3)', () => {
  it('is component/<id>@<version>, read back as the workflow has it', () => {
    expect(tagOf('khaani', '0.2.0')).toBe('component/khaani@0.2.0');
    expect(fromTag('refs/tags/component/khaani@0.2.0')).toEqual({ id: 'khaani', version: '0.2.0' });
    expect(fromTag('component/blocks-mermaid@1.0.0-beta.1')).toEqual({ id: 'blocks-mermaid', version: '1.0.0-beta.1' });
    expect(() => fromTag('v0.34.1')).toThrow('release tag');
    expect(() => fromTag('component/khaani@latest')).toThrow();
  });
});

describe('what a component’s release is tested by (1034)', () => {
  it('is tried in the newest patch of each of the app’s last three minors, none before the catalogue', () => {
    expect(releasesToTry(['0.34.1', '0.35.0', '0.35.1', '0.36.10', '0.36.4', '0.37.0', '0.37.1', '0.38.0-beta.1'])).toEqual(['0.37.1', '0.36.10', '0.35.1']);
    expect(releasesToTry(['0.33.0', '0.34.1', '0.35.0'])).toEqual(['0.35.0']);
    expect(releasesToTry(['0.35.0', '0.36.0', '0.37.0', '0.38.2'])).toEqual(['0.38.2', '0.37.0', '0.36.0']);
  });

  it('takes a test elsewhere that is named after it or imports it, not one of a component whose name begins alike', () => {
    const own = { id: 'files', dir: 'files', package: '@kuraa-writer/files' };
    expect(isAbout('core/host/test/files.test.ts', '', own)).toBe(true);
    expect(isAbout('core/host/test/x.test.ts', "import a from '@kuraa-writer/files/contract';", own)).toBe(true);
    expect(isAbout('core/host/test/x.test.ts', "import a from '../../../components/files/src/index.js';", own)).toBe(true);
    expect(isAbout('core/host/test/x.test.ts', "import a from '@kuraa-writer/files-more'; import b from '../../../components/files-more/x.js';", own)).toBe(false);
  });

  it('asks, where it has a page part, for a page that starts it in the carried one’s place', () => {
    const page = (v?: string) => pageProblem({ id: 'khaani', page: './client.js', requires: v ? { 'kuraa.page': v } : {} });
    expect(page('6.0')).toContain('lose its page');
    expect(page('5.4')).toContain('lose its page');
    expect([page('6.2'), page('6.10'), page('7.0'), page()]).toEqual([null, null, null, null]);
    expect(pageProblem({ id: 'x', requires: { 'kuraa.host': '6.0' } })).toBeNull();
  });

  it('may be given its tag again where its tests failed and main has moved on, and never where it is out or being tested', () => {
    const run = (o: Partial<Run>): Run => ({ id: 7, head_sha: 'aaa', status: 'completed', conclusion: 'failure', created_at: '2026-12-25T10:00:00Z', html_url: 'https://example.org/7', ...o });
    expect(tagProblem('t', 'bbb', [run({})])).toBeNull();
    expect(tagProblem('t', 'aaa', [run({})])).toContain('gh run rerun 7 --failed');
    expect(tagProblem('t', 'bbb', [run({ status: 'in_progress', conclusion: null })])).toContain('being tested');
    expect(tagProblem('t', 'bbb', [run({}), run({ conclusion: 'success', created_at: '2026-12-25T11:00:00Z' })])).toContain('released already');
    expect(tagProblem('t', 'bbb', [])).toContain('released already');
  });
});

const version = (v: string): CatalogueVersion => ({
  version: v,
  package: '@example/words',
  manifest: { id: 'example.words', label: 'Words', page: './dist/client.js', brings: { features: ['example.words'] }, requires: { 'kuraa.page': OFFERED['kuraa.page'] } },
  writes: [],
  archive: { url: `https://example.org/words-${v}.zip`, size: 10, sha256: 'b'.repeat(64) },
  withdrawn: false,
});
const words = { id: 'example.words', label: 'Words', description: '', author: { name: 'Example' } };

describe('a folder zipped (0944 §2)', () => {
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

describe('the next catalogue (0944 §2)', () => {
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

  it('is made again each week as it is, its serial one higher and good for thirty days more', () => {
    const first = nextCatalogue(null, words, version('1.0.0'), now);
    const later = new Date('2026-12-26T10:00:00Z');
    const renewed = renewedCatalogue(first, later);
    expect(renewed).toMatchObject({ serial: 2, expires: '2027-01-25T10:00:00.000Z', components: first.components });
  });

  it('withdraws a version listed, once', () => {
    const c = nextCatalogue(nextCatalogue(null, words, version('1.0.0'), now), words, version('1.1.0'), now);
    const w = withdrawnFrom(c, 'example.words', '1.1.0', now);
    expect(w.serial).toBe(3);
    expect(w.components[0]!.versions.map((v) => [v.version, v.withdrawn])).toEqual([['1.0.0', false], ['1.1.0', true]]);
    expect(() => withdrawnFrom(w, 'example.words', '1.1.0', now)).toThrow('withdrawn already');
    expect(() => withdrawnFrom(w, 'example.words', '2.0.0', now)).toThrow('not listed');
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
