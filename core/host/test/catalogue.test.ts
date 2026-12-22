// The catalogue (0944 §2, §4): read only where signed by a key the host carries, of a form it knows, no older than the
// last read; and the version a host runs chosen from it, the carried copy its floor.
import { describe, expect, it } from 'vitest';
import { ed25519 } from '@noble/curves/ed25519.js';
import { CATALOGUE_KEYS, chooseVersion, chooseVersions, offeredFor, providedOf, readCatalogue, versionProblem, type Catalogue, type CatalogueComponent, type CatalogueVersion } from '../src/catalogue.js';
import { OFFERED } from '../src/manifest-schema.js';

const secret = ed25519.utils.randomSecretKey();
const KEY = Buffer.from(ed25519.getPublicKey(secret)).toString('base64');
const other = ed25519.utils.randomSecretKey();
const sign = (bytes: Uint8Array, s = secret) => Buffer.from(ed25519.sign(bytes, s)).toString('base64');
const bytesOf = (c: unknown) => new TextEncoder().encode(JSON.stringify(c));

/** A manifest this host serves: a host half and a page half, the points it requires at the versions offered. */
const manifest = (o: { host?: string; runtimes?: string[] } = {}) => ({
  id: 'example.words',
  label: 'Words',
  host: './dist/host.js',
  page: './dist/client.js',
  runtimes: o.runtimes ?? ['node', 'bare'],
  brings: { features: ['example.words'] },
  requires: { 'kuraa.host': o.host ?? OFFERED['kuraa.host'], 'kuraa.page': OFFERED['kuraa.page'] },
});

const version = (v: string, o: Partial<CatalogueVersion> & { host?: string; runtimes?: string[] } = {}): CatalogueVersion => ({
  version: v,
  package: '@example/words',
  manifest: o.manifest ?? manifest(o),
  writes: [],
  archive: { url: `https://example.org/words-${v}.zip`, size: 100, sha256: 'a'.repeat(64) },
  withdrawn: o.withdrawn ?? false,
});

const component = (versions: CatalogueVersion[]): CatalogueComponent => ({ id: 'example.words', label: 'Words', description: '', author: { name: 'Example' }, versions });

const catalogue = (o: Partial<Catalogue> = {}): Catalogue => ({
  catalogue: 1,
  serial: 5,
  issued: '2026-12-19T10:00:00Z',
  expires: '2027-01-18T10:00:00Z',
  components: [component([version('1.0.0')])],
  ...o,
});

const NOW = new Date('2026-12-20T00:00:00Z');

