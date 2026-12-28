// The workspace's one log (1013, 1052): it holds people's operations alone, each judged by the policy all before it
// makes. Whose device a key is, is its person's own to say, in records with no place in the log: an operation placed
// is its maker's where their identity ever stated its key; the primary device's note of a key signed out (or left
// behind) is where that key's word ends. For any log, that more after it changes nothing placed, and that every device
// holding the same records reads the same log.
import { describe, expect, it } from 'vitest';
import crypto from 'hypercore-crypto';
import { recordKey, revokeKeyMessage, sign, signRecord, vouchMessage, type MemberRecord } from '../src/peers/records.js';
import { identityId, incept, move, rotate, type KeyEvent } from '../src/peers/kel.js';
import { WORKSPACE } from '../src/peers/policy.js';
import { handoverMessage, makeOp, firstState, type PolicyEntry, type PolicyOp } from '../src/peers/policyOps.js';
import { logKey, logOrder, logState, placesDevices, policyByLog } from '../src/peers/log.js';

type Key = ReturnType<typeof crypto.keyPair>;
interface Person { id: string; key: Key; recovery: Key; events: KeyEvent[] }

const WS = 'ab'.repeat(16);
const hex = (k: Key) => k.publicKey.toString('hex');
const relay = crypto.keyPair();
const local = (k: Key) => ({ publicKey: hex(k), sign: async (t: Uint8Array) => crypto.sign(Buffer.from(t), k.secretKey) });

function person(): Person {
  const key = crypto.keyPair();
  const recovery = crypto.keyPair();
  const icp = incept(key, recovery);
  return { id: identityId(icp), key, recovery, events: [icp] };
}
const event = (p: Person, e: KeyEvent) => signRecord({ kind: 'key-event', workspace: WS, subject: p.id, event: e }, relay);
const began = (p: Person) => event(p, p.events[0]!);
/** The person's identity recovered (their recovery key its key from now), keeping `keep` as their devices' keys. */
function recovered(p: Person, keep: Key[]): MemberRecord {
  const next = crypto.keyPair();
  const e = rotate(p.events, p.recovery, next, keep.map(hex));
  p.events.push(e);
  p.key = p.recovery;
  p.recovery = next;
  return event(p, e);
}
/** The person's identity moved to a new key, keeping `keep`. */
async function moved(p: Person, keep: Key[]): Promise<MemberRecord> {
  const to = crypto.keyPair();
  const e = await move(p.events, local(p.key), local(to), keep.map(hex));
  p.events.push(e);
  p.key = to;
  return event(p, e);
}
/** A person's statement for a device's signing key (0702), their `n`th. */
function device(key: Key, p: Person, n?: number): MemberRecord {
  const box = 'cd'.repeat(32);
  const m = vouchMessage(hex(key), p.id, 'X', false, box);
  return signRecord({ kind: 'vouch', workspace: WS, subject: hex(key), person: p.id, personKey: hex(p.key), name: 'X', proof: sign(m, p.key, 'identity'), keyProof: sign(m, key, 'device'), box, ...(n !== undefined ? { n } : {}) }, relay);
}
const revoke = (key: Key, p: Person, heads?: string[]) =>
  signRecord({ kind: 'revoke-key', workspace: WS, subject: hex(key), person: p.id, personKey: hex(p.key), proof: sign(revokeKeyMessage(hex(key)), p.key, 'identity'), ...(heads ? { policyHeads: heads } : {}) }, relay);
const record = (e: PolicyEntry) => signRecord({ kind: 'policy', workspace: WS, subject: e.id, op: e.op, parents: e.parents, signer: e.signer, proof: e.proof, ...(e.person !== undefined ? { person: e.person, n: e.n } : {}) }, relay);
const member = (who: Person): PolicyOp => ({ t: 'grant', group: WORKSPACE, who: who.id, role: 'member' });
const admin = (who: Person): PolicyOp => ({ t: 'grant', group: WORKSPACE, who: who.id, role: 'admin' });
const handover = (genesis: string, by: Person, to: Person, with_: Key): PolicyOp => ({
  t: 'owner', who: to.id, n: 1, personKey: hex(by.key),
  given: sign(handoverMessage(WS, genesis, { who: to.id }, 1, hex(with_)), by.key, 'identity'),
});
const isIn = (log: MemberRecord[], pin: string, who: Person) => policyByLog(log, WS, pin).groups.get(WORKSPACE)!.has(who.id);

