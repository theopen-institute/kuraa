// The identity and the policy, played against each other on several devices (0792, A2; 0066, 0504, 0616, 0702, 0708,
// 0712, 0738, 0793): a model-based property test over histories made at random.
//
// Three devices: Ada's laptop (where her identity is: she revokes, she recovers), Bo's (an admin: he passes a lost
// key's revocation on, 0708), and Ada's phone, stolen: the thief signs operations and commits with it, passes Ada's
// revocation of it on with heads of their own, and, where they took her identity's key too, moves it, floods moves beside
// its first ones, vouches for a device of their own (which acts), and revokes her laptop. Each device takes what another
// holds, all of it or some, in any order, as a device does (intake.ts: judged by records.ts, each maker's share kept,
// 0793, with shares made small); a device of the owner's writes the next checkpoint of the order as it reads it (0903),
// the stolen phone placing the tail as the thief likes. Then every device takes everything from every other, the
// laptop places what is left, and every device takes once more.
//
// What is promised (and asserted):
// - Convergence: the same records in any order make the same identities, people, cuts and policy (0616); and every device,
//   once it has taken all, comes to the same as each other (0903): who is who alike wherever it holds the same records;
//   the policy alike where it holds the same, or is in and waits for no record a checkpoint places. As the shares keep
//   them: a device's own records past its maker's share it alone keeps (0793), compared as the others keep them. (0801.)
// - Safety (0708, 2): where Ada's own device (not the phone) passed her revocation of the phone on, no operation the
//   phone signed counts unless one of those revocations had seen it, and no commit of the phone's counts but those they
//   had; where only Bo's did, nothing after the revocation in the order. After Ada recovers, nothing a key she did not
//   keep vouched for is hers, and her laptop, kept, is hers whatever the thief revoked with her old key.
// - Liveness (0702, 0708, 0793): once Ada has recovered (rotated, from what her laptop kept), every device follows her
//   log to the key she recovered with, not in dispute, whatever the thief did with her old key: moves, a flood of moves
//   beside the log's first ones past her share. Not promised: a recovery key used twice (a dispute), and 0793's known
//   limit (a line of the thief's moves longer than the share, which the shares here never reach: at most 3 in a line).
//
// The seeds are fixed (KURAA_FUZZ_SEED changes them), printed on failure by fast-check with the shrunk steps.
import { afterAll, describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { RecordIntake, type IntakeContext } from '../src/peers/intake.js';
import { RecordStore } from '../src/peers/recordStore.js';
import { serialQueue } from '../src/base/serial.js';
import { identityId, incept, move, nextDigest, resolveAll, rotate, type Inception, type KeyEvent } from '../src/peers/kel.js';
import { edSigner } from '../src/peers/keyKinds.js';
import { recordKey, revokeKeyMessage, sign, signRecord, signsMessage, vouchMessage, type MemberRecord } from '../src/peers/records.js';
import { overShares, type PeopleMost } from '../src/peers/peopleQuota.js';
import { WORKSPACE, type Role } from '../src/peers/policy.js';
import { makeOp, type PolicyEntry, type PolicyOp } from '../src/peers/policyOps.js';
import { cutKeysOf, devicesFrom, identitiesOf, personOfKey, policyInOrder, recordsKey, revocationsCounting, whoOf } from '../src/peers/who.js';
import { recordOrder } from '../src/peers/policyOrder.js';
import { checkpointId, nextCheckpoint } from '../src/peers/checkpoints.js';
import { firstState } from '../src/peers/start.js';

type Key = ReturnType<typeof crypto.keyPair>;
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');
const WS = 'ab'.repeat(16);
const BOX = 'cd'.repeat(32);
const SEED = Number(process.env.KURAA_FUZZ_SEED ?? 792);
/** Each maker's share (0793), small, so floods pass it. */
const MOST: PeopleMost = { keyEvents: 8, person: 6, key: 4, outsiders: 1000 };

interface Someone { name: string; id: string; key: Key; recoveries: Key[]; icp: Inception }
function someone(name: string): Someone {
  const key = crypto.keyPair();
  const recoveries = [crypto.keyPair(), crypto.keyPair(), crypto.keyPair()];
  const icp = incept(key, recoveries[0]!, 1);
  return { name, id: identityId(icp), key, recoveries, icp };
}
interface Device { device: Key; signing: Key }
const aDevice = (): Device => ({ device: crypto.keyPair(), signing: crypto.keyPair() });

const ada = someone('Ada'), bo = someone('Bo'), cy = someone('Cy'), dee = someone('Dee');
const people = [ada, bo, cy, dee];
const laptop = aDevice(), phone = aDevice(), boDevice = aDevice(), thiefDevice = aDevice();
const PHONE = hex(phone.signing), LAPTOP = hex(laptop.signing), THIEF = hex(thiefDevice.signing);
const PATHS = ['', 'chapters/', 'notes/'];

// Records, as devices make them. `at`: a clock of the model's (always in the past: nothing waits for it).
let clock = 1000;
const at = () => ++clock;
const keyEventOf = (id: string, e: KeyEvent, by: Key) => signRecord({ kind: 'key-event', workspace: WS, subject: id, event: e, at: at() }, by);
/** A statement for `d`'s key as a device of `p`'s (0702), by the identity key `under`, with the key's own word, passed on by `by`. */
function stated(d: Device, p: Someone, under: Key, by: Key): MemberRecord {
  const m = vouchMessage(hex(d.signing), p.id, p.name, false, BOX);
  return signRecord({ kind: 'vouch', workspace: WS, subject: hex(d.signing), person: p.id, personKey: hex(under), name: p.name, proof: sign(m, under, 'identity'), keyProof: sign(m, d.signing, 'device'), box: BOX, at: at() }, by);
}
const signsOf = (d: Device) => signRecord({ kind: 'signs', workspace: WS, subject: hex(d.signing), proof: sign(signsMessage(hex(d.device)), d.signing, 'device'), at: at() }, d.device);
const opOf = (e: PolicyEntry, by: Key) => signRecord({ kind: 'policy', workspace: WS, subject: e.id, op: e.op, parents: e.parents, signer: e.signer, proof: e.proof, at: at() }, by);
function revocation(subject: string, under: Key, by: Key, heads: string[], policyHeads: string[], lost: boolean): MemberRecord {
  return signRecord({ kind: 'revoke-key', workspace: WS, subject, person: ada.id, personKey: hex(under), proof: sign(revokeKeyMessage(subject), under, 'identity'), heads: [...new Set(heads)].sort(), policyHeads, ...(lost ? { lost: true as const } : {}), at: at() }, by);
}

/** A revocation held passed on again by `by`, with its own heads (keyRecords.ts, revokeKey). */
function again(held: MemberRecord, heads: string[], policyHeads: string[], by: Key, lost: boolean): MemberRecord {
  const { person, personKey, proof, subject } = held;
  return signRecord({ kind: 'revoke-key', workspace: WS, subject, person, personKey, proof, heads: [...new Set(heads)].sort(), policyHeads, ...(lost ? { lost: true as const } : {}), at: at() }, by);
}

// The workspace: Ada's genesis and its start (0712), Ada the owner, Bo an admin, Cy a member; Dee not in.
const byFirst = <T,>(a: [string, T], b: [string, T]) => (a[0] < b[0] ? -1 : 1);
const genesis = makeOp(WS, { t: 'genesis', admins: [ada.id], legacy: false }, [], laptop.signing);
const startState = { ...firstState(ada.id), groups: [[WORKSPACE, ([[ada.id, 'admin'], [bo.id, 'admin'], [cy.id, 'member']] as [string, Role][]).sort(byFirst)]] as [string, [string, Role][]][] };
const start = makeOp(WS, { t: 'start', from: genesis.id, state: startState }, [genesis.id], laptop.signing);
const PIN = start.id;
/**
 * What every device holds at first, passed on by a device of no one's (as a workspace's records reach a device joining):
 * so none of it is any of the three's own, which each keeps whatever its maker's share (0793).
 */
const relay = crypto.keyPair();
function beginning(): MemberRecord[] {
  return [
    ...people.map((p) => keyEventOf(p.id, p.icp, relay)),
    stated(laptop, ada, ada.key, relay), stated(phone, ada, ada.key, relay), stated(boDevice, bo, bo.key, relay),
    signsOf(laptop), signsOf(phone), signsOf(boDevice),
    opOf(genesis, relay), opOf(start, relay),
  ];
}

/** What records make, as a device works it out (Identity): the one order the checkpoints held settle (recordOrder). */
function viewOf(records: MemberRecord[]) {
  const ids = identitiesOf(records);
  const w = whoOf(records, ids);
  const read = recordOrder(records, WS, PIN);
  const policy = policyInOrder(read.order, WS, PIN);
  const devices = devicesFrom(w, policy);
  const cuts = cutKeysOf(records, ids, w, policy);
  return { ids, w, policy, devices, cuts, order: read.order, read };
}
type View = ReturnType<typeof viewOf>;
const memo = new Map<string, View>();
function viewMemo(records: MemberRecord[]): View {
  const key = recordsKey(records);
  let v = memo.get(key);
  if (!v) {
    if (memo.size > 500) memo.clear();
    memo.set(key, (v = viewOf(records)));
  }
  return v;
}
const sorted = <T,>(l: T[]) => [...l].sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1));
/** Who is who, as a device would show it: identities, whose each key is, the keys cut and how. */
const whoSaid = (v: View) => ({
  ids: sorted([...v.ids].map(([id, s]) => [id, s.current, s.disputed, s.events.length])),
  personOf: sorted([...v.w.personOf].map(([k, p]) => [k, p.key])),
  cut: sorted([...v.w.cut].map(([k, c]) => [k, c.person, c.ops, c.why])),
  cuts: sorted([...v.cuts].map(([k, c]) => [k, c.person, c.commits, c.why])),
});
/** And the policy (not its heads, nor what was judged: what came that is cut changes only those). */
const said = (v: View) => ({
  ...whoSaid(v),
  groups: sorted([...v.policy.groups].map(([g, m]) => [g, sorted([...m])])),
  owner: v.policy.owner,
  counted: [...v.policy.counted].sort(),
  perms: JSON.stringify(v.policy.perms),
  devicesIn: sorted([...v.devices.in].map(([d, p]) => [d, p.person])),
  devicesOut: [...v.devices.out].sort(),
});

