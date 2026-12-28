// "Authority one way", parts 1 to 3 as amended a second time (a writer named is a beginning; each device makes
// again what a beginning did not carry; a person's devices and own key read from their identity's log), on the model
// of authorityModel2.ts: with a handover, a
// recovery beside a stale copy of the identity, a device put back from a backup, and devices that let go of the log
// of before. Asked of every history, once every device is on and they have met until nothing more passes:
// - Agreement: every device in is at one beginning, and reads the same chain, writer and settled.
// - Progress: nothing the reference device holds under that beginning is left unplaced; there is a writer, in, with
//   its term not ended; the workspace is not left handed on and untaken.
// - A handover taken stands: where both the handing on and the taking still count in their logs, the beginning made
//   by it is one the last beginning goes on from.
// - Nothing lost: what a device made that is in at the end, and was never put back from a backup, is settled.
// - A person's own key counts for each identity, and is sealed to no device that is out.
// - No device ever goes back: the beginning it is at is never one it had gone on from.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { writeFileSync } from 'node:fs';
import { World, type Device, type Who } from './authorityModel2.js';

const RUNS = Number(process.env.KURAA_FUZZ_RUNS ?? 300);
const STEPS = Number(process.env.KURAA_FUZZ_STEPS ?? 40);
const SEED = Number(process.env.KURAA_FUZZ_SEED ?? 1043);
/** The rare moves four times as often. */
const HEAVY = !!process.env.KURAA_FUZZ_HEAVY;

type Kind = 'op' | 'write' | 'end' | 'tidy' | 'name' | 'signOut' | 'hand' | 'recover' | 'save' | 'restore' | 'toggle' | 'meet' | 'leave' | 'rewind';
interface Step { t: Kind; a: number; b: number; c: number }
const weights: [Kind, number][] = [['meet', 12], ['op', 6], ['write', 6], ['end', 2], ['tidy', 3], ['name', 4], ['signOut', 3], ['hand', 2], ['recover', 1], ['save', 1], ['restore', 1], ['toggle', 3], ['leave', 1], ['rewind', 1]].map(([t, n]) => [t, HEAVY && ['tidy', 'signOut', 'recover', 'save', 'restore', 'rewind', 'hand', 'leave'].includes(t as string) ? (n as number) * 4 : n] as [Kind, number]);
const step: fc.Arbitrary<Step> = fc.oneof(...weights.map(([t, weight]) => ({ weight, arbitrary: fc.record({ t: fc.constant(t), a: fc.nat({ max: 11 }), b: fc.nat({ max: 11 }), c: fc.nat({ max: 7 }) }) })));

interface Outcome { agree: string[]; unplaced: number; stuck: string[]; undone: string[]; lost: string[]; keys: string[]; back: number; crossed: number; recoveries: number; handed: number; restored: number }

function play(steps: Step[]): Outcome {
  const w = new World();
  const all = w.devices;
  const of = (who: Who) => all.filter((d) => d.who === who);
  const went = new Map<Device, Set<string>>(all.map((d) => [d, new Set<string>()]));
  let back = 0;
  let last = new Map(all.map((d) => [d, d.pin]));
  const look = () => {
    for (const d of all) {
      const was = last.get(d)!;
      // Put back from a backup, a device is where it was then: that is the backup's doing, not a rule's.
      if (d.pin !== was && !w.restored.has(d.key)) {
        went.get(d)!.add(was);
        if (went.get(d)!.has(d.pin)) back++;
      }
    }
    last = new Map(all.map((d) => [d, d.pin]));
  };
  for (const s of steps) {
    const d = all[s.a % all.length]!;
    const who: Who = s.a % 2 ? 'bo' : 'ada';
    if (s.t === 'toggle') d.on = !d.on;
    else if (s.t === 'meet') {
      const e = all[s.b % all.length]!;
      if (d.on && e.on) w.meet(d, e);
    } else if (s.t === 'name') w.name(who, of(who)[s.b % of(who).length]!, s.c % 2 ? 0 : -1);
    else if (s.t === 'signOut') w.signOut(who, of(who)[s.b % of(who).length]!, s.c % 2 ? 0 : -1);
    else if (s.t === 'hand') w.handOver(who, s.c % 4 ? -1 : 0);
    else if (s.t === 'recover') {
      const on = of(who)[s.b % of(who).length]!;
      w.recover(on, of(who).filter((_, i) => (s.c >> i) & 1));
    } else if (s.t === 'rewind') w.rewind(who);
    else if (!d.on) continue;
    else if (s.t === 'leave') w.leave(d);
    else if (s.t === 'op') w.op(d);
    else if (s.t === 'write') w.write(d);
    else if (s.t === 'end') w.end(d);
    else if (s.t === 'tidy') w.tidy(d);
    else if (s.t === 'save') w.save(d);
    else if (s.t === 'restore') w.restore(d);
    w.auto();
    look();
  }
  w.settleDown();
  look();
  // The reference: the device that keeps Ada's identity now. Never out by her log.
  const ref = w.keepers.ada.at(-1)!.device;
  const v = w.view(ref);
  const r = w.read(ref);
  const said = (d: Device) => JSON.stringify({ ...w.read(d) });
  const inNow = all.filter((d) => !v.isOut(d.key));
  const agree = inNow.filter((d) => said(d) !== said(ref)).map((d) => `${d.name}: ${said(d)} against ${ref.name}: ${said(ref)}`);
  const settled = new Set(r.settled);
  const unplaced = [...ref.held.values()].filter((x) => x.k === 'op' && x.root === r.pin && !settled.has(x.intent)).length;
  const stuck = [...(r.handed ? ['handed on, not taken'] : []), ...(r.vacant ? ['no writer'] : []), ...(v.isOut(r.writer) ? ['the writer is out'] : [])];
  const line = new Set(v.line(r.pin).map((b) => b.id));
  const counts = (id: string) => (['ada', 'bo'] as Who[]).some((p) => v.log(p).some((e) => e.id === id));
  const undone = w.takes.filter((t) => counts(t.hand) && v.log('ada').concat(v.log('bo')).some((e) => e.t === 'take' && e.child === t.child) && !line.has(t.child)).map((t) => t.child);
  const lost = inNow.filter((d) => !w.restored.has(d.key)).flatMap((d) => d.mine.filter((i) => !settled.has(i)).map((i) => `${i} of ${d.name}`));
  const keys = (['ada', 'bo'] as Who[]).flatMap((p) => {
    const key = v.ownKey(p);
    return !key ? [`${p}: none counts`] : key.sealed!.some((k) => v.isOut(k)) ? [`${p}: sealed to a device that is out`] : [];
  });
  return { agree, unplaced, stuck, undone, lost, keys, back, crossed: all.reduce((n, d) => n + d.crossed, 0), recoveries: w.recoveries, handed: w.takes.length, restored: w.restored.size };
}