/** Ada's workspace: her laptop and phone, and Bo's and Cy's identities known. */
function workspace() {
  const [ada, bo, cy] = [person(), person(), person()];
  const [laptop, phone, bos] = [crypto.keyPair(), crypto.keyPair(), crypto.keyPair()];
  const genesis = makeOp(WS, { t: 'genesis', state: firstState(ada.id) }, [], laptop);
  let tip = genesis.id;
  const whose = new Map([[hex(laptop), ada], [hex(phone), ada], [hex(bos), bo]]);
  /** An operation after the last made, by `key`, naming its person's first statement for it (0918). */
  const op = (o: PolicyOp, key: Key) => {
    const by = whose.get(hex(key));
    const e = makeOp(WS, o, [tip], key, by ? { person: by.id, n: 1 } : undefined);
    tip = e.id;
    return record(e);
  };
  const start = [began(ada), device(laptop, ada, 1), device(phone, ada, 1), began(bo), device(bos, bo, 1), began(cy), record(genesis)];
  return { ada, bo, cy, laptop, phone, bos, pin: genesis.id, start, op, whose };
}
/** The policy the log makes over these records, with `placed` placed (none: nothing). */
const read = (records: MemberRecord[], pin: string, placed: string[] = []) => policyByLog(logOrder(records, WS, placed, true, pin).order, WS, pin);
/** Everything held placed, as the primary device would place it now: the operations, then its notes. */
const placeAll = (records: MemberRecord[], placed: string[] = []) => [...placed, ...logOrder(records, WS, placed).tail];
const inAs = (p: ReturnType<typeof read>, who: Person) => p.groups.get(WORKSPACE)!.has(who.id);
const note = (k: Key) => `o:${hex(k)}`;

