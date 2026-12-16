// An error is never absence (0832): only "no such file" is nothing there; any other failure to read or look is thrown,
// and a file there but damaged is never written over.
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { absent, isThere, present, readIfThere, readIfThereSync } from '../src/base/files.js';
import { existsExactly } from '../src/worktree-paths.js';
import { revokedKeys } from '../src/peers/revoked.js';
import { keptRelayKey } from '../src/peers/relay.js';
import { markDataFormat, unknownDataFormat } from '../src/base/newerData.js';

const shut: string[] = [];
afterEach(() => {
  for (const d of shut.splice(0)) chmodSync(d, 0o700);
});

const fresh = () => mkdtempSync(join(tmpdir(), 'kuraa-absent-'));

/** A folder holding `name`, that cannot be looked into: a look at the file fails, and not for its being gone. */
function closedOver(name: string): string {
  const dir = join(fresh(), 'closed');
  mkdirSync(dir);
  writeFileSync(join(dir, name), 'kept');
  chmodSync(dir, 0o000);
  shut.push(dir);
  return join(dir, name);
}

describe('an error is never absence (0832)', () => {
  it('takes only "no such file" for nothing there', async () => {
    const dir = fresh();
    expect(await readIfThere(join(dir, 'none'))).toBeNull();
    expect(readIfThereSync(join(dir, 'none', 'deeper'))).toBeNull();
    expect(isThere(join(dir, 'none'))).toBe(false);
    expect(absent(Object.assign(new Error('gone'), { code: 'ENOENT' }), [])).toEqual([]);
    expect(() => absent(Object.assign(new Error('disk'), { code: 'EIO' }), [])).toThrow('disk');
  });

  it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)('throws where a file could not be looked at, never taking it for gone', async () => {
    const file = closedOver('chapter.md');
    expect(() => isThere(file)).toThrow(/EACCES/);
    expect(() => present(file)).toThrow(/EACCES/);
    // What a commit asks before it stages a path as deleted.
    expect(() => existsExactly(file)).toThrow(/EACCES/);
    await expect(readIfThere(file)).rejects.toThrow(/EACCES/);
  });

  it('refuses a list of revoked keys it cannot read, never reading it as none', async () => {
    const file = join(fresh(), 'revoked.json');
    expect(await revokedKeys(file)).toEqual([]);
    writeFileSync(file, '[{"key":');
    await expect(revokedKeys(file)).rejects.toThrow(/could not be read/);
  });

  it('never makes a relay key over one it cannot read', async () => {
    const file = join(fresh(), 'relay.json');
    writeFileSync(file, '{ not json');
    await expect(keptRelayKey(file)).rejects.toThrow(/could not be read/);
    expect(readFileSync(file, 'utf8')).toBe('{ not json');
    const made = join(fresh(), 'relay.json');
    const key = await keptRelayKey(made);
    expect((await keptRelayKey(made)).publicKey.equals(key.publicKey)).toBe(true);
  });

  it('never writes over a data format it cannot read', async () => {
    const dir = fresh();
    writeFileSync(join(dir, 'format.json'), '{ "requires": ["a-newer-one"');
    // Not refused for it (nothing said), and not written over.
    expect(await unknownDataFormat(dir)).toEqual([]);
    await expect(markDataFormat(dir)).rejects.toThrow(/not written over/);
    expect(readFileSync(join(dir, 'format.json'), 'utf8')).toContain('a-newer-one');
  });
});