describe('authority one way, part 1 amended again, on a model with what the first left out', () => {
  it('holds on histories made at random', () => {
    fc.assert(
      fc.property(fc.array(step, { minLength: 4, maxLength: STEPS }), (history) => {
        const o = play(history);
        expect(o.agree, 'devices in that read otherwise').toEqual([]);
        expect(o.unplaced, 'left unplaced').toBe(0);
        expect(o.stuck, 'no way on').toEqual([]);
        expect(o.undone, 'a handover taken, and undone').toEqual([]);
        expect(o.lost, 'made by a device that is in, and not settled').toEqual([]);
        expect(o.keys, 'a person’s own key').toEqual([]);
        expect(o.back, 'a device went back').toBe(0);
      }),
      { seed: SEED, numRuns: RUNS },
    );
  });

  it('names no writer over one that is only away', () => {
    const w = new World();
    const [laptop, phone] = w.devices as [Device, Device];
    w.op(laptop);
    expect(w.write(laptop)).toBe(true);
    // The laptop keeps the identity and is the writer: while its term stands, it names no other.
    expect(w.name('ada', phone)).toBe(false);
    expect(w.end(laptop)).toBe(true);
    expect(w.name('ada', phone)).toBe(true);
    w.settleDown();
    expect(w.read(phone).writer).toBe(phone.key);
    expect(w.read(phone).settled.length).toBe(1);
  });

  it('brings every device forward to one beginning where the writer tidied and was signed out beside it', () => {
    const w = new World();
    const [keeper, laptop, , , , cys] = w.devices as [Device, Device, Device, Device, Device, Device];
    expect(w.end(keeper)).toBe(true);
    expect(w.name('ada', laptop)).toBe(true);
    w.settleDown();
    const first = cys.pin;
    // The laptop begins the log again, and Cy's device goes on under it; the keeper, not having heard, signs the
    // laptop out and names itself.
    expect(w.tidy(laptop)).toBe(true);
    w.meet(laptop, cys);
    const stale = cys.pin;
    expect(stale).not.toBe(first);
    expect(w.signOut('ada', laptop)).toBe(true);
    expect(w.name('ada', keeper)).toBe(true);
    w.settleDown();
    const pins = new Set(w.devices.filter((d) => d !== laptop).map((d) => d.pin));
    expect(pins.size).toBe(1);
    // Forward: Cy's device is at neither the first beginning nor the laptop's, and crossed once.
    expect([first, stale]).not.toContain(cys.pin);
    expect(cys.crossed).toBe(1);
    expect(w.read(cys).writer).toBe(keeper.key);
  });

  it('lets the one who handed a workspace on say nothing of it after, from any beginning of theirs', () => {
    const w = new World();
    const [keeper, , tablet, bos] = w.devices as [Device, Device, Device, Device];
    // Ada's tablet is off from the first. The log is begun again; then Ada hands the workspace to Bo, who takes it.
    tablet.on = false;
    expect(w.tidy(keeper)).toBe(true);
    for (const d of w.devices) if (d.on) w.meet(keeper, d);
    expect(w.handOver('ada')).toBe(true);
    w.meet(keeper, bos);
    w.auto();
    expect(w.read(bos).owner).toBe('bo');
    const bosBeginning = bos.pin;
    // Ada's identity names no writer now, and signing a device out changes nothing of who writes.
    expect(w.name('ada', keeper)).toBe(false);
    w.signOut('ada', w.devices[1]!);
    // The tablet comes back, still under the first beginning: it ends under Bo's, with everyone.
    w.settleDown();
    for (const d of w.devices.filter((x) => x !== w.devices[1])) expect(d.pin, d.name).toBe(bosBeginning);
    expect(w.read(tablet).owner).toBe('bo');
    expect(w.read(tablet).writer).toBe(bos.key);
  });

  it('follows the tidying of a writer put back from a backup of before it, and loses nothing', () => {
    const w = new World();
    const [keeper, , , , , cys] = w.devices as [Device, Device, Device, Device, Device, Device];
    w.op(cys);
    w.meet(cys, keeper);
    expect(w.write(keeper)).toBe(true);
    w.save(keeper);
    expect(w.tidy(keeper)).toBe(true);
    w.meet(keeper, cys);
    const tidied = cys.pin;
    // Put back, the keeper is under the first beginning again and writes on there.
    expect(w.restore(keeper)).toBe(true);
    w.op(keeper);
    expect(w.write(keeper)).toBe(true);
    w.settleDown();
    for (const d of w.devices) expect(d.pin, d.name).toBe(tidied);
    // Cy's, and what the keeper made after it was put back, made again under the tidying.
    expect(w.read(cys).settled.length).toBe(2);
  });

  it('counts no key of a person’s that was sealed to a device put out, where two entries stand at one place in the log', () => {
    const w = new World();
    const [keeper, phone, tablet] = w.devices as [Device, Device, Device];
    // The identity puts the phone out, naming a key sealed to the tablet; put back to before that, it puts the
    // tablet out, naming a key sealed to the phone. Both entries count: both devices are out.
    expect(w.signOut('ada', phone)).toBe(true);
    const first = w.view(keeper).ownKey('ada')!;
    expect(first.sealed).toEqual([keeper.key, tablet.key]);
    w.rewind('ada');
    keeper.held.delete(first.id);
    const kept = first;
    expect(w.signOut('ada', tablet)).toBe(true);
    keeper.held.set(kept.id, kept);
    const v = w.view(keeper);
    expect(v.isOut(phone.key) && v.isOut(tablet.key)).toBe(true);
    // Neither key counts: each was sealed to a device the other entry put out. The identity names one.
    expect(v.ownKey('ada')).toBeNull();
    w.auto();
    expect(w.view(keeper).ownKey('ada')!.sealed).toEqual([keeper.key]);
  });

  it('takes a device’s own word that it is out, and names another writer where it was the writer', () => {
    const w = new World();
    const [keeper, phone, , , , cys] = w.devices as [Device, Device, Device, Device, Device, Device];
    expect(w.end(keeper)).toBe(true);
    expect(w.name('ada', phone)).toBe(true);
    w.settleDown();
    expect(w.read(cys).writer).toBe(phone.key);
    // The phone, a browser say, signs itself out: no entry of the identity's, and it counts as it is heard.
    expect(w.leave(phone)).toBe(true);
    w.op(cys);
    w.settleDown();
    expect(w.view(cys).isOut(phone.key)).toBe(true);
    expect(w.read(cys).writer).toBe(keeper.key);
    expect(w.read(cys).settled.length).toBe(1);
    expect(w.view(cys).ownKey('ada')!.sealed).not.toContain(phone.key);
  });

  it.runIf(!!process.env.KURAA_FUZZ_SURVEY)('counted', () => {
    const histories = fc.sample(fc.array(step, { minLength: 4, maxLength: STEPS }), { seed: SEED + 1, numRuns: RUNS });
    const count = { histories: 0, bad: 0, withHandover: 0, withRecovery: 0, withRestore: 0, crossed: 0 };
    const cases: string[] = [];
    for (const history of histories) {
      const o = play(history);
      count.histories++;
      const bad = o.agree.length || o.unplaced || o.stuck.length || o.undone.length || o.lost.length || o.keys.length || o.back;
      if (bad) {
        count.bad++;
        if (cases.length < 5) cases.push(JSON.stringify({ o, history }));
      }
      if (o.handed) count.withHandover++;
      if (o.recoveries) count.withRecovery++;
      if (o.restored) count.withRestore++;
      if (o.crossed) count.crossed++;
    }
    const text = [`authority model 2: ${JSON.stringify(count)}`, ...cases].join('\n');
    if (process.env.KURAA_FUZZ_OUT) writeFileSync(process.env.KURAA_FUZZ_OUT, `${text}\n`);
    else console.log(text);
  });
});
