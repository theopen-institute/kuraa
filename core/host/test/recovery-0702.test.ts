// Recovery as one procedure (docs/decisions/0702-one-holder-and-devices.md, step 1): the log gathered and judged as
// one, a recovery key already used refused (H2), the identity moved on to a key made here (M3), logs never compared by
// length (M4).
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { move, resolve } from '../src/peers/kel.js';
import { edSigner } from '../src/peers/keyKinds.js';
import { createPerson, identityKeyOf, readPerson, readRecoveryLine, RECOVERY_UNKNOWN, recoverPerson, recoveryJudged, recoveryLine, signingFile, signingKey } from '../src/peers/person.js';
import { revokedFile, revokedKeys } from '../src/peers/revoked.js';
import { readRecoveryKeyLine, recoveryKeyLine } from '@kuraa-writer/kernel/recovery-key';
import { vouchedDevice } from './vouchedDevice.js';
import { adoptLog, newerLog } from '../src/peers/holder.js';
import { KeyRecords, type KeyRecordsContext } from '../src/peers/keyRecords.js';
import type { MemberRecord } from '../src/peers/records.js';
import { PersonKeys } from '../src/peers/personKeys.js';
import { backupNamed } from '../src/peers/backupKey.js';
import { backupXwingHere } from '../src/peers/backupXwing.js';
import { recoverIdentity } from '../src/recovery.js';
import type { BoxPair } from '../src/peers/spaceKeys.js';

/** A workspace's records, in memory: what KeyRecords puts on record there. */
function workspaceOf(): { keys: KeyRecords; records: MemberRecord[] } {
  const records: MemberRecord[] = [];
  const ctx = {
    workspace: async () => ({}),
    records: async () => records,
    decide: async (kind: string, subject: string, extra: Record<string, unknown> = {}) => {
      const r = { v: 1, kind, subject, by: '00'.repeat(32), at: Date.now(), sig: '', workspace: 'w', ...extra } as unknown as MemberRecord;
      records.push(r);
      return r;
    },
  } as unknown as KeyRecordsContext;
  return { keys: new KeyRecords(ctx), records };
}

const dir = () => mkdtempSync(join(tmpdir(), 'kuraa-recovery-0702-'));