describe('what the primary device placed stands (1052)', () => {
  it('whom a device let in stays in after its person recovers their identity without it; what it signs beside counts until its key is noted, and nothing after', () => {
    const w = workspace();
    const toBo = w.op(member(w.bo), w.phone);
    const placed = placeAll([...w.start, toBo]);
    const recovery = recovered(w.ada, [w.laptop]);
    const toCy = w.op(member(w.cy), w.phone);
    const records = [...w.start, toBo, recovery, toCy];
    // The primary device would note the phone's key after all it holds: what the phone made beside counts.
    expect(logOrder(records, WS, placed).tail).toEqual([logKey(toCy), note(w.phone)]);
    expect(inAs(read(records, w.pin, placed), w.bo)).toBe(true);
    expect(inAs(read(records, w.pin, placed), w.cy)).toBe(true);
    // The note placed before it came: passed over, on a device that holds the recovery and on one that does not.
    const noted = [...placed, note(w.phone)];
    expect(inAs(read(records, w.pin, noted), w.cy)).toBe(false);
    expect(inAs(read(records, w.pin, [...noted, logKey(toCy)]), w.cy)).toBe(false);
    expect(inAs(read(records.filter((r) => r !== recovery), w.pin, [...noted, logKey(toCy)]), w.cy)).toBe(false);
    expect(inAs(read(records, w.pin, noted), w.bo)).toBe(true);
  });

  it('so too after the device’s key is signed out, whatever the sign-out says its maker had seen', () => {
    const w = workspace();
    const toBo = w.op(member(w.bo), w.phone);
    const cut = revoke(w.phone, w.ada, [w.pin]);
    const toCy = w.op(member(w.cy), w.phone);
    const records = [...w.start, toBo, cut, toCy];
    const all = placeAll(records);
    expect(all.at(-1)).toBe(note(w.phone));
    expect(inAs(read(records, w.pin, all), w.bo)).toBe(true);
    expect(inAs(read(records, w.pin, all), w.cy)).toBe(true);
    const toDi = w.op(member(person()), w.phone);
    const after = read([...records, toDi], w.pin, all);
    expect(after.counted.has(toDi.subject)).toBe(false);
    expect(after.counted.has(toCy.subject)).toBe(true);
  });

  it('an operation placed is its maker’s where their identity ever stated its key, under whichever of its keys, and wherever the statement came (0.34.0’s loss of a member)', () => {
    // Dee's identity began with one key and was recovered; the key it has since stated her old device, which let Bo in
    // and was signed out after.
    const w = workspace();
    const dee = person();
    const [old, now] = [crypto.keyPair(), crypto.keyPair()];
    const first = began(dee);
    const rot = recovered(dee, []);
    const genesis = makeOp(WS, { t: 'genesis', state: firstState(dee.id) }, [], now);
    const toBo = makeOp(WS, member(w.bo), [genesis.id], old, { person: dee.id, n: 1 });
    const records = [first, rot, device(old, dee, 1), device(now, dee, 1), began(w.bo), record(genesis), record(toBo)];
    const placed = placeAll(records);
    expect(inAs(read([...records, revoke(old, dee)], genesis.id, placed), w.bo)).toBe(true);
    expect(inAs(read([revoke(old, dee), ...records].reverse(), genesis.id, placed), w.bo)).toBe(true);
  });

  it('an operation waits for its maker’s statement for its key, placed or not, and counts once it is held', () => {
    const w = workspace();
    const [toBo, makeAdmin] = [w.op(member(w.bo), w.laptop), w.op(admin(w.bo), w.laptop)];
    const byBo = w.op(member(w.cy), w.bos);
    const all = [...w.start, toBo, makeAdmin, byBo];
    const without = all.filter((r) => !(r.kind === 'vouch' && r.subject === hex(w.bos)));
    const log = logOrder(without, WS, []);
    expect(log.tail.slice(0, log.settles)).not.toContain(logKey(byBo));
    expect(log.waitsFor).toBe(`s:${hex(w.bos)}`);
    expect(inAs(read(without, w.pin), w.cy)).toBe(false);
    // Placed by a primary device that held it: read up to it here.
    expect(logOrder(without, WS, placeAll(all), false).lacks).toBe(logKey(byBo));
    expect(inAs(read(all, w.pin, placeAll(all)), w.cy)).toBe(true);
    expect(inAs(read(all, w.pin), w.cy)).toBe(true);
  });

  it('a handover placed stands after its giver moves their identity, and after they recover it; one not placed, by a key the identity has no more, hands nothing over', async () => {
    const w = workspace();
    const toBo = w.op(member(w.bo), w.laptop);
    const given = w.op(handover(w.pin, w.ada, w.bo, w.laptop), w.laptop);
    const records = [...w.start, toBo, given];
    const placed = placeAll(records);
    expect(read(records, w.pin, placed).owner).toBe(w.bo.id);
    records.push(await moved(w.ada, [w.laptop, w.phone]));
    expect(read(records, w.pin, placed).owner).toBe(w.bo.id);
    records.push(recovered(w.ada, []));
    expect(read(records, w.pin, placed).owner).toBe(w.bo.id);
    // The identity recovered first: its key of before hands nothing over while no primary device has placed it.
    const v = workspace();
    const stale = handover(v.pin, v.ada, v.bo, v.laptop);
    const to = v.op(member(v.bo), v.laptop);
    expect(read([...v.start, to, recovered(v.ada, [v.laptop]), v.op(stale, v.laptop)], v.pin).owner).toBe(v.ada.id);
  });

  it('a second identity stating a key changes nothing of what the key made that names its maker', () => {
    const w = workspace();
    const eve = person();
    const toBo = w.op(member(w.bo), w.laptop);
    const placed = placeAll([...w.start, toBo]);
    const theirs = device(w.laptop, eve, 1);
    const toCy = w.op(member(w.cy), w.laptop);
    const records = [...w.start, toBo, began(eve), theirs, toCy];
    expect(inAs(read(records, w.pin, placed), w.bo)).toBe(true);
    // And what it makes after is placed and counts: it says whose it is.
    expect(inAs(read(records, w.pin, [...placed, logKey(toCy)]), w.cy)).toBe(true);
  });

  it('a key noted signs nothing more, though its identity states it again', () => {
    const w = workspace();
    const di = person();
    const bophone = crypto.keyPair();
    w.whose.set(hex(bophone), w.bo);
    const records = [...w.start, device(bophone, w.bo, 1), began(di), w.op(admin(w.bo), w.laptop)];
    // Bo recovers his identity without his phone; the primary device notes its key, and then the phone lets Di in.
    records.push(recovered(w.bo, [w.bos]));
    const placed = placeAll(records);
    expect(placed.at(-1)).toBe(note(bophone));
    const toDi = w.op(member(di), bophone);
    expect(inAs(read([...records, toDi], w.pin, [...placed, logKey(toDi)]), di)).toBe(false);
    // The phone's key stated again under Bo's new identity key: nothing placed changes, nor the state said of it.
    const after = [...records, toDi, device(bophone, w.bo, 2)];
    const all = [...placed, logKey(toDi)];
    expect(inAs(read(after, w.pin, all), di)).toBe(false);
    expect(logState(logOrder(after, WS, all, false).order, WS, w.pin)).toBe(logState(logOrder([...records, toDi], WS, all, false).order, WS, w.pin));
  });

  it('for any log, what a longer log counts of the operations placed is what it counted', () => {
    for (let run = 0; run < 30; run++) {
      const w = workspace();
      const keys = [w.laptop, w.phone, w.bos];
      const people = [w.bo, w.cy, person(), person()];
      const records = [...w.start, w.op(admin(w.bo), w.laptop)];
      const pick = <T>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)]!;
      let placed: string[] = [];
      const seen: { placed: string[]; counted: string[] }[] = [];
      for (let i = 0; i < 14; i++) {
        const roll = Math.random();
        if (roll < 0.6) records.push(w.op(Math.random() < 0.7 ? member(pick(people)) : { t: 'revoke', group: WORKSPACE, who: pick(people).id }, pick(keys)));
        else if (roll < 0.75) records.push(revoke(pick([w.phone, w.bos]), roll < 0.7 ? w.ada : w.bo));
        else if (roll < 0.9) records.push(recovered(pick([w.ada, w.bo]), Math.random() < 0.5 ? [w.laptop, w.bos] : []));
        else records.push(device(pick(keys), pick([w.ada, w.bo]), 2));
        // The primary device places what it holds, now and then.
        if (Math.random() < 0.5) placed = placeAll(records, placed);
        const p = policyByLog(logOrder(records, WS, placed, false).order, WS, w.pin);
        seen.push({ placed: [...placed], counted: placed.filter((k) => p.counted.has(k.slice(2))) });
      }
      // Every record held, in any order: each placing counts what it counted.
      const mixed = records.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
      const whole = policyByLog(logOrder(mixed, WS, placed, false).order, WS, w.pin);
      for (const s of seen) expect(s.placed.filter((k) => whole.counted.has(k.slice(2)))).toEqual(s.counted);
    }
  });
});

