// Recovery as one procedure (docs/decisions/0702-one-holder-and-devices.md, step 1): the log gathered and judged as
// one, a recovery key already used refused (H2), the identity moved on to a key made here (M3), logs never compared by
// length (M4).
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { move, resolve } from '../src/peers/kel.js';
import { edSigner } from '../src/peers/keyKinds.js';
import { createPerson, exportPerson, identityKeyOf, importPerson, readPerson, recoverPerson, recoveryJudged, recoveryLine } from '../src/peers/person.js';
import { adoptLog, newerLog } from '../src/peers/holder.js';
import { KeyRecords, type KeyRecordsContext } from '../src/peers/keyRecords.js';
import type { MemberRecord } from '../src/peers/records.js';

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
    const recovered = await recoverPerson(line, [], b);
    const [rot, mov] = recovered.events.slice(made.events.length);
    expect(rot).toMatchObject({ t: 'rot' });
    expect(mov).toMatchObject({ t: 'mov', from: rot!.key });
    expect(recovered.publicKey.toString('hex')).toBe(mov!.key);
    expect(recovered.publicKey.toString('hex')).not.toBe(rot!.key);
    expect(recovered.only).toBe(true);
  });

  it('refuses a recovery key already used, wherever the log gathered shows it (H2)', async () => {
    await createPerson('Ada', a);
    const line = (await recoveryLine(a))!;
    // Recovered once, on one device; the same printout pasted later on another, which knows nothing of it itself.
    const first = await recoverPerson(line, [], b);
    const fresh = join(dir(), 'person.json');
    await expect(recoveryJudged(line, first.events, fresh)).rejects.toThrow('used before');
    await expect(recoverPerson(line, [], fresh, [], first.events)).rejects.toThrow('used before');
    // Not heard (a device with no workspace yet): judged on the line alone, as before; its rotation is kept back where
    // it would stand beside the first (keyRecords.ts, publishIdentity).
    expect((await recoveryJudged(line, [], fresh)).id).toBe(first.id);
  });

  it('follows a recovery that undid a move this device took, judged as one, not by length (M4)', async () => {
    const made = await createPerson('Ada', a);
    const line = (await recoveryLine(a))!;
    // Copied to b (a public half): b takes a move by the identity's key, then a recovery made at the same place
    // outweighs that move, with a log no longer than b's.
    await importPerson(exportPerson(made), b);
    const moved = await move(made.events, edSigner(identityKeyOf(made)), edSigner(crypto.keyPair()), []);
    const recovered = await recoverPerson(line, [], join(dir(), 'person.json'));
    const atB = [...made.events, moved];
    expect(newerLog(atB, recovered.events, made.id)?.events.at(-1)?.sig).toBe(recovered.events.at(-1)!.sig);
    expect(resolve([...atB, ...recovered.events])!.events.some((e) => e.sig === moved.sig)).toBe(false);
    // A log behind this device's is nothing newer.
    expect(newerLog(recovered.events, made.events, made.id)).toBeNull();
    const taken = await adoptLog([...recovered.events], b);
    expect(taken?.publicKey.toString('hex')).toBe(recovered.publicKey.toString('hex'));
  });

  it('does not let a longer line a recovery superseded replace the identity kept here (M4)', async () => {
    const made = await createPerson('Ada', a);
    const line = (await recoveryLine(a))!;
    // Before the recovery: a line made after a move (longer than the recovery's rotation alone would be).
    const moved1 = crypto.keyPair();
    const m1 = await move(made.events, edSigner(identityKeyOf(made)), edSigner(moved1), []);
    const m2 = await move([...made.events, m1], edSigner(moved1), edSigner(crypto.keyPair()), []);
    expect(m2.seq).toBe(2);
    const recovered = await recoverPerson(line, [], a);
    expect((await readPerson(a))!.publicKey.equals(recovered.publicKey)).toBe(true);
    // The superseded line, by the recovery key's own line format, from a device that took both moves: refused, and the
    // identity here, with its key, kept.
    const old = exportPerson({ ...made, events: [...made.events, m1], publicKey: moved1.publicKey, secretKey: moved1.secretKey });
    await expect(importPerson(old, a)).resolves.toMatchObject({ id: made.id });
    expect((await readPerson(a))!.publicKey.equals(recovered.publicKey)).toBe(true);
  });

  it('never puts a second rotation at one place on record: a used recovery key pasted where no log was heard (H2)', async () => {
    await createPerson('Ada', a);
    const line = (await recoveryLine(a))!;
    const first = await recoverPerson(line, [], b);
    // A device with no workspace yet recovers with the same printout: judged on the line alone, so it rotates again.
    const again = await recoverPerson(line, [], join(dir(), 'person.json'));
    const w = workspaceOf();
    expect(await w.keys.publishIdentity(first.events)).toBe(false);
    // Its rotation, and the move after it, kept back; the workspace's log is as it was.
    expect(await w.keys.publishIdentity(again.events)).toBe(true);
    expect(w.records.filter((r) => r.kind === 'key-event')).toHaveLength(first.events.length);
    expect(resolve(w.records.map((r) => r.event!))!.disputed).toBe(false);
  });
});