const dirs: string[] = [];
afterAll(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

interface Replica { name: string; self: Device; store: RecordStore; intake: RecordIntake; commits: Set<string> }

type OpSpec = { t: 'grant'; who: number; role: Role } | { t: 'revoke'; who: number } | { t: 'perm'; path: number; write: number[] };
type Step =
  | { k: 'op'; at: number; spec: OpSpec }
  | { k: 'commit'; at: number }
  | { k: 'sync'; from: number; to: number; some: boolean; seed: number }
  | { k: 'checkpoint'; at: number; seed: number }
  | { k: 'revoke'; lost: boolean }
  | { k: 'relay' }
  | { k: 'rewrap' }
  | { k: 'steal' }
  | { k: 'thiefVouch' }
  | { k: 'thiefMove' }
  | { k: 'thiefFlood' }
  | { k: 'thiefRevoke' }
  | { k: 'thiefOp'; spec: OpSpec }
  | { k: 'recover' }
  | { k: 'adaMove' }
  | { k: 'leak' };

const who = fc.integer({ min: 1, max: 3 });
const opSpec: fc.Arbitrary<OpSpec> = fc.oneof(
  fc.record({ t: fc.constant('grant' as const), who, role: fc.constantFrom<Role>('member', 'admin') }),
  fc.record({ t: fc.constant('revoke' as const), who }),
  fc.record({ t: fc.constant('perm' as const), path: fc.integer({ min: 0, max: PATHS.length - 1 }), write: fc.uniqueArray(fc.integer({ min: 0, max: 3 }), { maxLength: 2 }) }),
);
const replica = fc.integer({ min: 0, max: 2 });
const step: fc.Arbitrary<Step> = fc.oneof(
  { weight: 5, arbitrary: fc.record({ k: fc.constant('op' as const), at: replica, spec: opSpec }) },
  { weight: 2, arbitrary: fc.record({ k: fc.constant('commit' as const), at: replica }) },
  { weight: 6, arbitrary: fc.record({ k: fc.constant('sync' as const), from: replica, to: replica, some: fc.boolean(), seed: fc.nat() }) },
  { weight: 3, arbitrary: fc.record({ k: fc.constant('checkpoint' as const), at: replica, seed: fc.nat() }) },
  { weight: 2, arbitrary: fc.record({ k: fc.constant('revoke' as const), lost: fc.boolean() }) },
  { weight: 1, arbitrary: fc.record({ k: fc.constant('relay' as const) }) },
  { weight: 2, arbitrary: fc.record({ k: fc.constant('rewrap' as const) }) },
  { weight: 1, arbitrary: fc.record({ k: fc.constant('steal' as const) }) },
  { weight: 2, arbitrary: fc.record({ k: fc.constant('thiefVouch' as const) }) },
  { weight: 1, arbitrary: fc.record({ k: fc.constant('thiefMove' as const) }) },
  { weight: 1, arbitrary: fc.record({ k: fc.constant('thiefFlood' as const) }) },
  { weight: 1, arbitrary: fc.record({ k: fc.constant('thiefRevoke' as const) }) },
  { weight: 2, arbitrary: fc.record({ k: fc.constant('thiefOp' as const), spec: opSpec }) },
  { weight: 2, arbitrary: fc.record({ k: fc.constant('recover' as const) }) },
  { weight: 1, arbitrary: fc.record({ k: fc.constant('adaMove' as const) }) },
  { weight: 1, arbitrary: fc.record({ k: fc.constant('leak' as const) }) },
);

/** A seeded shuffle (the steps say the seed: a failure is found again). */
function shuffle<T>(list: T[], seed: number): T[] {
  const out = [...list];
  let s = seed >>> 0 || 1;
  for (let i = out.length - 1; i > 0; i--) {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}
const wire = (list: MemberRecord[]) => JSON.parse(JSON.stringify(list)) as unknown[];
const headsOf = (records: MemberRecord[]) => viewMemo(records).policy.heads;

/** Play the steps; returns what each device holds and what the model knows of what was made. */
async function play(steps: Step[]) {
  memo.clear();
  const replicas: Replica[] = [];
  for (const [name, self] of [['laptop', laptop], ['bo', boDevice], ['phone', phone]] as [string, Device][]) {
    const dir = mkdtempSync(join(tmpdir(), 'kuraa-idprop-'));
    dirs.push(dir);
    const store = new RecordStore(dir);
    const view = async () => viewMemo(await store.records());
    const selfHex = hex(self.device);
    const ctx: IntakeContext = {
      serial: serialQueue(),
      store,
      workspace: async () => ({ id: WS, secret: 'ee'.repeat(32), forkedFrom: null }),
      deviceKey: async () => self.device,
      records: () => store.records(),
      policy: async () => (await view()).policy,
      devices: async () => (await view()).devices,
      members: async () => [...(await view()).devices.in.keys()].filter((k) => k !== selfHex).map((key) => ({ key, name: key.slice(0, 8) })),
      managers: async () => {
        const v = await view();
        const persons = new Map<string, string>();
        const managers = new Set<string>();
        for (const d of [selfHex, ...[...v.devices.in.keys()].filter((k) => k !== selfHex)]) {
          const id = v.w.personOf.get(v.w.signsWith.get(d) ?? '')?.key ?? null;
          if (id) persons.set(d, id);
          if (v.policy.isAdmin(id)) managers.add(d);
        }
        const once = new Map<string, string>();
        for (const [d, key] of v.w.signsWith) {
          const id = personOfKey(v.w, key);
          if (id) once.set(d, id);
        }
        return { managers: v.policy.founded ? managers : null, persons, once };
      },
      clock: () => clock + 1,
      applyOrLater: async () => undefined,
      applySecret: async () => undefined,
      reconcileNow: async () => undefined,
      syncRemotesOrLater: async () => undefined,
      unapplied: () => false,
      markUnapplied: () => undefined,
      forgetPolicy: () => undefined,
      inWorkspace: async () => {
        const v = await view();
        return (id) => !!v.policy.groups.get(WORKSPACE)?.has(id) || v.policy.out.people.has(id) || v.policy.servers.has(id);
      },
    };
    replicas.push({ name, self, store, intake: new RecordIntake(ctx, MOST), commits: new Set() });
  }
  const [L, B, P] = replicas as [Replica, Replica, Replica];
  const first = beginning();
  for (const r of replicas) await r.store.batch(async () => { for (const x of first) await r.store.keepRecord(x); });

  /** A record made on a device: kept there. */
  const make = (r: Replica, rec: MemberRecord) => r.store.keepRecord(rec);
  /**
   * The next checkpoint of the order as `r` reads it (checkpointing.ts), where `r` is a device of the owner's as it
   * sees it; the stolen phone places the tail in an order of the thief's (`seed`). Whether one was written.
   */
  const checkpoint = async (r: Replica, seed: number) => {
    const records = await r.store.records();
    const v = viewMemo(records);
    const signing = v.w.signsWith.get(hex(r.self.device));
    if (!signing || !v.devices.in.has(hex(r.self.device)) || v.w.personOf.get(signing)?.key !== v.policy.owner) return false;
    const said = nextCheckpoint(v.read);
    if (!said) return false;
    const placed = r === P && stolen ? shuffle(said.placed, seed) : said.placed;
    await make(r, signRecord({ kind: 'checkpoint', workspace: WS, subject: checkpointId(said.previous, placed), placed, ...(said.previous ? { previous: said.previous } : {}), at: at() }, r.self.device));
    return true;
  };
  const adaEvents = async (r: Replica) => (await r.store.records()).filter((x) => x.kind === 'key-event' && x.subject === ada.id).map((x) => x.event!);
  // What the model knows: Ada's identity key in hand (her laptop's), the keys the thief holds of hers.
  let adaKey = ada.key;
  let leaked = false;
  let recovered: Key | null = null;
  let stolen = false;
  const thiefKeys = new Map<string, Key>();
  let commitN = 0;
  let moves = 0;
  /** Every revocation of the phone a device other than the phone passed on, with what it had. */
  for (const s of steps) {
    if (s.k === 'op' || s.k === 'thiefOp') {
      const r = s.k === 'op' ? replicas[s.at]! : P;
      if (s.k === 'thiefOp' && !(await r.store.records()).some((x) => x.kind === 'vouch' && x.subject === THIEF)) continue;
      const signer = s.k === 'thiefOp' ? thiefDevice : r.self;
      const spec = s.spec;
      const op: PolicyOp = spec.t === 'grant' ? { t: 'grant', group: WORKSPACE, who: people[spec.who]!.id, role: spec.role }
        : spec.t === 'revoke' ? { t: 'revoke', group: WORKSPACE, who: people[spec.who]!.id }
          : { t: 'perm', path: PATHS[spec.path]!, ...(spec.write.length ? { write: spec.write.map((i) => people[i]!.id).sort() } : {}) };
      const e = makeOp(WS, op, headsOf(await r.store.records()), signer.signing);
      await make(r, opOf(e, signer.device));
    } else if (s.k === 'checkpoint') {
      await checkpoint(replicas[s.at]!, s.seed);
    } else if (s.k === 'commit') {
      replicas[s.at]!.commits.add((++commitN).toString(16).padStart(40, s.at === 2 ? 'f' : 'a'));
    } else if (s.k === 'sync') {
      if (s.from === s.to) continue;
      const from = replicas[s.from]!, to = replicas[s.to]!;
      let list = await from.store.records();
      if (s.some) list = list.filter((_, i) => ((s.seed >> (i % 30)) & 1) === 1);
      await to.intake.takeRecords(wire(shuffle(list, s.seed)));
      for (const c of from.commits) to.commits.add(c);
    } else if (s.k === 'revoke') {
      // Ada revokes her phone on her laptop (revoked.ts, keyRecords.ts): her identity's key in hand, the laptop's heads.
      const records = await L.store.records();
      if (records.some((x) => x.kind === 'revoke-key' && x.subject === PHONE && x.by === hex(laptop.device))) continue;
      await make(L, revocation(PHONE, adaKey, laptop.device, [...L.commits], headsOf(records), s.lost));
    } else if (s.k === 'relay') {
      // Bo's device, an admin's, passes a lost revocation on (0708, 3; members.ts, lostHere), with its own heads.
      const records = await B.store.records();
      const held = records.find((x) => x.kind === 'revoke-key' && x.subject === PHONE && x.by !== hex(boDevice.device));
      if (!held || records.some((x) => x.kind === 'revoke-key' && x.subject === PHONE && x.by === hex(boDevice.device))) continue;
      await make(B, again(held, [...B.commits], headsOf(records), boDevice.device, true));
    } else if (s.k === 'rewrap') {
      // The thief passes each revocation of the phone it holds on again, from the phone, with all it did as heads.
      const records = await P.store.records();
      for (const held of records.filter((x) => x.kind === 'revoke-key' && x.subject === PHONE && x.by !== hex(phone.device))) {
        await make(P, again(held, [...P.commits], headsOf(records), phone.device, held.lost === true));
      }
    } else if (s.k === 'steal') {
      if (!stolen && !recovered) {
        stolen = true;
        thiefKeys.set(hex(ada.key), ada.key);
      }
    } else if (s.k === 'thiefVouch' || s.k === 'thiefMove' || s.k === 'thiefRevoke') {
      if (!stolen) continue;
      const state = resolveAll(await adaEvents(P)).get(ada.id);
      const held = state && !state.disputed ? thiefKeys.get(state.current) : undefined;
      if (!held) continue;
      if (s.k === 'thiefVouch') {
        // Their own device, as Ada's; then, past it, keys of no device at all (a flood of her share).
        const vouched = (await P.store.records()).some((x) => x.kind === 'vouch' && x.subject === THIEF);
        if (!vouched) {
          await make(P, stated(thiefDevice, ada, held, phone.device));
          await make(P, signsOf(thiefDevice));
        } else for (let i = 0; i < 3; i++) await make(P, stated({ device: phone.device, signing: crypto.keyPair() }, ada, held, phone.device));
      } else if (s.k === 'thiefMove') {
        if (++moves > 3) continue;
        const to = crypto.keyPair();
        const m = await move(state!.events, edSigner(held), edSigner(to), [THIEF], at());
        thiefKeys.set(hex(to), to);
        await make(P, keyEventOf(ada.id, m, phone.device));
      } else {
        await make(P, revocation(LAPTOP, held, phone.device, [...P.commits], headsOf(await P.store.records()), true));
      }
    } else if (s.k === 'thiefFlood') {
      // Moves beside the log's first one, from the key Ada's identity began with, past her share (0793).
      if (!stolen) continue;
      for (let i = 0; i < MOST.keyEvents; i++) {
        const to = crypto.keyPair();
        await make(P, keyEventOf(ada.id, await move([ada.icp], edSigner(ada.key), edSigner(to), [], at()), phone.device));
      }
    } else if (s.k === 'adaMove') {
      // Ada moves her identity to another key (0454: holder.ts), on her laptop, keeping her keys that count there.
      const state = resolveAll(await adaEvents(L)).get(ada.id)!;
      if (state.disputed || state.current !== hex(adaKey)) continue;
      const to = crypto.keyPair();
      const keep = [...viewOf(await L.store.records()).w.personOf].filter(([, p]) => p.key === ada.id).map(([k]) => k);
      await make(L, keyEventOf(ada.id, await move(state.events, edSigner(adaKey), edSigner(to), keep, at()), laptop.device));
      adaKey = to;
    } else if (s.k === 'leak') {
      // The thief has Ada's recovery key too, and uses it first: a recovery is no longer hers to make (not promised).
      if (!stolen) continue;
      const state = resolveAll(await adaEvents(P)).get(ada.id)!;
      const last = state.events[state.events.length - 1]!;
      const key = ada.recoveries.find((k) => nextDigest(hex(k)) === last.next);
      if (!key) continue;
      try {
        await make(P, keyEventOf(ada.id, rotate(await adaEvents(P), key, crypto.keyPair(), [THIEF], at()), phone.device));
        leaked = true;
      } catch {
        continue;
      }
    } else if (s.k === 'recover') {
      // Ada recovers on her laptop, from the log it kept (person.ts, recover): keeping her laptop alone (0708, 1); then
      // revokes there the keys no longer hers (self.ts: droppedKeys), with the laptop's heads.
      const events = await adaEvents(L);
      const state = resolveAll(events).get(ada.id)!;
      const last = state.events[state.events.length - 1]!;
      const i = ada.recoveries.findIndex((k) => nextDigest(hex(k)) === last.next);
      if (i < 0 || i + 1 >= ada.recoveries.length) continue;
      let rot: KeyEvent;
      try {
        rot = rotate(events, ada.recoveries[i]!, ada.recoveries[i + 1]!, [LAPTOP], at());
      } catch {
        continue;
      }
      await make(L, keyEventOf(ada.id, rot, laptop.device));
      adaKey = recovered = ada.recoveries[i]!;
      const records = await L.store.records();
      const now = viewOf(records).w.personOf;
      const revoked = new Set(records.filter((x) => x.kind === 'revoke-key' && x.by === hex(laptop.device)).map((x) => x.subject));
      for (const k of new Set(records.filter((x) => x.kind === 'vouch' && x.person === ada.id && !now.has(x.subject) && !revoked.has(x.subject)).map((x) => x.subject))) {
        await make(L, revocation(k, adaKey, laptop.device, [...L.commits], headsOf(records), false));
      }
    }
  }
  // Every device takes all from every other, twice round; the laptop places what is left (as the owner's device does
  // once the records stop coming); every device takes all once more, and lets go of what is past the shares.
  const all = async () => {
    for (const from of replicas) for (const to of replicas) {
      if (from === to) continue;
      await to.intake.takeRecords(wire(await from.store.records()));
      for (const c of from.commits) to.commits.add(c);
    }
  };
  await all();
  await all();
  for (let n = 0; n < 10 && (await checkpoint(L, 0)); n++);
  await all();
  for (const r of replicas) await r.store.batch(() => r.intake.letGoPastShares());
  const held = await Promise.all(replicas.map((r) => r.store.records()));
  return { replicas, held, recovered: leaked ? null : recovered, stolen, adaKey };
}

/** Each operation's past (itself, and every operation it descends from), from all the operations made. */
function pastOf(records: MemberRecord[]): (head: string) => Set<string> {
  const parents = new Map(records.filter((r) => r.kind === 'policy').map((r) => [r.subject, r.parents ?? []]));
  return (head) => {
    const out = new Set<string>();
    for (const todo = [head]; todo.length;) {
      const h = todo.pop()!;
      if (out.has(h)) continue;
      out.add(h);
      todo.push(...(parents.get(h) ?? []));
    }
    return out;
  };
}

/** What 0708 promises of the phone, revoked, on one device's records worked out one way (`v`). */
function phoneCut(records: MemberRecord[], v: View, all: MemberRecord[]) {
  const counting = revocationsCounting(records, v.ids).filter((r) => r.subject === PHONE && r.person === ada.id);
  if (!counting.length || !v.w.cut.has(PHONE)) return;
  // Ada's own: by her laptop (her one device but the phone; the thief's, where it is hers, never passes hers on).
  const own = counting.filter((r) => r.by === hex(laptop.device));
  const past = pastOf(all);
  const phoneOps = records.filter((r) => r.kind === 'policy' && r.signer === PHONE).map((r) => r.subject);
  if (own.length) {
    // Only what Ada's own device had seen.
    const seen = new Set(own.flatMap((r) => (r.policyHeads ?? []).flatMap((h) => [...past(h)])));
    for (const id of phoneOps) if (v.policy.counted.has(id)) expect(seen.has(id), `the phone's ${id.slice(0, 8)} counts, unseen by Ada's revocation`).toBe(true);
    const commits = new Set(own.flatMap((r) => r.heads ?? []));
    for (const c of v.cuts.get(PHONE)?.commits ?? []) expect(commits.has(c), `the phone's commit ${c.slice(-6)} counts, not Ada's laptop's`).toBe(true);
  } else {
    // Only Bo's: the order alone, nothing after the first revocation.
    const firstCut = v.order.findIndex((r) => counting.includes(r));
    v.order.forEach((r, i) => {
      if (i > firstCut && r.kind === 'policy' && r.signer === PHONE) expect(v.policy.counted.has(r.subject), `the phone's ${r.subject.slice(0, 8)} counts after its revocation`).toBe(false);
    });
    const commits = new Set(counting.filter((r) => r.by === hex(boDevice.device)).flatMap((r) => r.heads ?? []));
    for (const c of v.cuts.get(PHONE)?.commits ?? []) expect(commits.has(c), `the phone's commit ${c.slice(-6)} counts, not Bo's`).toBe(true);
  }
}

const sameRecords = (a: MemberRecord[], b: MemberRecord[]) => JSON.stringify(a.map(recordKey).sort()) === JSON.stringify(b.map(recordKey).sort());

const nameOf = (k: string | undefined) => ({ [hex(laptop.device)]: 'laptop', [hex(boDevice.device)]: 'bo', [hex(phone.device)]: 'phone', [hex(thiefDevice.device)]: 'thief', [PHONE]: 'PHONE', [LAPTOP]: 'LAPTOP', [THIEF]: 'THIEF' })[k ?? ''] ?? k?.slice(0, 6);
/** What one holds and the other not, said shortly. */
function differ(a: MemberRecord[], b: MemberRecord[]): string[] {
  const ka = new Set(a.map(recordKey)), kb = new Set(b.map(recordKey));
  const show = (r: MemberRecord, side: string) => `${side} ${r.kind} by ${nameOf(r.by)} of ${nameOf(r.subject)}${r.event ? ` ${r.event.t}${r.event.t === 'icp' ? '' : r.event.seq}` : ''}${r.op ? ` ${r.op.t} signer ${nameOf(r.signer)}` : ''}`;
  return [...a.filter((r) => !kb.has(recordKey(r))).map((r) => show(r, '+')), ...b.filter((r) => !ka.has(recordKey(r))).map((r) => show(r, '-'))].sort();
}

const RUNS = Number(process.env.KURAA_FUZZ_RUNS ?? 100);

describe('the identity and the policy, on several devices at once (0792, A2)', () => {
  it('converge, cut what is revoked, and recover, whatever order and whatever the thief does', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(step, { minLength: 8, maxLength: 40 }), async (steps) => {
        const { held, recovered, replicas, adaKey } = await play(steps);
        const all = [...new Map(held.flat().map((r) => [r.sig, r])).values()];
        const views = held.map((h) => viewOf(h));
        // Convergence: the same records in another order make the same (0616)...
        for (const [i, h] of held.entries()) {
          expect(said(viewOf(shuffle(h, 7 + i)))).toEqual(said(views[i]!));
        }
        // ...and every device, once it has taken all, the same as the others (0903): who is who alike, and the policy
        // alike where it holds the same records, or is in and waits for none a checkpoint places.
        // A device in comes to what the laptop does; one out (the phone, Bo's once he is taken out) where it holds the
        // same. (What one holds and another not: a record waiting, as a revocation by a device whose person is in
        // dispute does, which counts for nothing until it is taken; and a device's own records past its maker's share,
        // which it alone keeps (0793): compared as the others keep them.)
        const fair = held.map((h) => {
          const { over } = overShares(h, MOST);
          return h.filter((r) => !over.has(r));
        });
        const fairViews = fair.map((h) => viewOf(h));
        for (let i = 1; i < held.length; i++) {
          const same = sameRecords(fair[i]!, fair[0]!);
          if (!views[0]!.devices.in.has(hex(replicas[i]!.self.device)) && !same) continue;
          const why = differ(fair[i]!, fair[0]!).join('\n');
          if (same || (fairViews[i]!.read.waitingFor === null && fairViews[0]!.read.waitingFor === null)) {
            expect(said(fairViews[i]!), `${replicas[i]!.name} and the laptop; held apart:\n${why}`).toEqual(said(fairViews[0]!));
          }
          expect(whoSaid(fairViews[i]!), `${replicas[i]!.name} and the laptop, who is who; held apart:\n${why}`).toEqual(whoSaid(fairViews[0]!));
        }
        for (const [i, h] of held.entries()) {
          for (const v of [views[i]!]) {
            // Safety (0708, 2): the phone's word, revoked, only where Ada's device had seen it.
            phoneCut(h, v, all);
            if (!recovered) continue;
            // After a recovery (0708, 1): her laptop, kept, hers; the thief's device, never kept, not.
            expect(v.w.personOf.get(LAPTOP)?.key).toBe(ada.id);
            expect(personOfKey(v.w, THIEF) === ada.id && v.w.personOf.has(THIEF)).toBe(false);
            // Nothing else is hers but what she kept, whatever the thief vouched for with her old keys.
            expect([...v.w.personOf].filter(([, p]) => p.key === ada.id).map(([k]) => nameOf(k))).toEqual(['LAPTOP']);
            // And nothing the thief's device signed after her recovery in the order counts (in movingOrder, who is who
            // comes first: none at all).
            const rotatedAt = v.order.findIndex((r) => r.kind === 'key-event' && r.event?.t === 'rot' && r.event.key === hex(recovered));
            v.order.forEach((r, n) => {
              if (n > rotatedAt && r.kind === 'policy' && r.signer === THIEF) expect(v.policy.counted.has(r.subject), 'the thief’s device counts after the recovery').toBe(false);
            });
            // Liveness: her log followed to the key she recovered with, not in dispute.
            const state = v.ids.get(ada.id)!;
            expect(state.disputed, 'Ada in dispute after her recovery').toBe(false);
            expect(state.current, 'Ada’s key not hers').toBe(hex(adaKey));
          }
        }
      }),
      { seed: SEED, numRuns: RUNS },
    );
  }, 120_000);
});
