// Records of who people are, each maker's share (docs/decisions/0793): one maker past its share is cut there, the rest
// of what comes with it taken (another's vouch, a revocation, a recovery's rotation); what a thief floods under a key
// they hold never outranks a recovery's word; those of makers not in the workspace, together, past their number; and
// every device taking the same records, in whatever order and batches, keeps the same of them.
//
// Taken as a device takes them (intake.ts), with shares made small; the seeds are fixed (KURAA_FUZZ_SEED changes them).
import { afterEach, describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { RecordIntake, type IntakeContext } from '../src/peers/intake.js';
import { RecordStore } from '../src/peers/recordStore.js';
import { serialQueue } from '../src/base/serial.js';
import { eventBody } from '@kuraa-writer/kernel/signed';
import { eventHash, identityId, incept, move, readEvent, resolve, rotate, type KeyEvent } from '../src/peers/kel.js';
import { edSigner } from '../src/peers/keyKinds.js';
import { revokeKeyMessage, sign, signRecord, signsMessage, vouchMessage, type MemberRecord } from '../src/peers/records.js';
import { overOutsiders, overShares, type PeopleMost } from '../src/peers/peopleQuota.js';
import type { Policy } from '../src/peers/policy.js';

type Key = ReturnType<typeof crypto.keyPair>;
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');
const WS = 'ab'.repeat(16);
const MOST: PeopleMost = { keyEvents: 4, person: 6, key: 2, outsiders: 30 };
const SEED = Number(process.env.KURAA_FUZZ_SEED ?? 793);

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

interface Someone { id: string; key: Key; recovery: Key; events: KeyEvent[] }
function someone(): Someone {
  const key = crypto.keyPair();
  const recovery = crypto.keyPair();
  const icp = incept(key, recovery, 1);
  return { id: identityId(icp), key, recovery, events: [icp] };
}
const events = (p: Someone, by: Key) => p.events.map((e) => signRecord({ kind: 'key-event', workspace: WS, subject: p.id, event: e }, by));
/** A vouch by `p`'s identity key `under` (its key now, if none) for `k`, passed on by `by`. */
function vouch(p: Someone, k: Key, by: Key, under = p.key, name = 'x'): MemberRecord {
  const m = vouchMessage(hex(k), p.id, name);
  return signRecord({ kind: 'vouch', workspace: WS, subject: hex(k), person: p.id, personKey: hex(under), name, proof: sign(m, under, 'identity'), keyProof: sign(m, k, 'device') }, by);
}
const signs = (device: Key, k: Key) => signRecord({ kind: 'signs', workspace: WS, subject: hex(k), proof: sign(signsMessage(hex(device)), k, 'device') }, device);
const revoke = (p: Someone, k: string, by: Key) =>
  signRecord({ kind: 'revoke-key', workspace: WS, subject: k, person: p.id, personKey: hex(p.key), proof: sign(revokeKeyMessage(k), p.key, 'identity') }, by);

/** A device taking records, as intake.ts does, with nothing else of Identity: who is in, and whose device is whose, given. */
function device(inside: Set<string>, persons: Map<string, string>): { intake: RecordIntake; store: RecordStore } {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-shares-'));
  dirs.push(dir);
  const store = new RecordStore(dir);
  const self = crypto.keyPair();
  const ctx: IntakeContext = {
    serial: serialQueue(),
    store,
    workspace: async () => ({ id: WS, secret: 'cd'.repeat(32), forkedFrom: null }),
    deviceKey: async () => self,
    records: () => store.records(),
    policy: async () => ({}) as Policy,
    devices: async () => ({ in: new Map(), out: new Set(), back: new Set(), left: new Set() }),
    members: async () => [],
    managers: async () => ({ managers: null, persons }),
    clock: () => Date.now(),
    applyOrLater: async () => undefined,
    applySecret: async () => undefined,
    reconcileNow: async () => undefined,
    syncRemotesOrLater: async () => undefined,
    unapplied: () => false,
    markUnapplied: () => undefined,
    forgetPolicy: () => undefined,
    inWorkspace: async () => (who) => inside.has(who),
  };
  return { intake: new RecordIntake(ctx, MOST), store };
}

const relay = crypto.keyPair();
const sigs = (list: MemberRecord[]) => list.map((r) => r.sig).sort();
const wire = (list: MemberRecord[]) => JSON.parse(JSON.stringify(list)) as unknown[];

/**
 * A workspace's records: Mallory (in) floods vouches and moves past her shares; a thief holding Ada's identity key
 * floods vouches under it, and Ada recovers (a rotation) and vouches for her devices under the new key; Bo vouches for
 * his device, which says it signs with the key; Ada revokes a key; and identities no one in knows, each with a vouch,
 * more together than outsiders may be.
 */
async function world() {
  const ada = someone(), bo = someone(), mallory = someone();
  const adaDevice = crypto.keyPair(), boDevice = crypto.keyPair(), boKey = crypto.keyPair();
  const list: MemberRecord[] = [];
  // Mallory: 15 vouches, and 6 moves one after another (her events 7, past 4).
  list.push(...Array.from({ length: 15 }, () => vouch(mallory, crypto.keyPair(), relay)));
  for (let i = 0; i < 6; i++) {
    const to = crypto.keyPair();
    mallory.events.push(await move(mallory.events, edSigner(mallory.key), edSigner(to), []));
    mallory.key = to;
  }
  list.push(...events(mallory, relay));
  // Ada's devices vouched for before the theft; then the thief's flood under the key; then her recovery and its vouches.
  const before = [crypto.keyPair(), crypto.keyPair()];
  list.push(...before.map((k) => vouch(ada, k, adaDevice)));
  const stolen = ada.key;
  list.push(...Array.from({ length: 10 }, () => vouch(ada, crypto.keyPair(), relay, stolen)));
  const rotation = rotate(ada.events, ada.recovery, crypto.keyPair(), before.map(hex), 5);
  ada.events.push(rotation);
  ada.key = ada.recovery;
  const after = [crypto.keyPair(), crypto.keyPair()];
  const recovered = after.map((k) => vouch(ada, k, adaDevice));
  list.push(...events(ada, adaDevice), ...recovered);
  const revocation = revoke(ada, hex(before[0]!), adaDevice);
  list.push(revocation);
  // Bo: his events, a vouch, and his device saying it signs with the key.
  const boVouch = vouch(bo, boKey, boDevice);
  list.push(...events(bo, boDevice), boVouch, signs(boDevice, boKey));
  // Twenty identities no one in knows, each its event and a vouch: 40, past 30.
  for (let i = 0; i < 20; i++) {
    const p = someone();
    list.push(...events(p, relay), vouch(p, crypto.keyPair(), relay));
  }
  const inside = new Set([ada.id, bo.id, mallory.id]);
  const persons = new Map([[hex(adaDevice), ada.id], [hex(boDevice), bo.id]]);
  return { list, inside, persons, ada, bo, mallory, rotation, recovered, revocation, boVouch, stolen };
}

describe('each maker’s share of records of who people are (0793)', () => {
  it('cuts one maker at its share, and takes the rest of what came with it', async () => {
    const w = await world();
    const { intake, store } = device(w.inside, w.persons);
    // All in one message.
    const taken = await intake.takeRecords(wire(w.list));
    const kept = await store.records();
    expect(sigs(taken)).toEqual(sigs(kept));
    const of = (p: Someone, kind: string) => kept.filter((r) => r.kind === kind && (kind === 'key-event' ? r.subject : r.person) === p.id);
    // Mallory: her share of vouches (6 of 15), and of her events (4 of 7: her inception and first moves).
    expect(of(w.mallory, 'vouch')).toHaveLength(MOST.person);
    expect(of(w.mallory, 'key-event').map((r) => r.event!.t === 'icp' ? 0 : (r.event as { seq: number }).seq).sort()).toEqual([0, 1, 2, 3]);
    // Ada: her recovery's rotation, and the vouches under the key it revealed, first; the thief's flood under the
    // stolen key only as far as her share leaves room.
    expect(of(w.ada, 'key-event').map((r) => r.event)).toContainEqual(w.rotation);
    expect(sigs(kept.filter((r) => w.recovered.some((x) => x.sig === r.sig)))).toEqual(sigs(w.recovered));
    expect(of(w.ada, 'vouch')).toHaveLength(MOST.person);
    expect(of(w.ada, 'vouch').filter((r) => r.personKey === hex(w.stolen))).toHaveLength(MOST.person - w.recovered.length);
    // Her revocation, never counted; Bo's vouch and his device's word.
    expect(kept.map((r) => r.sig)).toContain(w.revocation.sig);
    expect(kept.map((r) => r.sig)).toContain(w.boVouch.sig);
    expect(kept.filter((r) => r.kind === 'signs')).toHaveLength(1);
    // Those no one in knows: 30 of their 40, as they rank.
    const outside = kept.filter((r) => !w.inside.has(r.kind === 'key-event' ? r.subject : r.person!) && r.kind !== 'signs');
    expect(outside).toHaveLength(MOST.outsiders);
    // And the device says so.
    expect(intake.tooLarge).toMatch(/far more records of who they are/);
    // Offered again: passed over, nothing changed.
    expect(await intake.takeRecords(wire(w.list))).toEqual([]);
    expect(sigs(await store.records())).toEqual(sigs(kept));
  });

  it('a recovery’s rotation comes after the flood: taken, and what the new key says outranks the thief’s', async () => {
    const w = await world();
    const { intake, store } = device(w.inside, w.persons);
    const rotationRecord = w.list.find((r) => r.kind === 'key-event' && r.event === w.rotation)!;
    const late = new Set([rotationRecord, ...w.recovered].map((r) => r.sig));
    const first = w.list.filter((r) => !late.has(r.sig));
    await intake.takeRecords(wire(first));
    // The thief's flood fills Ada's share.
    expect((await store.records()).filter((r) => r.person === w.ada.id && r.kind === 'vouch')).toHaveLength(MOST.person);
    expect(await intake.takeRecords(wire([rotationRecord, ...w.recovered]))).toEqual(expect.arrayContaining([rotationRecord, ...w.recovered]));
    const kept = await store.records();
    expect(kept.map((r) => r.sig)).toEqual(expect.arrayContaining([rotationRecord.sig, ...w.recovered.map((r) => r.sig)]));
    expect(kept.filter((r) => r.person === w.ada.id && r.kind === 'vouch')).toHaveLength(MOST.person);
  });

  it('is kept alike by every device, whatever order and messages the records come in', async () => {
    const w = await world();
    // As one device takes them all at once.
    const whole = device(w.inside, w.persons);
    await whole.intake.takeRecords(wire(w.list));
    const expected = sigs(await whole.store.records());
    // As the pure shares say of them.
    const { over, kept } = overShares(await whole.store.records(), MOST);
    expect(over.size).toBe(0);
    expect(overOutsiders(kept, (who) => w.inside.has(who), MOST).size).toBe(0);
    const order = fc.array(fc.nat(), { minLength: w.list.length, maxLength: w.list.length });
    await fc.assert(
      fc.asyncProperty(order, fc.array(fc.integer({ min: 1, max: 40 }), { minLength: 1, maxLength: 20 }), async (keys, sizes) => {
        const d = device(w.inside, w.persons);
        const shuffled = w.list.map((r, i) => [keys[i]!, i, r] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
        for (let i = 0, s = 0; i < shuffled.length; s++) {
          const n = sizes[s % sizes.length]!;
          await d.intake.takeRecords(wire(shuffled.slice(i, i + n)));
          i += n;
        }
        // Then all again, as every device passes on all it has.
        await d.intake.takeRecords(wire(w.list));
        expect(sigs(await d.store.records())).toEqual(expected);
      }),
      { numRuns: 25, seed: SEED },
    );
  }, 120_000);
});

describe('recoveries anyone makes up (1011, 1)', () => {
  // Several times each, as which of a flood are let go of falls to their hashes.
  const TIMES = 10;
  const record = (p: Someone, e: KeyEvent, by: Key) => signRecord({ kind: 'key-event', workspace: WS, subject: p.id, event: e }, by);
  /** `n` recoveries of `p` a stranger signs by keys of their own, each saying it goes on from `prior` (none: an event no one has). */
  const madeUp = (p: Someone, n: number, prior?: string, seq = 1) => {
    const stranger = crypto.keyPair();
    return Array.from({ length: n }, () => {
      const key = crypto.keyPair();
      const rot = { v: 1 as const, t: 'rot' as const, id: p.id, seq, prior: prior ?? hex(crypto.keyPair()), key: hex(key), next: 'dd'.repeat(32), keep: [], at: 2 };
      return record(p, readEvent({ ...rot, sig: sign(Buffer.from(eventBody(rot)), key, 'identity') })!, stranger);
    });
  };

  it('take no room from the true one', () => {
    for (let i = 0; i < TIMES; i++) {
      const ada = someone();
      const recovered = record(ada, rotate(ada.events, ada.recovery, crypto.keyPair(), [], 2), crypto.keyPair());
      const { over } = overShares([...events(ada, relay), ...madeUp(ada, 40, eventHash(ada.events[0]!)), recovered], MOST);
      expect(over.has(recovered)).toBe(false);
    }
  });

  it('nor going on from one another, or from events no one has: the identity’s first event and its recovery are kept', () => {
    for (let i = 0; i < TIMES; i++) {
      const ada = someone();
      const first = events(ada, relay);
      const recovered = record(ada, rotate(ada.events, ada.recovery, crypto.keyPair(), [], 2), crypto.keyPair());
      const chained = madeUp(ada, 10, eventHash(ada.events[0]!)).flatMap((r) => [r, ...madeUp(ada, 2, eventHash(r.event!), 2)]);
      // With no recovery of hers too: what is let go of is never her identity itself.
      expect(overShares([...madeUp(ada, 40), ...first], MOST).over.has(first[0]!)).toBe(false);
      const { over } = overShares([...madeUp(ada, 40), ...chained, ...first, recovered], MOST);
      expect([over.has(first[0]!), over.has(recovered)]).toEqual([false, false]);
    }
  });

  it('a true one come before the move it goes on from is kept until that comes, beside a thief’s flood of moves', async () => {
    for (let i = 0; i < TIMES; i++) {
      const ada = someone();
      const phone = crypto.keyPair();
      const moved = await move(ada.events, edSigner(ada.key), edSigner(phone), [], 2);
      const recovery = rotate([...ada.events, moved], ada.recovery, crypto.keyPair(), [], 3);
      // The thief holds the key she moved from: moves beside hers, more than the share.
      const flood: MemberRecord[] = [];
      for (let k = 0; k < 12; k++) flood.push(record(ada, await move(ada.events, edSigner(ada.key), edSigner(crypto.keyPair()), [], 4 + k), relay));
      const { intake, store } = device(new Set([ada.id]), new Map());
      const mine = crypto.keyPair();
      await intake.takeRecords(wire([...events(ada, relay), ...flood, ...madeUp(ada, 40, eventHash(ada.events[0]!))]));
      await intake.takeRecords(wire([record(ada, recovery, mine)]));
      await intake.takeRecords(wire([record(ada, moved, mine)]));
      const state = resolve((await store.records()).filter((r) => r.kind === 'key-event').map((r) => r.event!), ada.id)!;
      expect([state.current, state.disputed]).toEqual([hex(ada.recovery), false]);
    }
  });

  it('nor do vouches under a made-up key push out what the identity’s own keys said', () => {
    const ada = someone();
    const own = Array.from({ length: MOST.person }, () => vouch(ada, crypto.keyPair(), relay));
    const [fake] = madeUp(ada, 1, eventHash(ada.events[0]!), 1);
    const key = crypto.keyPair();
    const rot = { v: 1 as const, t: 'rot' as const, id: ada.id, seq: 1, prior: eventHash(ada.events[0]!), key: hex(key), next: 'dd'.repeat(32), keep: [], at: 2 };
    const theirs = record(ada, readEvent({ ...rot, sig: sign(Buffer.from(eventBody(rot)), key, 'identity') })!, relay);
    // Recovered, keeping none: what her first key said counts no more, but is hers still, and says whose those keys were.
    const recovered = record(ada, rotate(ada.events, ada.recovery, crypto.keyPair(), [], 2), relay);
    const flood = Array.from({ length: 20 }, () => vouch(ada, crypto.keyPair(), relay, key));
    const { over } = overShares([...events(ada, relay), fake!, theirs, recovered, ...own, ...flood], MOST);
    expect(own.filter((r) => over.has(r))).toEqual([]);
  });
});