describe('the log in one order (1013)', () => {
  const shuffled = <T>(xs: T[]) => xs.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x);

  it('is read alike from the same records however they came, placed or not', () => {
    const w = workspace();
    const records = [...w.start, w.op(member(w.bo), w.laptop), revoke(w.phone, w.ada, [w.pin]), w.op(member(w.cy), w.laptop), recovered(w.ada, [w.laptop])];
    const whole = logOrder(records, WS, []);
    expect(whole.tail.at(-1)).toBe(note(w.phone));
    const placed = whole.tail.slice(0, 2);
    for (let i = 0; i < 20; i++) {
      const mixed = shuffled(records);
      expect(logOrder(mixed, WS, []).tail).toEqual(whole.tail);
      expect(logOrder(mixed, WS, placed).order.filter((r) => r.kind === 'policy').map(logKey)).toEqual(logOrder(records, WS, placed).order.filter((r) => r.kind === 'policy').map(logKey));
      expect(logState(logOrder(mixed, WS, whole.tail, false).order, WS, w.pin)).toBe(logState(logOrder(records, WS, whole.tail, false).order, WS, w.pin));
    }
    expect(whole.settles).toBe(whole.tail.filter((k) => k.startsWith('p:')).length);
  });

  it('holds operations alone: no statement, no change of an identity and no sign-out is an entry of it', () => {
    const w = workspace();
    const records = [...w.start, w.op(admin(w.bo), w.laptop), w.op(member(w.cy), w.bos), revoke(w.phone, w.ada)];
    for (let i = 0; i < 10; i++) {
      const { tail } = logOrder(shuffled(records), WS, []);
      expect(tail).toEqual([`p:${w.pin}`, logKey(records[7]!), logKey(records[8]!), note(w.phone)]);
      expect(inAs(read(shuffled(records), w.pin), w.cy)).toBe(true);
    }
  });

  it('places nothing from the first entry that names a record not held', () => {
    const w = workspace();
    const toBo = w.op(member(w.bo), w.laptop);
    const toCy = w.op(member(w.cy), w.laptop);
    const log = logOrder([...w.start, toCy], WS, []);
    expect(log.waitsFor).toBe(toBo.subject);
    expect(log.tail.slice(0, log.settles)).not.toContain(`p:${toCy.subject}`);
    // A key is noted all the same (the reviews of 27 December: one change that waited for good stopped every sign-out
    // from being noted): after all that may be placed.
    expect(logOrder([...w.start, toCy, revoke(w.phone, w.ada)], WS, []).tail.filter((k) => k.startsWith('o:'))).toEqual([note(w.phone)]);
  });

  it('what a signed-out key made beside its signing out stands, to be undone by a new entry (the owner, 23 December)', () => {
    const w = workspace();
    const toBo = w.op(member(w.bo), w.phone);
    // The phone, stolen, lets Cy in; Ada's sign-out had seen Bo let in, no more.
    const toCy = w.op(member(w.cy), w.phone);
    const cut = revoke(w.phone, w.ada, [toBo.subject]);
    for (let i = 0; i < 10; i++) {
      const log = logOrder(shuffled([...w.start, toBo, toCy, cut]), WS, []);
      expect(log.tail).toEqual([`p:${w.pin}`, logKey(toBo), logKey(toCy), note(w.phone)]);
      const p = policyByLog(log.order, WS, w.pin);
      expect(inAs(p, w.bo)).toBe(true);
      expect(inAs(p, w.cy)).toBe(true);
      expect(p.owner).toBe(w.ada.id);
    }
  });

  it('someone taken out gains nothing by taking out whoever did it: their rule beside the removal comes after it, whatever the keys (1039, finding 2)', () => {
    for (let i = 0; i < 12; i++) {
      const w = workspace();
      const toBo = w.op(admin(w.bo), w.laptop);
      // Apart, each on what both had seen: Ada takes Bo out; Bo says only he may change any file, then takes Ada out.
      const out = record(makeOp(WS, { t: 'revoke', group: WORKSPACE, who: w.bo.id }, [toBo.subject], w.phone, { person: w.ada.id, n: 1 }));
      const rule = makeOp(WS, { t: 'perm', path: '', write: [w.bo.id] }, [toBo.subject], w.bos, { person: w.bo.id, n: 1 });
      const back = record(makeOp(WS, { t: 'revoke', group: WORKSPACE, who: w.ada.id }, [rule.id], w.bos, { person: w.bo.id, n: 1 }));
      const records = [...w.start, toBo, out, record(rule), back];
      const log = logOrder(shuffled(records), WS, [], true, w.pin);
      expect(new Set(log.tail).size).toBe(log.tail.length);
      expect(log.settles).toBe(log.tail.length);
      expect(log.tail.indexOf(logKey(out))).toBeLessThan(log.tail.indexOf(`p:${rule.id}`));
      const p = policyByLog(log.order, WS, w.pin);
      expect(p.groups.get(WORKSPACE)!.has(w.bo.id)).toBe(false);
      expect(p.mayWrite(w.ada.id, 'notes.md')).toBe(true);
      expect(logOrder(shuffled(records), WS, [], true, w.pin).tail).toEqual(log.tail);
    }
  });

  it('what a dropped key signed beside its drop comes after it, and counts for nothing; what its dropper had seen stands (1039, finding 2)', () => {
    for (let i = 0; i < 6; i++) {
      const w = workspace();
      const toBo = w.op(member(w.bo), w.phone);
      // Ada's laptop drops her phone, having seen Bo let in; whoever holds the phone lets Cy in beside it.
      const drop = record(makeOp(WS, { t: 'drop', key: hex(w.phone) }, [toBo.subject], w.laptop, { person: w.ada.id, n: 1 }));
      const toCy = record(makeOp(WS, member(w.cy), [toBo.subject], w.phone, { person: w.ada.id, n: 1 }));
      const log = logOrder(shuffled([...w.start, toBo, drop, toCy]), WS, [], true, w.pin);
      expect(log.tail.indexOf(logKey(toBo))).toBeLessThan(log.tail.indexOf(logKey(drop)));
      expect(log.tail.indexOf(logKey(drop))).toBeLessThan(log.tail.indexOf(logKey(toCy)));
      expect(isIn(log.order, w.pin, w.bo)).toBe(true);
      expect(isIn(log.order, w.pin, w.cy)).toBe(false);
    }
  });

  it('goes on where two keys’ sign-outs each name what the other’s key did', () => {
    const w = workspace();
    // Made apart, each on the genesis: the phone's sign-out had seen the laptop's alone, and the laptop's the phone's.
    const x = makeOp(WS, member(w.bo), [w.pin], w.phone, { person: w.ada.id, n: 1 });
    const y = makeOp(WS, member(w.cy), [w.pin], w.laptop, { person: w.ada.id, n: 1 });
    const records = [...w.start, record(x), record(y), revoke(w.phone, w.ada, [y.id]), revoke(w.laptop, w.ada, [x.id])];
    const whole = logOrder(records, WS, []);
    expect(new Set(whole.tail).size).toBe(whole.tail.length);
    expect(whole.tail.slice(-2)).toEqual([note(w.laptop), note(w.phone)].sort());
    for (let i = 0; i < 10; i++) expect(logOrder(shuffled(records), WS, []).tail).toEqual(whole.tail);
    const p = policyByLog(whole.order, WS, w.pin);
    expect(inAs(p, w.bo) && inAs(p, w.cy)).toBe(true);
  });
});

