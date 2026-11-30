// A recovery key made in the browser (0170) is one the host takes: an identity made on the server
// commits to its public half; the line the browser shows recovers it there, once.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPersonFor, readRecoveryLine, recoverPersonFor } from '../../../packages/host/src/peers/person.js';
import { newRecoveryKey, recoveryLine } from '../src/recoveryKey.js';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe('a recovery key made in the browser (0170)', () => {
  it('is committed to by an identity made elsewhere, and recovers it, once', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-recovery-'));
    dirs.push(dir);
    const file = join(dir, 'person.json');
    const key = await newRecoveryKey();
    expect(key.publicKey).toMatch(/^[0-9a-f]{64}$/);
    expect(key.secretKey).toMatch(/^[0-9a-f]{128}$/);
    expect(key.secretKey.slice(64)).toBe(key.publicKey);
    const person = await createPersonFor('Bo', key.publicKey, file);
    const line = recoveryLine(person.name, key, person.events);
    expect(readRecoveryLine(line)).toEqual({ id: person.id, name: 'Bo' });

    // Recovered: the key used is the identity's now; the next is another made in the browser.
    const next = await newRecoveryKey();
    const after = await recoverPersonFor(line, [], next.publicKey, file);
    expect(after.id).toBe(person.id);
    expect(after.publicKey.toString('hex')).toBe(key.publicKey);
    // Used: refused again; the next line recovers it.
    await expect(recoverPersonFor(line, [], (await newRecoveryKey()).publicKey, file)).rejects.toThrow('not the one this identity is waiting for');
    const again = await recoverPersonFor(recoveryLine('Bo', next, after.events), [], (await newRecoveryKey()).publicKey, file);
    expect(again.publicKey.toString('hex')).toBe(next.publicKey);
  });

  it('is refused for another identity', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-recovery-'));
    dirs.push(dir);
    const a = await newRecoveryKey();
    const b = await newRecoveryKey();
    const pa = await createPersonFor('Ada', a.publicKey, join(dir, 'a.json'));
    await createPersonFor('Bo', b.publicKey, join(dir, 'b.json'));
    await expect(recoverPersonFor(recoveryLine('Ada', a, pa.events), [], (await newRecoveryKey()).publicKey, join(dir, 'b.json'))).rejects.toThrow('not the one');
  });
});
