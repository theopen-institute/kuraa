// A workspace taken away (its folder removed) is never made again by what its devices' records and keys write late
// (0151): a server's list then said a folder held nothing of git ("Not a git repository") where it was gone.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { ProgramRepository } from '../src/repositoryProgram.js';
import { Identity } from '../src/peers/identity.js';
import { sign, signRecord, signsMessage } from '../src/peers/records.js';

const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe('a workspace’s records and keys, written once its folder is gone', () => {
  it('make nothing there again: a record taken, or the device’s key asked for, fails instead (0151)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-gone-'));
    dirs.push(dir);
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
    const id = new Identity(ProgramRepository.at(dir), join(dir, '.git', 'kuraa'));
    const ws = (await id.found()).id;
    // The workspace taken away (a server's copy of it removed), while a device's record is on its way.
    rmSync(dir, { recursive: true, force: true });
    const [d, k] = [crypto.keyPair(), crypto.keyPair()];
    const record = signRecord({ kind: 'signs', workspace: ws, subject: hex(k), proof: sign(signsMessage(hex(d)), k), name: 'late', at: 1000 }, d);
    await id.takeRecords([record]).catch(() => undefined);
    expect(existsSync(dir)).toBe(false);
    await expect(id.deviceKey()).rejects.toThrow();
    expect(existsSync(dir)).toBe(false);
  });
});
