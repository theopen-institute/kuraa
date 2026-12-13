// A recovery key made in the browser (0170) is one the host takes: an identity made on the server
// commits to its public half; the line the browser shows recovers it there, once.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPerson, createPersonFor, readRecoveryLine, recoverPersonFor, recoveryLine as lineOnComputer } from '../../../packages/host/src/peers/person.js';
import { backupOf, newRecoveryKey, parseRecoveryLine, recoveryLine } from '../src/recoveryKey.js';
import { backupNamed, backupOf as backupOnComputer } from '../../../packages/host/src/peers/backupKey.js';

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
    expect(readRecoveryLine(line)).toEqual({ id: person.id, name: 'Bo', keys: person.events.map((e) => e.key) });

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

  it('gives the same backup key here as on a computer, named in the identity’s log by what commits to it (0702)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-recovery-'));
    dirs.push(dir);
    const file = join(dir, 'person.json');
    const key = await newRecoveryKey();
    const backup = backupOf(key);
    expect(backup).toMatch(/^[0-9a-f]{64}$/);
    expect(backup).toBe(backupOnComputer({ secretKey: Buffer.from(key.secretKey, 'hex') }));
    const person = await createPersonFor('Bo', key.publicKey, file, backup);
    expect(backupNamed(person.events)).toBe(backup);
    // Recovered: the rotation names the next one's.
    const next = await newRecoveryKey();
    const after = await recoverPersonFor(recoveryLine('Bo', key, person.events), [], next.publicKey, file, backupOf(next));
    expect(backupNamed(after.events)).toBe(backupOf(next));
    // On a computer, every identity made or recovered names its own.
    const made = await createPerson('Ada', join(dir, 'ada.json'));
    expect(backupNamed(made.events)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('is read back with a name not in ASCII, made here or on a computer', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-recovery-'));
    dirs.push(dir);
    const key = await newRecoveryKey();
    const person = await createPersonFor('Zoë 李', key.publicKey, join(dir, 'a.json'));
    const read = parseRecoveryLine(recoveryLine(person.name, key, person.events));
    expect(read).toEqual({ name: 'Zoë 李', secretKey: key.secretKey, events: person.events });
    // The app's line, on a computer (Buffer's base64url of the same UTF-8 text).
    const there = await createPerson('Zoë 李', join(dir, 'b.json'));
    expect(parseRecoveryLine((await lineOnComputer(join(dir, 'b.json')))!).name).toBe(there.name);
    expect(() => parseRecoveryLine('kuraa-recovery:not-json')).toThrow('damaged');
    expect(() => parseRecoveryLine('something else')).toThrow('starts with kuraa-recovery:');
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
