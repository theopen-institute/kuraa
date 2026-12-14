// A recovery key made in the browser (0170) is one the app takes: an identity made on the server commits to its public
// half; the line the browser shows recovers it in the app (0753: as every recovery, recoverPerson), once.
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createPerson, createPersonFor, readRecoveryLine, recoverPerson, recoveryLine as lineOnComputer } from '../../../packages/host/src/peers/person.js';
import { backupOf, newRecoveryKey, recoveryLine } from '../src/recoveryKey.js';
import { readRecoveryKeyLine } from '@kuraa-writer/kernel';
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
    expect(readRecoveryLine(line)).toEqual({ id: person.id, name: 'Bo' });
    // Of a length fixed when it is made (0761): no log in it.
    expect(line.length).toBe('kuraa-recovery:'.length + Math.ceil(((65 + 'Bo'.length) * 4) / 3));

    // Recovered in the app: the identity goes on, on a key made there, and a new recovery key is made there to save.
    const after = await recoverPerson(line, [], file);
    expect(after.id).toBe(person.id);
    expect(after.publicKey.toString('hex')).not.toBe(key.publicKey);
    // Used: refused again; the next line, the app's, recovers it.
    await expect(recoverPerson(line, [], file)).rejects.toThrow();
    const next = (await lineOnComputer(file))!;
    expect((await recoverPerson(next, [], file)).id).toBe(person.id);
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
    // Recovered: the rotation names the backup key of the next recovery key, made in the app.
    const after = await recoverPerson(recoveryLine('Bo', key, person.events), [], file);
    const next = readRecoveryKeyLine((await lineOnComputer(file))!)!;
    expect(backupNamed(after.events)).toBe(backupOnComputer({ secretKey: Buffer.from(next.seed, 'hex') }));
    // On a computer, every identity made or recovered names its own.
    const made = await createPerson('Ada', join(dir, 'ada.json'));
    expect(backupNamed(made.events)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('is read back with a name not in ASCII, made here or on a computer', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-recovery-'));
    dirs.push(dir);
    const key = await newRecoveryKey();
    const person = await createPersonFor('Zoë 李', key.publicKey, join(dir, 'a.json'));
    const read = readRecoveryKeyLine(recoveryLine(person.name, key, person.events));
    expect(read).toEqual({ id: person.id, name: 'Zoë 李', seed: key.secretKey.slice(0, 64) });
    // The app's line, on a computer: the same form.
    const there = await createPerson('Zoë 李', join(dir, 'b.json'));
    expect(readRecoveryKeyLine((await lineOnComputer(join(dir, 'b.json')))!)).toMatchObject({ id: there.id, name: there.name });
    expect(() => readRecoveryKeyLine('kuraa-recovery:AgAA')).toThrow('damaged');
    expect(readRecoveryKeyLine('something else')).toBeNull();
  });
});