describe('recovery as one procedure (0702, step 1)', () => {
  const before = process.env.KURAA_PERSON;
  let a = '';
  let b = '';
  beforeEach(() => {
    a = join(dir(), 'person.json');
    b = join(dir(), 'person.json');
    process.env.KURAA_PERSON = a;
  });
  afterEach(() => {
    process.env.KURAA_PERSON = before;
  });

  it('ends on a key made here, never the recovery key printed (M3)', async () => {
    const made = await createPerson('Ada', a);
    const line = (await recoveryLine(a))!;
    // On a device that has heard the identity's log (its workspaces'): the line carries none (0761).
    const recovered = await recoverPerson(line, [], b, [], made.events);
    const [rot, mov] = recovered.events.slice(made.events.length);
    expect(rot).toMatchObject({ t: 'rot' });
    expect(mov).toMatchObject({ t: 'mov', from: rot!.key });
    expect(recovered.publicKey.toString('hex')).toBe(mov!.key);
    expect(recovered.publicKey.toString('hex')).not.toBe(rot!.key);
  });

  // 0806, step 0: the backup key made again from the recovery key, and each workspace's sealed spaces opened with it.
  it('opens your sealed spaces again with the backup key your log names, made from the recovery key in hand (0806)', async () => {
    const made = await createPerson('Ada', a);
    const line = (await recoveryLine(a))!;
    // Named as the identity was made (step 4), for the backup key its log names.
    const named = await backupXwingHere(made.id, backupNamed(made.events), a);
    expect(named).not.toBeNull();
    const keys = new PersonKeys(a);
    const given: BoxPair[] = [];
    const logs: string[] = [];
    await recoverIdentity({
      from: {
        scope: { identityLog: async () => made.events, knownKeys: async () => [], keysSeen: async () => ({ keys: [], cut: [] }), vouchesOf: async () => [] },
        recoveryJudged: keys.recoveryJudged,
        readPerson: keys.readPerson,
      },
      recoverPerson: keys.recoverPerson,
      forgetRevoked: keys.forgetRevoked,
      restart: async () => undefined,
      settingsKeyAnew: async () => undefined,
      serversTold: async () => undefined,
      accountLeft: async () => undefined,
      spacesReopened: async (backups) => {
        given.push(...backups);
        return 2;
      },
      log: (m) => logs.push(m),
    }, { line });
    // The backup key, and its X-Wing half as the statement names it (step 4).
    expect(given).toHaveLength(2);
    expect(given[0]!.publicKey.toString('hex')).toBe(backupNamed(made.events));
    expect(given[0]!.secretKey).toBeDefined();
    expect(given[1]!.publicKey.toString('hex')).toBe(named!.xwing);
    expect(logs).toContain('what is sealed for you opened again with your backup key in 2 workspaces');
  });

  it('refuses a recovery key already used, wherever the log gathered shows it (H2)', async () => {
    const made = await createPerson('Ada', a);
    const line = (await recoveryLine(a))!;
    // Recovered once, on one device; the same printout pasted later on another, which knows nothing of it itself.
    const first = await recoverPerson(line, [], b, [], made.events);
    const fresh = join(dir(), 'person.json');
    await expect(recoveryJudged(line, first.events, fresh)).rejects.toThrow('already used');
    await expect(recoverPerson(line, [], fresh, [], first.events)).rejects.toThrow('already used');
    // Not heard (a device with no workspace yet): the line carries no log (0761), so nothing is judged, nor rotated.
    await expect(recoveryJudged(line, [], fresh)).rejects.toThrow(RECOVERY_UNKNOWN);
  });

  it('follows a recovery that undid a move this device took, judged as one, not by length (M4)', async () => {
    const made = await createPerson('Ada', a);
    const line = (await recoveryLine(a))!;
    // A device vouched for, b (a public half): b takes a move by the identity's key, then a recovery made at the same
    // place outweighs that move, with a log no longer than b's.
    await vouchedDevice(made, b);
    const moved = await move(made.events, edSigner(identityKeyOf(made)), edSigner(crypto.keyPair()), []);
    const recovered = await recoverPerson(line, [], join(dir(), 'person.json'), [], made.events);
    const atB = [...made.events, moved];
    expect(newerLog(atB, recovered.events, made.id)?.events.at(-1)?.sig).toBe(recovered.events.at(-1)!.sig);
    expect(resolve([...atB, ...recovered.events])!.events.some((e) => e.sig === moved.sig)).toBe(false);
    // A log behind this device's is nothing newer.
    expect(newerLog(recovered.events, made.events, made.id)).toBeNull();
    const taken = await adoptLog([...recovered.events], b);
    expect(taken?.publicKey.toString('hex')).toBe(recovered.publicKey.toString('hex'));
  });

  // 1000 A7: a recovery stopped after the identity was replaced kept the old signing key as this device's, never revoked,
  // and refused the same recovery key again as used. Run again, it goes on from where it stopped.
  it('goes on, run again with the same recovery key, from where it stopped after the identity was replaced', async () => {
    const made = await createPerson('Ada', a);
    const line = (await recoveryLine(a))!;
    const old = (await signingKey(signingFile(a))).publicKey.toString('hex');
    // The step after the replace refused once: the backup key's X-Wing half cannot be kept (a folder in its place).
    const blocked = join(dirname(a), 'backup-xwing.json');
    rmSync(blocked, { force: true });
    mkdirSync(join(blocked, 'in-the-way'), { recursive: true });
    await expect(recoverPerson(line, [], a, [], made.events)).rejects.toThrow();
    const stopped = (await readPerson(a))!;
    expect(stopped.events.some((e) => e.t === 'rot')).toBe(true);
    expect((await signingKey(signingFile(a))).publicKey.toString('hex')).toBe(old);
    expect((await revokedKeys(revokedFile(a))).map((r) => r.key)).not.toContain(old);
    rmSync(blocked, { recursive: true });
    // The same recovery key again: not refused as used, and what was left done.
    const recovered = await recoverPerson(line, [], a, [], made.events);
    expect(recovered.events.map((e) => e.sig)).toEqual(stopped.events.map((e) => e.sig));
    const now = (await signingKey(signingFile(a))).publicKey.toString('hex');
    expect(now).not.toBe(old);
    expect(await revokedKeys(revokedFile(a))).toEqual([expect.objectContaining({ key: old, by: recovered.publicKey.toString('hex') })]);
    expect(await backupXwingHere(recovered.id, backupNamed(recovered.events), a)).not.toBeNull();
    // Done: a third time, refused as used, as any recovery key used.
    await expect(recoverPerson(line, [], a, [], made.events)).rejects.toThrow('already used');
    expect((await signingKey(signingFile(a))).publicKey.toString('hex')).toBe(now);
  });

  it('never puts a second rotation at one place on record: a used recovery key that rotated where its use was not heard (H2)', async () => {
    const made = await createPerson('Ada', a);
    const line = (await recoveryLine(a))!;
    const first = await recoverPerson(line, [], b, [], made.events);
    // A device that heard the log only as it was before the first recovery rotates again with the same printout.
    const again = await recoverPerson(line, [], join(dir(), 'person.json'), [], made.events);
    const w = workspaceOf();
    expect(await w.keys.publishIdentity(first.events)).toBe(false);
    // Its rotation, and the move after it, kept back; the workspace's log is as it was.
    expect(await w.keys.publishIdentity(again.events)).toBe(true);
    expect(w.records.filter((r) => r.kind === 'key-event')).toHaveLength(first.events.length);
    expect(resolve(w.records.map((r) => r.event!))!.disputed).toBe(false);
  });
});