// TRANSITION(1052, until 0.41): a log of before 1052 placed the claims on keys, the identities' changes and the
// sign-outs, each by a key of its own.
describe('a log of before 1052, read at its edge', () => {
  it('a claim or an identity’s change placed says nothing; a sign-out placed is the note of its key, where it was placed', () => {
    const w = workspace();
    const toBo = w.op(member(w.bo), w.phone);
    const cut = revoke(w.phone, w.ada);
    const toCy = w.op(member(w.cy), w.phone);
    const records = [...w.start, toBo, cut, toCy];
    const claim = `c:${w.ada.id}${hex(w.phone)}${hex(w.ada.key)}`;
    const placed = [recordKey(w.start[0]!), claim, `p:${w.pin}`, logKey(toBo), recordKey(cut), logKey(toCy)];
    const log = logOrder(records, WS, placed);
    expect(log.lacks).toBeNull();
    expect(log.tail).toEqual([]);
    const p = policyByLog(log.order, WS, w.pin);
    expect(inAs(p, w.bo)).toBe(true);
    expect(inAs(p, w.cy)).toBe(false);
    expect(placesDevices(placed)).toBe(true);
    expect(placesDevices(placeAll(records))).toBe(false);
    // The sign-out not held here: read up to it, as any record placed and not held.
    expect(logOrder(records.filter((r) => r !== cut), WS, placed).lacks).toBe(recordKey(cut));
  });
});