describe('a catalogue read (0944 §2)', () => {
  it('carries Kuraa’s keys, each an Ed25519 public key; without one, it trusts no catalogue', () => {
    expect(CATALOGUE_KEYS.length).toBeGreaterThan(0);
    for (const k of CATALOGUE_KEYS) expect(Buffer.from(k, 'base64')).toHaveLength(32);
    const bytes = bytesOf(catalogue());
    expect(() => readCatalogue(bytes, sign(bytes))).toThrow('not signed by Kuraa’s key');
    expect(() => readCatalogue(bytes, sign(bytes), { keys: [] })).toThrow('carries no catalogue key');
  });

  it('is read where signed by a key it carries, the one in use or the one to follow it', () => {
    const bytes = bytesOf(catalogue());
    const read = readCatalogue(bytes, sign(bytes), { keys: [KEY], now: NOW });
    expect(read.expired).toBe(false);
    expect(read.catalogue.components[0]!.versions[0]!.version).toBe('1.0.0');
    const next = Buffer.from(ed25519.getPublicKey(other)).toString('base64');
    expect(() => readCatalogue(bytes, sign(bytes, other), { keys: [KEY, next], now: NOW })).not.toThrow();
  });

  it('is refused signed by another key, or changed after it was signed', () => {
    const bytes = bytesOf(catalogue());
    expect(() => readCatalogue(bytes, sign(bytes, other), { keys: [KEY] })).toThrow('not signed by Kuraa’s key');
    const changed = bytesOf(catalogue({ serial: 6 }));
    expect(() => readCatalogue(changed, sign(bytes), { keys: [KEY] })).toThrow('not signed by Kuraa’s key');
    expect(() => readCatalogue(bytes, 'not base64 at all!', { keys: [KEY] })).toThrow();
  });

  it('is refused older than the last read here, so an old one cannot be replayed; the same one read again is fine', () => {
    const bytes = bytesOf(catalogue({ serial: 5 }));
    expect(() => readCatalogue(bytes, sign(bytes), { keys: [KEY], lastSerial: 6 })).toThrow('older (5) than one already read here (6)');
    expect(() => readCatalogue(bytes, sign(bytes), { keys: [KEY], lastSerial: 5 })).not.toThrow();
  });

  it('says a newer form needs a newer Kuraa, and refuses one not as it should be', () => {
    const newer = bytesOf({ ...catalogue(), catalogue: 2 });
    expect(() => readCatalogue(newer, sign(newer), { keys: [KEY] })).toThrow('needs a newer Kuraa');
    const plain = bytesOf({ ...catalogue(), components: [{ ...component([version('1.0.0')]), versions: [{ ...version('1.0.0'), archive: { url: 'http://example.org/x.zip', size: 1, sha256: 'a'.repeat(64) } }] }] });
    expect(() => readCatalogue(plain, sign(plain), { keys: [KEY] })).toThrow('https');
  });

  it('refuses a component or a version listed twice, and a version whose manifest is of another id', () => {
    const twice = bytesOf(catalogue({ components: [component([version('1.0.0')]), component([version('1.1.0')])] }));
    expect(() => readCatalogue(twice, sign(twice), { keys: [KEY] })).toThrow('lists example.words twice');
    const versions = bytesOf(catalogue({ components: [component([version('1.0.0'), version('1.0.0')])] }));
    expect(() => readCatalogue(versions, sign(versions), { keys: [KEY] })).toThrow('lists example.words 1.0.0 twice');
    const other = bytesOf(catalogue({ components: [component([version('1.0.0', { manifest: { ...manifest(), id: 'example.other' } })])] }));
    expect(() => readCatalogue(other, sign(other), { keys: [KEY] })).toThrow('manifest of another id');
  });

  it('is read past its time, said to be expired', () => {
    const bytes = bytesOf(catalogue());
    expect(readCatalogue(bytes, sign(bytes), { keys: [KEY], now: new Date('2027-02-01T00:00:00Z') }).expired).toBe(true);
  });
});

describe('the version a host runs (0944 §4)', () => {
  it('is the newest it may run', () => {
    expect(chooseVersion(component([version('1.0.0'), version('1.2.0'), version('1.1.0')]), 'node')?.version).toBe('1.2.0');
  });

  it('passes over one withdrawn, one that failed its trial here, one that needs a newer Kuraa, one that does not run here', () => {
    const [major, minor] = OFFERED['kuraa.host']!.split('.').map(Number);
    const newer = `${major}.${minor! + 1}`;
    const c = component([version('1.0.0'), version('1.1.0', { withdrawn: true }), version('1.2.0'), version('1.3.0', { host: newer }), version('1.4.0', { runtimes: ['node'] })]);
    expect(chooseVersion(c, 'node', { bad: new Set(['1.2.0']) })?.version).toBe('1.4.0');
    expect(chooseVersion(c, 'bare', { bad: new Set(['1.2.0']) })?.version).toBe('1.0.0');
    expect(versionProblem(version('1.3.0', { host: newer }), 'node')).toContain('needs a newer Kuraa');
    expect(versionProblem(version('1.4.0', { runtimes: ['node'] }), 'bare')).toContain('does not run on this device');
    expect(versionProblem(version('1.1.0', { withdrawn: true }), 'node')).toBe('it was withdrawn');
  });

  it('is said for Settings for each component here with a newer version: offered, or the newest and why it may not run', () => {
    const [major, minor] = OFFERED['kuraa.host']!.split('.').map(Number);
    const c = catalogue({ components: [component([version('1.0.0'), version('1.1.0'), version('1.2.0', { host: `${major}.${minor! + 1}` })])] });
    expect(offeredFor(c, new Map([['example.words', '1.0.0']]), 'node')).toEqual({ 'example.words': { version: '1.1.0' } });
    expect(offeredFor(c, new Map([['example.words', '1.1.0']]), 'node')).toEqual({ 'example.words': { version: '1.2.0', problem: expect.stringContaining('needs a newer Kuraa') } });
    expect(offeredFor(c, new Map([['example.words', '1.2.0']]), 'node')).toEqual({});
    expect(offeredFor(c, new Map(), 'node')).toEqual({});
  });

  it('is the carried copy (null) where nothing offered is newer than it: the carried copy is the floor', () => {
    const c = component([version('1.0.0'), version('1.2.0')]);
    expect(chooseVersion(c, 'node', { carried: '1.2.0' })).toBeNull();
    expect(chooseVersion(c, 'node', { carried: '1.3.0' })).toBeNull();
    expect(chooseVersion(c, 'node', { carried: '1.1.0' })?.version).toBe('1.2.0');
    expect(chooseVersion(component([]), 'node')).toBeNull();
  });
});