describe('a recovery key of fixed length (0761)', () => {
  const before = process.env.KURAA_PERSON;
  let a = '';
  beforeEach(() => {
    a = join(dir(), 'person.json');
    process.env.KURAA_PERSON = a;
  });
  afterEach(() => {
    process.env.KURAA_PERSON = before;
  });

  it('stays the same length however the log grows, and trusts the keys up to the event that committed to it', async () => {
    const made = await createPerson('Ada', a);
    const line = (await recoveryLine(a))!;
    // A move after it (the identity on to another key): the line is the same, the log longer.
    const moved = [...made.events, await move(made.events, edSigner(identityKeyOf(made)), edSigner(crypto.keyPair()), [])];
    expect(line.length).toBe('kuraa-recovery:'.length + Math.ceil(((65 + 'Ada'.length) * 4) / 3));
    const judged = await recoveryJudged(line, moved, join(dir(), 'person.json'));
    expect(judged.state.events).toHaveLength(2);
    // Trusted: the keys when it was made (the first event, which committed to it), not the move's after.
    expect(judged.made).toEqual([made.events[0]!.key]);
  });

  it('refuses a key its identity’s log names nowhere', async () => {
    const made = await createPerson('Ada', a);
    const other = recoveryKeyLine({ id: made.id, name: 'Ada', seed: '42'.repeat(32) });
    await expect(recoveryJudged(other, made.events, join(dir(), 'person.json'))).rejects.toThrow('names no such recovery key');
  });

  // TRANSITION(0761, until 0.33): a recovery key of the form before, its log in it, still recovers where nothing is heard
  it('still reads a recovery key of the form before, its log in it', async () => {
    const made = await createPerson('Ada', a);
    const seed = readRecoveryKeyLine((await recoveryLine(a))!)!.seed;
    const secretKey = crypto.keyPair(Buffer.from(seed, 'hex')).secretKey.toString('hex');
    const old = `kuraa-recovery:${Buffer.from(JSON.stringify({ name: 'Ada', secretKey, events: made.events })).toString('base64url')}`;
    expect(readRecoveryLine(old)).toEqual({ id: made.id, name: 'Ada' });
    const recovered = await recoverPerson(old, [], join(dir(), 'person.json'));
    expect(recovered.id).toBe(made.id);
  });
});