describe('the second full audit of 24 December', () => {
  it('R2: a ring of joins and admits across two pairs does not turn the tail\u2019s order off: every operation still after its parents', () => {
    const w = workspace();
    const [k, link] = [crypto.keyPair(), 'ab'.repeat(8)];
    const join = { t: 'join', group: WORKSPACE, role: 'member', link, once: false, granter: hex(w.laptop), grant: 'cd'.repeat(64) } as PolicyOp;
    const admit: PolicyOp = { t: 'admit', link, key: hex(k) };
    const beside = makeOp(WS, member(w.bo), [w.pin], w.laptop);
    const j1 = makeOp(WS, join, [w.pin], k);
    const j2 = makeOp(WS, join, [beside.id], k);
    // Each admit made having seen the other pair's join: each join waits for the admit that does not rest on it.
    const a1 = makeOp(WS, admit, [j1.id], w.laptop);
    const a2 = makeOp(WS, admit, [j2.id], w.laptop);
    const after: PolicyEntry[] = [];
    for (let i = 0, tip = [a1.id, a2.id]; i < 8; i++, tip = [after.at(-1)!.id]) after.push(makeOp(WS, i % 2 ? member(w.cy) : admin(w.cy), tip, w.laptop));
    const ops = [beside, j1, j2, a1, a2, ...after];
    const read = logOrder([...w.start, ...ops.map(record)], WS, []);
    const at = new Map(read.tail.map((key, i) => [key, i]));
    for (const e of ops) for (const parent of e.parents) expect(at.get(`p:${parent}`)!, e.op.t).toBeLessThan(at.get(`p:${e.id}`)!);
    expect(read.settles).toBe(read.tail.length);
  });

  it('R4: a long chain of operations by a device stated after a recovery is ordered without a call for each', () => {
    const w = workspace();
    const cut = recovered(w.ada, [w.laptop]);
    const tablet = crypto.keyPair();
    w.whose.set(hex(tablet), w.ada);
    const ops: MemberRecord[] = [];
    for (let i = 0; i < 12_000; i++) ops.push(w.op(i % 2 ? member(w.bo) : admin(w.bo), tablet));
    const read = logOrder([...w.start, cut, device(tablet, w.ada, 1), ...ops], WS, []);
    expect(read.tail.length).toBeGreaterThan(12_000);
  });

  it('the third full audit, F: a stranger\u2019s thousands of admits of one link and key, and joins by it, are ordered without a walk for each pair', () => {
    const w = workspace();
    const [k, link] = [crypto.keyPair(), 'ab'.repeat(8)];
    const join = { t: 'join', group: WORKSPACE, role: 'member', link, once: false, granter: hex(w.laptop), grant: 'cd'.repeat(64) } as PolicyOp;
    const ops: PolicyEntry[] = [];
    let tip = w.pin;
    for (let i = 0; i < 2000; i++) {
      ops.push(makeOp(WS, { t: 'admit', link, key: hex(k) }, [tip], k));
      tip = ops.at(-1)!.id;
    }
    for (let i = 0; i < 200; i++) ops.push(makeOp(WS, join, [ops[i * 7]!.id], k));
    const began = Date.now();
    const read = logOrder([...w.start, ...ops.map(record)], WS, []);
    expect(Date.now() - began).toBeLessThan(4000);
    const at = new Map(read.tail.map((key, i) => [key, i]));
    for (const e of ops) for (const parent of e.parents) if (at.has(`p:${parent}`)) expect(at.get(`p:${parent}`)!).toBeLessThan(at.get(`p:${e.id}`)!);
  });
});