describe('versions chosen over the set (1000 K10)', () => {
  /** Kuraa's own read aloud, providing its voices' point, and a voice requiring it. */
  const reader = (v: string, provides: string) => ({ ...version(v), package: '@kuraa-writer/read-aloud', manifest: { ...manifest(), id: 'read-aloud', brings: { features: ['read-aloud'] }, provides: { 'read-aloud.voices': provides } } });
  const voice = (v: string, needs: string) => ({ ...version(v), package: '@kuraa-writer/voice', manifest: { ...manifest(), id: 'voice', brings: { features: ['voice'] }, requires: { ...manifest().requires, 'read-aloud.voices': needs } } });
  const listed = (id: string, versions: CatalogueVersion[]): CatalogueComponent => ({ id, label: id, description: '', author: { name: 'Kuraa' }, versions });
  const carried = new Map([['read-aloud', '1.0.0'], ['voice', '1.0.0']]);
  const set = providedOf([{ id: 'read-aloud', provides: { 'read-aloud.voices': '1.1' } }, { id: 'voice' }]);
  const have = (id: string) => (carried.has(id) ? { carried: carried.get(id)! } : null);

  it('passes over a version needing a point no component here provides at its minor, saying which', () => {
    const c = listed('voice', [voice('1.1.0', '1.1'), voice('1.2.0', '1.2')]);
    expect(chooseVersion(c, 'node', { carried: '1.0.0', set })?.version).toBe('1.1.0');
    expect([...chooseVersions([c], 'node', have, set)].map(([id, v]) => [id, v.version])).toEqual([['voice', '1.1.0']]);
    expect(offeredFor({ ...catalogue(), components: [listed('voice', [voice('1.2.0', '1.2')])] }, carried, 'node', undefined, set))
      .toEqual({ voice: { version: '1.2.0', problem: 'it needs read-aloud.voices 1.2, which nothing here provides (here: 1.1)' } });
  });

  it('chooses it with the newer version of the one that brings the point', () => {
    const chosen = chooseVersions([listed('voice', [voice('1.2.0', '1.2')]), listed('read-aloud', [reader('1.1.0', '1.2')])], 'node', have, set);
    expect(Object.fromEntries([...chosen].map(([id, v]) => [id, v.version]))).toEqual({ voice: '1.2.0', 'read-aloud': '1.1.0' });
  });

  it('passes over a version of a provider that gives its point at another major, or no longer gives it', () => {
    expect(chooseVersion(listed('read-aloud', [reader('1.1.0', '2.0')]), 'node', { carried: '1.0.0', set })).toBeNull();
    expect(chooseVersion(listed('read-aloud', [reader('1.1.0', '1.0')]), 'node', { carried: '1.0.0', set })).toBeNull();
    expect(chooseVersion(listed('read-aloud', [reader('1.1.0', '1.3')]), 'node', { carried: '1.0.0', set })?.version).toBe('1.1.0');
  });
});
