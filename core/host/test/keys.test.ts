// Key pairs kept in files (keys.ts): made once, never written over.
import { describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createOnly, keptKey, keyJson } from '../src/base/keys.js';
import { readPair, SIGNING } from '../src/storedKeys.js';
import { DATA_FORMAT_FILE, markDataFormat, unknownDataFormat } from '../src/base/newerData.js';
import crypto from 'hypercore-crypto';

const dir = () => mkdtempSync(join(tmpdir(), 'kuraa-keys-'));

describe('kept keys', () => {
  it('are made once, the same for everyone asking at once, readable only by their owner', async () => {
    const file = join(dir(), 'nested', 'device.json');
    const keys = await Promise.all([keptKey(file), keptKey(file), keptKey(file)]);
    expect(new Set(keys.map((k) => k.publicKey.toString('hex'))).size).toBe(1);
    expect(JSON.parse(readFileSync(file, 'utf8')).publicKey).toBe(keys[0]!.publicKey.toString('hex'));
    if (process.platform !== 'win32') expect(statSync(file).mode & 0o777).toBe(0o600);
  });

  it('take the key another process made first', async () => {
    const file = join(dir(), 'signing.json');
    const theirs = crypto.keyPair();
    // As another process would have it: written whole, before this one asks.
    expect(await createOnly(file, keyJson(theirs))).toBe(true);
    expect(await createOnly(file, '{}')).toBe(false);
    expect((await keptKey(file)).publicKey.toString('hex')).toBe(theirs.publicKey.toString('hex'));
  });

  it('never replace a key they cannot read', async () => {
    const file = join(dir(), 'device.json');
    writeFileSync(file, '{"secretKey": "not a key"}');
    await expect(keptKey(file)).rejects.toThrow('damaged');
    expect(readFileSync(file, 'utf8')).toBe('{"secretKey": "not a key"}');
    // One whose halves disagree is damaged too.
    const other = join(dir(), 'device.json');
    writeFileSync(other, JSON.stringify({ publicKey: '22'.repeat(32), secretKey: `${'00'.repeat(32)}${'11'.repeat(32)}` }));
    await expect(keptKey(other)).rejects.toThrow('damaged');
  });

  // 0644: an older Kuraa meeting a key file a newer one wrote says so, and never calls it damaged (nor says to move it
  // aside, which would make the computer a new device to every workspace).
  it('say a key file of a newer form is a newer Kuraa’s, not damaged, and leave it as it is', async () => {
    const pub = crypto.keyPair().publicKey.toString('hex');
    // As 0576 writes it, read by a reader that knows no `keyStore` (keys.ts's, as 0.25.2's knew none): newer.
    const file = join(dir(), 'signing.json');
    const stored = JSON.stringify({ publicKey: pub, keyStore: `signing/${pub}` });
    writeFileSync(file, stored);
    const read = keptKey(file);
    await expect(read).rejects.toThrow('newer Kuraa');
    await expect(read).rejects.not.toThrow(/damaged|move it aside/);
    await expect(read).rejects.toMatchObject({ code: 'KURAA_NEWER_DATA' });
    expect(readFileSync(file, 'utf8')).toBe(stored);
    // A form after this code's, said by its number, even where its key would read.
    const later = join(dir(), 'device.json');
    writeFileSync(later, keyJson(crypto.keyPair()).replace('"format":1', '"format":2'));
    await expect(keptKey(later)).rejects.toThrow('newer Kuraa');
    // Through storedKeys.ts: no secret beside a field it does not know.
    const unknown = join(dir(), 'signing.json');
    writeFileSync(unknown, JSON.stringify({ publicKey: pub, keyVault: 'somewhere' }));
    await expect(readPair(unknown, SIGNING)).rejects.toThrow('newer Kuraa');
    // A box key, which is made anew where damaged, is not where it is newer.
    await expect(readPair(unknown, { ...SIGNING, kind: 'box', damaged: 'replace' })).rejects.toThrow('newer Kuraa');
    expect(JSON.parse(readFileSync(unknown, 'utf8')).keyVault).toBe('somewhere');
    // What does not parse, or whose key does not check out, is still damaged.
    const broken = join(dir(), 'signing.json');
    writeFileSync(broken, '{"publicKey": "ab", "secret');
    await expect(readPair(broken, SIGNING)).rejects.toThrow('damaged');
    // And a key written now says its form, which keeps it readable here.
    const now = join(dir(), 'device.json');
    const made = await keptKey(now);
    expect(JSON.parse(readFileSync(now, 'utf8')).format).toBe(1);
    expect((await keptKey(now)).publicKey.equals(made.publicKey)).toBe(true);
  });

  it('a folder a newer Kuraa said it needs more of is known as one, before any file of it is read', async () => {
    const home = dir();
    expect(await unknownDataFormat(home)).toEqual([]);
    await markDataFormat(home);
    expect(await unknownDataFormat(home)).toEqual([]);
    const said = JSON.parse(readFileSync(join(home, DATA_FORMAT_FILE), 'utf8')) as { requires: string[] };
    writeFileSync(join(home, DATA_FORMAT_FILE), JSON.stringify({ requires: [...said.requires, 'keys-elsewhere'] }));
    expect(await unknownDataFormat(home)).toEqual(['keys-elsewhere']);
    // Marked again by this Kuraa, the newer one's name stays.
    await markDataFormat(home);
    expect(await unknownDataFormat(home)).toEqual(['keys-elsewhere']);
  });
});
