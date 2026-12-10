// Records of who people are, which anyone may make and every device takes from anyone (0066, 0072):
// worked out by going along them once, however many, with the same results as ever; and past a
// number no workspace has, not kept (as 0136 for a policy's operations).
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { repositoryAt } from '../src/repositoryAt.js';
import { Identity } from '../src/peers/identity.js';
import { PEOPLE_RECORDS_MOST } from '../src/peers/intake.js';
import { aboutItself, byPerson, heldMessage, sign, signRecord, signsMessage, vouchMessage, type MemberRecord } from '../src/peers/records.js';
import { eventHash, identityId, incept, resolve, resolveAll, rotate, type KeyEvent } from '../src/peers/kel.js';

type Key = ReturnType<typeof crypto.keyPair>;
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');

/** The same, in an order of its own (seeded: the same each run). */
function shuffled<T>(list: T[], seed: number): T[] {
  const out = [...list];
  let s = seed;
  const next = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

describe('every identity’s log at once', () => {
  it('is each identity’s log as worked out alone, whatever order the events come in', () => {
    const events: KeyEvent[] = [];
    // Some with a rotation or two, one recovered twice over, one in dispute (two rotations at one place), one with a rotation whose inception is missing.
    const keys = Array.from({ length: 8 }, () => crypto.keyPair());
    for (let i = 0; i < 6; i++) {
      const log: KeyEvent[] = [incept(keys[i]!, keys[i + 1]!, 1000 + i)];
      if (i % 2) log.push(rotate(log, keys[i + 1]!, keys[i + 2]!, [], 2000 + i));
      if (i === 3) log.push(rotate(log, keys[i + 2]!, keys[i + 1]!, [], 3000));
      if (i === 5) log.push(rotate(log.slice(0, 1), keys[i + 1]!, keys[0]!, [], 4000));
      events.push(...log);
    }
    const orphan = incept(keys[7]!, keys[0]!, 5000);
    events.push(rotate([orphan], keys[0]!, keys[1]!, [], 6000));
    // Repeats: an event passed on twice.
    events.push(events[1]!, events[0]!);
    for (const seed of [1, 2, 3]) {
      const order = shuffled(events, seed);
      const all = resolveAll(order);
      const ids = new Set(order.filter((e) => e.t === 'icp').map((e) => identityId(e as Parameters<typeof identityId>[0])));
      expect([...all.keys()].sort()).toEqual([...ids].sort());
      for (const id of ids) expect(all.get(id)).toEqual(resolve(order, id));
      expect(all.get(identityId(orphan))).toBeUndefined();
      expect([...all.values()].filter((s) => s.disputed)).toHaveLength(1);
    }
  });
});

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

async function workspace(): Promise<{ id: Identity; ws: string; dir: string }> {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-flood-'));
  dirs.push(dir);
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
  const id = new Identity(repositoryAt(dir), join(dir, '.git', 'kuraa'));
  const ws = await id.found();
  return { id, ws: ws.id, dir };
}

/** What a device kept of each record offered, as it did before what it holds was looked up (0071, 0072): one at a time, against all. */
function keptBefore(list: MemberRecord[], r: MemberRecord): MemberRecord[] | null {
  if (list.some((x) => x.sig === r.sig)) return null;
  let out = list;
  if (aboutItself(r.kind)) {
    const now = list.filter((x) => x.kind === r.kind && x.by === r.by).reduce<MemberRecord | undefined>((a, b) => (!a || b.at > a.at || (b.at === a.at && b.sig > a.sig) ? b : a), undefined);
    if (now && (now.at > r.at || (now.at === r.at && now.sig > r.sig))) return null;
    out = out.filter((x) => !(x.kind === r.kind && x.by === r.by));
  }
  if (r.kind === 'key-event' && out.some((x) => x.kind === r.kind && eventHash(x.event!) === eventHash(r.event!))) return null;
  if (byPerson(r.kind)) {
    const same = out.filter((x) => x.kind === r.kind && x.person === r.person && x.subject === r.subject && x.personKey === r.personKey);
    if (same.some((x) => x.at > r.at || (x.at === r.at && x.sig > r.sig))) return null;
    out = out.filter((x) => !same.includes(x));
  }
  return [...out, r];
}

describe('records of who people are, taken', () => {
  it('are kept as they were when each was looked for among all: the latest of each, once each, in the same order', async () => {
    const { id, ws } = await workspace();
    const devices = [crypto.keyPair(), crypto.keyPair(), crypto.keyPair()];
    const people = Array.from({ length: 3 }, () => {
      const key = crypto.keyPair();
      const icp = incept(key, crypto.keyPair(), 1);
      return { key, icp, id: identityId(icp) };
    });
    const keys = Array.from({ length: 4 }, () => crypto.keyPair());
    const offered: MemberRecord[] = [];
    // Each device says, again and again, which key it signs with: some at the same moment.
    for (const [i, d] of devices.entries()) {
      for (let n = 0; n < 6; n++) {
        const k = keys[(i + n) % keys.length]!;
        offered.push(signRecord({ kind: 'signs', workspace: ws, subject: hex(k), proof: sign(signsMessage(hex(d)), k), name: `d${i}-${n}`, at: 1000 + (n % 3) }, d));
      }
    }
    // People vouch for keys under names that change, and their events are passed on by several devices.
    for (const [i, p] of people.entries()) {
      for (const d of devices) offered.push(signRecord({ kind: 'key-event', workspace: ws, subject: p.id, event: p.icp }, d));
      for (let n = 0; n < 5; n++) {
        const k = keys[(i + n) % keys.length]!;
        const name = `p${i}-${n}`;
        const m = vouchMessage(hex(k), p.id, name);
        offered.push(signRecord({ kind: 'vouch', workspace: ws, subject: hex(k), person: p.id, personKey: hex(p.key), name, proof: sign(m, p.key), keyProof: sign(m, k), at: 2000 + (n % 2) }, devices[n % devices.length]!));
      }
    }
    for (const k of keys.slice(0, 2)) offered.push(signRecord({ kind: 'held', workspace: ws, subject: hex(k), keyProof: sign(heldMessage(hex(k)), k), policyHeads: [] }, devices[0]!));
    const order = shuffled([...offered, ...offered.slice(0, 10)], 7);
    let expected = await id.records();
    for (const r of order) expected = keptBefore(expected, r) ?? expected;
    // Taken in batches, as messages bring them.
    for (let i = 0; i < order.length; i += 17) await id.takeRecords(JSON.parse(JSON.stringify(order.slice(i, i + 17))));
    expect(await id.records()).toEqual(expected);
    // Each device's key, its latest said.
    for (const d of devices) {
      const latest = expected.filter((r) => r.kind === 'signs' && r.by === hex(d));
      expect(latest).toHaveLength(1);
      expect(await id.signingKeyOf(hex(d))).toBe(latest[0]!.subject);
    }
  });

  it('by the thousand, from a device no one knows, are worked out by going along them once', async () => {
    const { id, ws, dir } = await workspace();
    const stranger = crypto.keyPair();
    const n = 20_000;
    const flood: MemberRecord[] = [];
    for (let i = 0; i < n; i++) {
      const k = crypto.keyPair();
      const icp = incept(k, k, 1);
      flood.push(signRecord({ kind: 'key-event', workspace: ws, subject: identityId(icp), event: icp }, stranger));
    }
    // As four messages bring them: each was minutes of hashing at every device (every inception hashed for every identity).
    const t = Date.now();
    for (let i = 0; i < n; i += 5000) expect(await id.takeRecords(JSON.parse(JSON.stringify(flood.slice(i, i + 5000))))).toHaveLength(5000);
    await id.policy();
    expect(await id.identityState(flood[n - 1]!.subject)).toMatchObject({ disputed: false });
    // Offered again (every device passes on what it has): passed over before their signatures are checked.
    const again = Date.now();
    expect(await id.takeRecords(JSON.parse(JSON.stringify(flood.slice(0, 5000))))).toEqual([]);
    expect(Date.now() - again).toBeLessThan(2000);
    // And at the next start, read and worked out once.
    const fresh = new Identity(repositoryAt(dir), join(dir, '.git', 'kuraa'));
    expect(await fresh.identityState(flood[0]!.subject)).toMatchObject({ disputed: false });
    // Seconds (about 4 here), where it was a quarter of an hour: 4,000 took 28 seconds to take and 7 at each start; 20,000, some 25 times that.
    expect(Date.now() - t).toBeLessThan(30_000);
  }, 120_000);

  it('past a number no workspace has, are not kept: the device says so, and goes on with those it has', async () => {
    const { id, ws } = await workspace();
    const stranger = crypto.keyPair();
    const record = (k: Key) => {
      const icp = incept(k, k, 1);
      return signRecord({ kind: 'key-event', workspace: ws, subject: identityId(icp), event: icp }, stranger);
    };
    const flood = Array.from({ length: PEOPLE_RECORDS_MOST + 1 }, () => record(crypto.keyPair()));
    const kept = (await id.records()).length;
    const taken: MemberRecord[] = [];
    for (let i = 0; i < flood.length; i += 5000) {
      taken.push(...(await id.takeRecords(JSON.parse(JSON.stringify(flood.slice(i, i + 5000))))));
      // Up to the number, taken as ever.
      if (i + 5000 <= PEOPLE_RECORDS_MOST) expect(id.tooLarge).toBeNull();
    }
    // The message that would have gone past it: none of it kept, and said.
    const last = Math.floor(PEOPLE_RECORDS_MOST / 5000) * 5000;
    expect(id.tooLarge).toMatch(/too many to keep/);
    expect(taken).toHaveLength(last);
    expect((await id.records()).length).toBe(kept + last);
    expect(await id.identityState(flood[last]!.subject)).toBeNull();
    expect(await id.identityState(flood[last - 1]!.subject)).toMatchObject({ disputed: false });
    // Offered again (every device passes on what it has): passed over at once.
    const t = Date.now();
    expect(await id.takeRecords(JSON.parse(JSON.stringify(flood.slice(last))))).toEqual([]);
    expect(Date.now() - t).toBeLessThan(2000);
  }, 300_000);
});
