// A space's keys, by epoch (0073, step 2): epochs chained, lockboxes for every device of every reader and each reader's
// backup key, passed only among readers' devices, a new epoch before sealing where a box key reads no more, and the
// backup key opening a space again after a recovery. Devices here are keyrings joined by links in this process, each
// message checked as a link checks it (messages.ts).
import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import sodium from 'sodium-universal';
import fc from 'fast-check';
import { makeOp, spaceIdFor, type PolicyEntry, type PolicyOp, firstState } from '../src/peers/policyOps.js';
import type { Policy } from '../src/peers/policy.js';
import type { Identity } from '../src/peers/identity.js';
import type { PeerLink } from '../src/peers/link.js';
import { checkMessage } from '../src/peers/messages.js';
import { SpaceKeyring } from '../src/peers/spaceKeyring.js';
import { lockboxFor, makeEpoch, makeLockbox, MOST_AFTER, openBack, openLockbox, readSpaceKeyRecord, SpaceKeys, XWING_SEAL, type BoxPair, type Lockbox } from '../src/peers/spaceKeys.js';
import { xwingMake } from '../src/signerCore.js';
import { evaluate } from './policyOf.js';

const WS = 'cd'.repeat(16);
const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

const box = (): BoxPair => {
  const publicKey = Buffer.alloc(32);
  const secretKey = Buffer.alloc(32);
  sodium.crypto_box_keypair(publicKey, secretKey);
  return { publicKey, secretKey };
};
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');

/** A person: an identity's ID and key, and a backup key, with its X-Wing half where the backup key named it (0806). */
const person = () => ({ key: crypto.keyPair(), id: crypto.keyPair().publicKey.toString('hex'), backup: box(), backupXwing: xwingMake() as BoxPair | null });
const ada = person();
const bo = person();
const cy = person();
/** The space: Ada's, made with a nonce as every one is (0932); each operation naming it says the nonce again (policyWith). */
const NONCE = '5e'.repeat(16);
const SPACE = spaceIdFor(WS, ada.id, NONCE);

/** The policy: Ada the owner, Bo and Cy members, and ops after. */
function policyWith(...ops: PolicyOp[]): Policy {
  const entries: PolicyEntry[] = [];
  const personOf = (k: string) => [ada, bo, cy].find((p) => hex(p.key) === k)?.id ?? null;
  const ctx = () => ({ workspace: WS, pin: entries[0]?.id ?? null, personOf });
  const add = (op: PolicyOp) => entries.push(makeOp(WS, op, op.t === 'genesis' ? [] : evaluate(entries, ctx()).heads, ada.key));
  add({ t: 'genesis', state: firstState(ada.id) });
  add({ t: 'grant', group: 'workspace', who: bo.id, role: 'member' });
  add({ t: 'grant', group: 'workspace', who: cy.id, role: 'member' });
  for (const op of ops) add(op.t === 'space' ? { ...op, nonce: NONCE } : op);
  return evaluate(entries, ctx());
}

/**
 * A device of a person (none: a server's): its signing key, its box key, its X-Wing key where its identity named one
 * (0755), whether it carries in a sealed workspace, and its keyring.
 */
interface Device {
  withheld: Map<string, Set<string>>;
  of: ReturnType<typeof person> | null;
  signing: { publicKey: Buffer; secretKey: Buffer };
  box: BoxPair;
  xwing: BoxPair | null;
  carries: boolean;
  ring: SpaceKeyring;
  links: FakeLink[];
  /** Devices this one holds back (0670): told nothing until they are shown in. */
  held: Set<string>;
}

/** What every device knows of the workspace: one policy and one set of devices, changed by the test; whether it is sealed. */
const world = { policy: policyWith({ t: 'space', id: SPACE, audience: [ada.id, bo.id] }), devices: [] as Device[], sealed: false, once: new Map<string, string>() };

const sealing = () => {
  const people = new Map<string, { boxes: string[]; xwings: string[]; seals: string[]; backup: string | null; backupXwing: string | null }>();
  const personOfKey = new Map<string, string>();
  const sealOfKey = new Map<string, string>();
  const boxOfKey = new Map<string, string>();
  for (const d of world.devices) {
    if (!d.of) continue;
    personOfKey.set(hex(d.signing), d.of.id);
    boxOfKey.set(hex(d.signing), hex(d.box));
    const e = people.get(d.of.id) ?? { boxes: [], xwings: [], seals: [], backup: hex(d.of.backup), backupXwing: d.of.backupXwing ? hex(d.of.backupXwing) : null };
    e.boxes.push(hex(d.box));
    if (d.xwing) e.xwings.push(hex(d.xwing));
    // To its X-Wing key alone (0871): a device that names none is sealed nothing.
    if (d.xwing) {
      e.seals.push(hex(d.xwing));
      sealOfKey.set(hex(d.signing), hex(d.xwing));
    }
    people.set(d.of.id, e);
  }
  return { people, personOfKey, onceOfKey: world.once, sealOfKey, boxOfKey };
};

/** A link from one device to another, each message checked as a link checks it, and taken by the other in turn. */
class FakeLink {
  accepted = true;
  closed = false;
  constructor(readonly from: Device, readonly to: Device, readonly key = hex(to.signing)) {}
  send(m: unknown) {
    const checked = checkMessage(JSON.parse(JSON.stringify(m)));
    if (!('m' in checked)) throw new Error(`not a message: ${JSON.stringify(checked)}`);
    const back = this.to.links.find((l) => l.to === this.from);
    if (!back) return;
    pending.push(() => this.to.ring.take(back as unknown as PeerLink, checked.m as Parameters<SpaceKeyring['take']>[1]));
  }
}
const pending: (() => Promise<void>)[] = [];
/** Every message delivered, and those they bring about, until none is left. */
async function settle() {
  // A keyring says what it holds without waiting (sayAll): a few moments with none queued before it is settled.
  for (let quiet = 0, i = 0; quiet < 5 && i < 2000; i++) {
    if (pending.length) {
      quiet = 0;
      await pending.shift()!();
    } else {
      quiet++;
      await new Promise((r) => setTimeout(r, 5));
    }
  }
  expect(pending).toEqual([]);
}

function device(of: ReturnType<typeof person> | null, o: { xwing?: boolean; carries?: boolean } = {}): Device {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-space-keys-'));
  dirs.push(dir);
  const d = { of, signing: crypto.keyPair(), box: box(), xwing: o.xwing === false ? null : xwingMake(), carries: !!o.carries, links: [] as FakeLink[], held: new Set<string>(), withheld: new Map<string, Set<string>>() } as unknown as Device;
  const identity = {
    policy: async () => world.policy, sealing: async () => sealing(),
    // Whom this device seals nothing of a space (1039), as its identity keeps them.
    withheldReaders: async () => new Map([...d.withheld].map(([space, people]) => [space, new Set(people)])),
    letRead: async (space: string, people?: string[]) => {
      const left = people ? [...(d.withheld.get(space) ?? [])].filter((p) => !people.includes(p)) : [];
      if (left.length) d.withheld.set(space, new Set(left));
      else d.withheld.delete(space);
      return true;
    },
  } as unknown as Identity;
  d.ring = new SpaceKeyring({
    stateDir: () => dir,
    workspace: () => WS,
    identity,
    personOfDevice: (k) => world.devices.find((x) => hex(x.signing) === k)?.of?.id ?? null,
    links: () => d.links.filter((l) => !d.held.has(l.key)) as unknown as PeerLink[],
    heldBack: (k) => d.held.has(k),
    signingKeyNow: async () => d.signing,
    box: async () => d.box,
    xwing: async () => d.xwing,
    sealed: () => world.sealed,
    sealedSpace: () => world.sealed,
    carries: () => world.sealed && d.carries,
    log: () => undefined,
  });
  world.devices.push(d);
  return d;
}

/** Join two devices both ways, as being let in does: each says what it holds. */
async function join2(a: Device, b: Device) {
  await settle();
  a.links.push(new FakeLink(a, b));
  b.links.push(new FakeLink(b, a));
  await a.ring.say(a.links.at(-1) as unknown as PeerLink);
  await b.ring.say(b.links.at(-1) as unknown as PeerLink);
  await settle();
}

describe('a space’s keys', () => {
  it('chain: a later epoch opens the one before; a key is its epoch’s, or nothing', () => {
    const signer = crypto.keyPair();
    const first = makeEpoch(WS, SPACE, signer, []);
    const second = makeEpoch(WS, SPACE, signer, [{ id: first.epoch.id, key: first.key }]);
    expect(openBack(second.epoch, second.key, first.epoch.id)).toEqual(first.key);
    expect(openBack(second.epoch, first.key, first.epoch.id)).toBeNull();
    expect(readSpaceKeyRecord(JSON.parse(JSON.stringify(second.epoch)))).toEqual(second.epoch);
    // Signed: changed, it is no record.
    expect(readSpaceKeyRecord({ ...second.epoch, after: [] , back: [] })).toBeNull();
    // A lockbox opens only for its X-Wing key, and only to its epoch's key: one naming another epoch gives nothing.
    const x = xwingMake();
    const l = makeLockbox(WS, SPACE, first.epoch.id, first.key, hex(x), signer);
    expect(openLockbox(l, x)).toEqual(first.key);
    expect(openLockbox(l, xwingMake())).toBeNull();
    const lie = makeLockbox(WS, SPACE, first.epoch.id, second.key, hex(x), signer);
    expect(openLockbox(lie, x)).toBeNull();
    // None is made for a box key (0871).
    expect(() => makeLockbox(WS, SPACE, first.epoch.id, first.key, hex(box()), signer)).toThrow(/box key/);
    expect(first.key).toBe(first.epoch.id);
  });

  it('are no one’s to seal under but a reader’s: an epoch made by anyone else is no head', () => {
    const reader = crypto.keyPair();
    const stranger = crypto.keyPair();
    const first = makeEpoch(WS, SPACE, reader, []);
    const theirs = makeEpoch(WS, SPACE, stranger, [{ id: first.epoch.id, key: first.key }]);
    const keys = new SpaceKeys([first.epoch, theirs.epoch], (k) => k === hex(reader));
    expect(keys.heads().map((h) => h.id)).toEqual([first.epoch.id]);
  });

  it('are sealed for every device of every reader and each reader’s backup key, passed among readers’ devices alone', async () => {
    world.devices = [];
    world.sealed = false;
    world.policy = policyWith({ t: 'space', id: SPACE, audience: [ada.id, bo.id] });
    const laptop = device(ada);
    const phone = device(ada);
    const bos = device(bo);
    const cys = device(cy);
    await join2(laptop, phone);
    await join2(laptop, bos);
    await join2(laptop, cys);

    const made = await laptop.ring.prepare(SPACE);
    expect(made).not.toBeNull();
    await settle();
    const lockboxes = (await laptop.ring.records(SPACE)).filter((r) => r.kind === 'lockbox');
    expect(new Set(lockboxes.map((l) => l.for))).toEqual(new Set([laptop.xwing!, phone.xwing!, bos.xwing!, ada.backupXwing!, bo.backupXwing!].map((k) => lockboxFor(hex(k)))));
    // Ada's phone and Bo's device hold them and open the key; Cy, who does not read the space, was sent nothing.
    expect(await phone.ring.open(SPACE, made!.epoch)).toEqual(made!.key);
    expect(await bos.ring.open(SPACE, made!.epoch)).toEqual(made!.key);
    expect(await cys.ring.records()).toEqual([]);
    // Asked again, by another reader: the same epoch, nothing more made.
    const before = (await bos.ring.records()).length;
    expect(await bos.ring.prepare(SPACE)).toEqual(made);
    expect((await bos.ring.records()).length).toBe(before);
    // Cy's device makes none: Cy does not read it. Nor is anything taken from it of the space.
    expect(await cys.ring.prepare(SPACE)).toBeNull();
    const held = (await laptop.ring.records()).length;
    const theirs = makeEpoch(WS, SPACE, cys.signing, [{ id: made!.epoch, key: made!.key }]);
    const fromCy = laptop.links.find((l) => l.to === cys)!;
    await laptop.ring.take(fromCy as unknown as PeerLink, { type: 'space-keys', records: [theirs.epoch] });
    expect((await laptop.ring.records()).length).toBe(held);
  });

  it('give a device held back nothing (0670): no lockbox said or answered, until it is shown in', async () => {
    world.devices = [];
    world.sealed = true;
    world.policy = policyWith({ t: 'space', id: SPACE, audience: [ada.id, bo.id] });
    const phone = device(ada);
    const bos = device(bo);
    // Bo's device let Ada's phone in by a link it did not make: held back there.
    phone.held.add(hex(bos.signing));
    await join2(phone, bos);
    const made = await phone.ring.prepare(SPACE);
    expect(made).not.toBeNull();
    await settle();
    expect(await bos.ring.open(SPACE, made!.epoch)).toBeNull();
    // Bo's device says what it holds: answered nothing.
    await bos.ring.say(bos.links[0] as unknown as PeerLink);
    await settle();
    expect(await bos.ring.open(SPACE, made!.epoch)).toBeNull();
    // Shown in: what the phone holds is said, and Bo's device opens the key.
    phone.held.clear();
    await phone.ring.say(phone.links[0] as unknown as PeerLink);
    await settle();
    expect(await bos.ring.open(SPACE, made!.epoch)).toEqual(made!.key);
  });

  it('make a new epoch before sealing once a reader is gone, which opens those before it, and not for them', async () => {
    world.devices = [];
    world.policy = policyWith({ t: 'space', id: SPACE, audience: [ada.id, bo.id] });
    const laptop = device(ada);
    const bos = device(bo);
    await join2(laptop, bos);
    const first = (await laptop.ring.prepare(SPACE))!;
    await settle();
    expect(await bos.ring.open(SPACE, first.epoch)).toEqual(first.key);

    world.policy = policyWith({ t: 'space', id: SPACE, audience: [ada.id] });
    const second = (await laptop.ring.prepare(SPACE))!;
    await settle();
    expect(second.epoch).not.toBe(first.epoch);
    // Bo's device was sent nothing of it (Bo no longer reads), and could open nothing of it if it had been.
    expect((await bos.ring.records()).some((r) => r.kind === 'epoch' && r.id === second.epoch)).toBe(false);
    const all = await laptop.ring.records(SPACE);
    expect(all.filter((r) => r.kind === 'lockbox' && r.epoch === second.epoch).map((r) => r.kind === 'lockbox' && r.for)).not.toContain(lockboxFor(hex(bos.xwing!)));
    // A device of Ada's that never had the first epoch's key opens it through the second.
    const fresh = device(ada);
    world.policy = policyWith({ t: 'space', id: SPACE, audience: [ada.id] });
    await join2(laptop, fresh);
    expect(await fresh.ring.open(SPACE, second.epoch)).toBeNull();
    await laptop.ring.prepare(SPACE);
    await settle();
    expect(await fresh.ring.open(SPACE, second.epoch)).toEqual(second.key);
    expect(await fresh.ring.open(SPACE, first.epoch)).toEqual(first.key);
  });

  it('made by two readers at once: both count, and the next follows both', async () => {
    world.devices = [];
    world.policy = policyWith({ t: 'space', id: SPACE, audience: [ada.id, bo.id] });
    const laptop = device(ada);
    const bos = device(bo);
    const a = (await laptop.ring.prepare(SPACE))!;
    const b = (await bos.ring.prepare(SPACE))!;
    expect(a.epoch).not.toBe(b.epoch);
    await join2(laptop, bos);
    // Both open here, so the next sealing follows both.
    const next = (await laptop.ring.prepare(SPACE))!;
    await settle();
    expect(next.epoch).not.toBe(a.epoch);
    expect(next.epoch).not.toBe(b.epoch);
    expect(await bos.ring.open(SPACE, next.epoch)).toEqual(next.key);
    expect(await bos.ring.prepare(SPACE)).toEqual(next);
  });

  it('made by the dozen by one reader’s device: each next epoch follows as many as one may, and is read by all (0792, A3)', async () => {
    world.devices = [];
    world.sealed = false;
    world.policy = policyWith({ t: 'space', id: SPACE, audience: [ada.id, bo.id] });
    const laptop = device(ada);
    const bos = device(bo);
    await join2(laptop, bos);
    // Bo's device, at fault, makes forty epochs at once, each sealed for Ada's laptop: all heads, as Bo reads.
    const flood = Array.from({ length: MOST_AFTER + 8 }, () => makeEpoch(WS, SPACE, bos.signing, []));
    const fromBo = laptop.links.find((l) => l.to === bos)!;
    const records = flood.flatMap(({ epoch, key }) => [epoch, makeLockbox(WS, SPACE, epoch.id, key, hex(laptop.xwing!), bos.signing)]);
    await laptop.ring.take(fromBo as unknown as PeerLink, { type: 'space-keys', records: JSON.parse(JSON.stringify(records)) });
    // The next follows as many as a record may: one Bo's device, and this one read again, takes; the one after, the rest.
    const first = (await laptop.ring.prepare(SPACE))!;
    await settle();
    const made = (await laptop.ring.records(SPACE)).find((r) => r.kind === 'epoch' && r.id === first.epoch)!;
    expect(made.kind === 'epoch' && made.after.length).toBe(MOST_AFTER);
    expect(readSpaceKeyRecord(JSON.parse(JSON.stringify(made)))).not.toBeNull();
    expect(await bos.ring.open(SPACE, first.epoch)).toEqual(first.key);
    // Sealed on until there is one head again: a few epochs, each read by Bo's device.
    let next = first;
    for (let i = 0; i < 4; i++) next = (await laptop.ring.prepare(SPACE))!;
    await settle();
    expect(await laptop.ring.prepare(SPACE)).toEqual(next);
    expect(await bos.ring.open(SPACE, next.epoch)).toEqual(next.key);
    for (const { epoch } of flood) expect(await laptop.ring.open(SPACE, epoch.id)).not.toBeNull();
  });

  it('open again after a recovery, by the backup key, for a device that had none of them', async () => {
    world.devices = [];
    world.policy = policyWith({ t: 'space', id: SPACE, audience: [ada.id, bo.id] });
    const lost = device(ada);
    const bos = device(bo);
    await join2(lost, bos);
    const made = (await lost.ring.prepare(SPACE))!;
    await settle();
    // Every device of Ada's lost: a new one, with records from Bo's, and no lockbox of its own.
    world.devices = world.devices.filter((d) => d !== lost);
    bos.links = [];
    const anew = device(ada);
    await join2(bos, anew);
    expect(await anew.ring.open(SPACE, made.epoch)).toBeNull();
    expect(await anew.ring.prepare(SPACE)).toBeNull();
    // Ada's recovery key in hand: its backup key opens the space, and the new device is sealed for from then on.
    expect(await anew.ring.recover([ada.backup, ada.backupXwing!])).toBe(1);
    expect(await anew.ring.open(SPACE, made.epoch)).toEqual(made.key);
    await settle();
    // Not a new epoch: the old one's lockboxes are all for those who still read (the lost device's box key, no more,
    // is not; so the next sealing makes one).
    const next = (await anew.ring.prepare(SPACE))!;
    expect(next.epoch).not.toBe(made.epoch);
    await settle();
    expect(await bos.ring.open(SPACE, next.epoch)).toEqual(next.key);
  });

  it('are sealed xwing-2 to a device whose X-Wing key its identity named, and nothing to one with none (0755, 0871)', async () => {
    world.devices = [];
    world.sealed = false;
    world.policy = policyWith({ t: 'space', id: SPACE, audience: [ada.id, bo.id] });
    const laptop = device(ada);
    const bos = device(bo, { xwing: false });
    await join2(laptop, bos);
    const made = (await laptop.ring.prepare(SPACE))!;
    await settle();
    const lockboxes = (await laptop.ring.records(SPACE)).filter((r): r is Lockbox => r.kind === 'lockbox');
    const forLaptop = lockboxes.find((l) => l.for === lockboxFor(hex(laptop.xwing!)))!;
    expect(forLaptop.seal).toBe(XWING_SEAL);
    expect(forLaptop.for).toMatch(/^[0-9a-f]{64}$/);
    // None to a box key, the laptop's or Bo's: Bo's device, with no X-Wing key named, is sealed nothing.
    expect(lockboxes.every((l) => l.seal === XWING_SEAL)).toBe(true);
    expect(lockboxes.some((l) => l.for === hex(bos.box) || l.for === hex(laptop.box))).toBe(false);
    expect(openLockbox(forLaptop, laptop.xwing!)).toEqual(made.key);
    expect(openLockbox(forLaptop, laptop.box)).toBeNull();
    expect(await bos.ring.open(SPACE, made.epoch)).toBeNull();
    // Its X-Wing key named later: sealed to it, xwing-2.
    bos.xwing = xwingMake();
    const next = (await laptop.ring.prepare(SPACE))!;
    await settle();
    const forBo = (await bos.ring.records(SPACE)).find((r): r is Lockbox => r.kind === 'lockbox' && r.epoch === next.epoch && r.for === lockboxFor(hex(bos.xwing!)));
    expect(forBo?.seal).toBe(XWING_SEAL);
    expect(await bos.ring.open(SPACE, next.epoch)).toEqual(next.key);
  });

  it('kept by carriers in a sealed workspace: epochs and xwing-2 lockboxes, never X25519 ones, given back to a reader who missed them (0755)', async () => {
    world.devices = [];
    world.sealed = true;
    world.policy = policyWith({ t: 'space', id: SPACE, audience: [ada.id, bo.id] });
    const laptop = device(ada, { xwing: true });
    const bos = device(bo, { xwing: true });
    const bosOld = device(bo, { xwing: false });
    const cys = device(cy, { carries: true });
    const server = device(null, { carries: true });
    const phone = device(cy);
    await join2(laptop, cys);
    await join2(laptop, server);
    await join2(laptop, phone);
    const made = (await laptop.ring.prepare(SPACE))!;
    await settle();
    // Cy's computer and the server, which do not read the space, carry it: its epoch and its xwing-2 lockboxes alone.
    for (const carrier of [cys, server]) {
      const held = await carrier.ring.records(SPACE);
      expect(held.some((r) => r.kind === 'epoch' && r.id === made.epoch)).toBe(true);
      const lockboxes = held.filter((r): r is Lockbox => r.kind === 'lockbox');
      expect(lockboxes.length).toBeGreaterThan(0);
      expect(lockboxes.every((l) => l.seal === XWING_SEAL)).toBe(true);
      expect(await carrier.ring.open(SPACE, made.epoch)).toBeNull();
    }
    // Cy's phone, which carries nothing, kept nothing.
    expect(await phone.ring.records()).toEqual([]);
    // Bo's device, which never met Ada's, takes its key from the server; Bo's old one, with no X-Wing key named, does not.
    await join2(bos, server);
    expect(await bos.ring.open(SPACE, made.epoch)).toEqual(made.key);
    await join2(bosOld, server);
    expect(await bosOld.ring.open(SPACE, made.epoch)).toBeNull();
    // A carrier keeps only what a reader's key made: an epoch by Cy's is not carried on.
    const theirs = makeEpoch(WS, SPACE, cys.signing, [{ id: made.epoch, key: made.key }]);
    const fromCy = server.links.find((l) => l.to === laptop) ?? laptop.links.find((l) => l.to === server)!;
    await server.ring.take(fromCy as unknown as PeerLink, { type: 'space-keys', records: [theirs.epoch] });
    expect((await server.ring.records(SPACE)).some((r) => r.kind === 'epoch' && r.id === theirs.epoch.id)).toBe(false);
  });

  it('sealed to a reader’s X-Wing key named after them, which carriers give a reader who was away (0777, 0871)', async () => {
    world.devices = [];
    world.sealed = true;
    world.policy = policyWith({ t: 'space', id: SPACE, audience: [ada.id, bo.id] });
    const laptop = device(ada);
    const bos = device(bo, { xwing: false });
    const server = device(null, { carries: true });
    await join2(laptop, server);
    // Sealed while Bo's device has no X-Wing key named: nothing for it.
    const made = (await laptop.ring.prepare(SPACE))!;
    await settle();
    expect(await laptop.ring.sealToNamed()).toBe(0);
    // Named while his device is away: where Bo reads the space no more, nothing is sealed to it.
    bos.xwing = xwingMake();
    world.policy = policyWith({ t: 'space', id: SPACE, audience: [ada.id] });
    expect(await laptop.ring.sealToNamed()).toBe(0);
    // Where he reads it, the latest epoch is sealed to it as the members change, with nothing written (0871), and carried.
    world.policy = policyWith({ t: 'space', id: SPACE, audience: [ada.id, bo.id] });
    expect(await laptop.ring.sealToNamed()).toBe(1);
    await settle();
    const forBo = (await server.ring.records(SPACE)).find((r): r is Lockbox => r.kind === 'lockbox' && r.epoch === made.epoch && r.for === lockboxFor(hex(bos.xwing!)));
    expect(forBo?.seal).toBe(XWING_SEAL);
    // Bo's device, back, meets the server alone: its key is there.
    await join2(bos, server);
    expect(await bos.ring.open(SPACE, made.epoch)).toEqual(made.key);
    // Done once: nothing more to seal.
    expect(await laptop.ring.sealToNamed()).toBe(0);
  });

  it('open after a recovery that let go of every device that read them, from what a carrier kept of what they made (0806)', async () => {
    world.devices = [];
    world.sealed = true;
    world.policy = policyWith({ t: 'space', id: SPACE, audience: [ada.id] });
    const laptop = device(ada, { xwing: true });
    const server = device(null, { carries: true });
    await join2(laptop, server);
    const was = ada.backupXwing;
    ada.backupXwing = xwingMake();
    try {
      // Ada alone reads the space: its epoch and lockboxes made by her laptop, carried by the server.
      const made = (await laptop.ring.prepare(SPACE))!;
      await settle();
      // Her laptop lost, and let go of in her recovery: its key no one's now.
      world.devices = world.devices.filter((d) => d !== laptop);
      laptop.links = [];
      server.links = [];
      // Known only as no one's: what it made is not taken from the server, and nothing opens.
      const before = device(ada);
      await join2(before, server);
      expect(await before.ring.records(SPACE)).toEqual([]);
      expect(await before.ring.recover([ada.backup, ada.backupXwing])).toBe(0);
      // Known as once hers (who.ts, cut): taken as hers then, and her recovery key opens the space.
      world.devices = world.devices.filter((d) => d !== before);
      server.links = [];
      world.once.set(hex(laptop.signing), ada.id);
      const anew = device(ada);
      await join2(anew, server);
      expect(await anew.ring.recover([ada.backup, ada.backupXwing])).toBe(1);
      expect(await anew.ring.open(SPACE, made.epoch)).toEqual(made.key);
      // Not a head to seal under, its maker no reader now: the next sealing follows it with a new epoch.
      const next = (await anew.ring.prepare(SPACE))!;
      expect(next.epoch).not.toBe(made.epoch);
      expect(await anew.ring.open(SPACE, next.epoch)).toEqual(next.key);
    } finally {
      ada.backupXwing = was;
      world.once.clear();
    }
  });

  it('sealed for a reader’s backup key to its X-Wing half once named, which carriers keep and a recovery with nothing else opens (0806)', async () => {
    world.devices = [];
    world.sealed = true;
    world.policy = policyWith({ t: 'space', id: SPACE, audience: [ada.id, bo.id] });
    const laptop = device(ada, { xwing: true });
    const bos = device(bo, { xwing: true });
    const server = device(null, { carries: true });
    await join2(laptop, server);
    await join2(laptop, bos);
    // Sealed before Ada's backup key named its X-Wing half: nothing for her backup key (0871).
    const was = ada.backupXwing;
    ada.backupXwing = null;
    const first = (await laptop.ring.prepare(SPACE))!;
    await settle();
    const forFirst = (await server.ring.records(SPACE)).filter((r): r is Lockbox => r.kind === 'lockbox' && r.epoch === first.epoch).map((l) => l.for);
    expect(new Set(forFirst)).toEqual(new Set([laptop.xwing!, bos.xwing!, bo.backupXwing!].map((k) => lockboxFor(hex(k)))));
    ada.backupXwing = xwingMake();
    try {
      // Named: the next sealing is sealed to its X-Wing half too, and carried.
      const made = (await laptop.ring.prepare(SPACE))!;
      await settle();
      const carried = (await server.ring.records(SPACE)).find((r): r is Lockbox => r.kind === 'lockbox' && r.epoch === made.epoch && r.for === lockboxFor(hex(ada.backupXwing!)));
      expect(carried?.seal).toBe(XWING_SEAL);
      expect((await laptop.ring.prepare(SPACE))!.epoch).toBe(made.epoch);
      // Every device of Ada's lost (its key still hers: a carrier's records are taken as a reader's key made them): a new
      // one meets the server alone. Her backup key alone opens nothing there (its lockbox stayed with the readers); with
      // its X-Wing half, made from the same recovery key, the space opens.
      server.links = [];
      bos.links = [];
      laptop.links = [];
      const anew = device(ada);
      await join2(anew, server);
      expect(await anew.ring.open(SPACE, made.epoch)).toBeNull();
      expect(await anew.ring.recover([ada.backup])).toBe(0);
      expect(await anew.ring.recover([ada.backup, ada.backupXwing])).toBe(1);
      expect(await anew.ring.open(SPACE, made.epoch)).toEqual(made.key);
      // The lost laptop let go of: an epoch made since is sealed for her backup to its X-Wing half alone.
      world.devices = world.devices.filter((d) => d !== laptop);
      const next = (await anew.ring.prepare(SPACE))!;
      expect(next.epoch).not.toBe(made.epoch);
      const forNext = (await anew.ring.records(SPACE)).filter((r): r is Lockbox => r.kind === 'lockbox' && r.epoch === next.epoch);
      expect(forNext.some((l) => l.for === lockboxFor(hex(ada.backupXwing!)))).toBe(true);
      expect(forNext.some((l) => l.for === hex(ada.backup))).toBe(false);
    } finally {
      ada.backupXwing = was;
    }
  });
});

// Readers come and go at random while devices seal and meet (0792, A3): whatever happens, no epoch a device seals under
// once someone stops reading opens with any key of theirs, from every record anyone holds, unless they read again after;
// and once every device has met, an epoch sealed under opens on every reader's device, and on no one else's.
describe('a reader a beginning of the log named, that a device did not know to read the space (1039)', () => {
  const sealedTo = async (d: Device, epoch: string) => new Set((await d.ring.records(SPACE)).flatMap((r) => (r.kind === 'lockbox' && r.epoch === epoch ? [r.for] : [])));

  it('is sealed nothing by that device, the latest key nor a new one, until a reader it knew has sealed them the latest', async () => {
    world.devices = [];
    world.sealed = false;
    world.policy = policyWith({ t: 'space', id: SPACE, audience: [ada.id, bo.id] });
    const laptop = device(ada);
    const bos = device(bo);
    await join2(laptop, bos);
    const first = (await laptop.ring.prepare(SPACE))!;
    await settle();
    // The policy now says Cy reads it, agreed to; and Cy's device is in.
    world.policy = policyWith({ t: 'space', id: SPACE, audience: [ada.id, bo.id, cy.id] });
    const cys = device(cy);
    const cyBox = lockboxFor(hex(cys.xwing!));
    await join2(laptop, cys);
    await join2(bos, cys);
    // As it stood: a device seals the latest key, under which all so far was written, to whoever the policy names.
    expect(await bos.ring.sealToNamed()).toBeGreaterThan(0);
    expect((await sealedTo(bos, first.epoch)).has(cyBox)).toBe(true);
    // The laptop did not know Cy to read it (it went on under a beginning that named him): it seals him nothing,
    // as the members change or as it next seals, and makes no new key for that (he reads it, to the policy).
    world.devices = [];
    const laptop2 = device(ada);
    const bos2 = device(bo);
    await join2(laptop2, bos2);
    world.policy = policyWith({ t: 'space', id: SPACE, audience: [ada.id, bo.id] });
    const began = (await laptop2.ring.prepare(SPACE))!;
    await settle();
    world.policy = policyWith({ t: 'space', id: SPACE, audience: [ada.id, bo.id, cy.id] });
    const cys2 = device(cy);
    const cyBox2 = lockboxFor(hex(cys2.xwing!));
    await join2(laptop2, cys2);
    for (const d of [laptop2, bos2]) d.withheld.set(SPACE, new Set([cy.id]));
    expect(await laptop2.ring.sealToNamed()).toBe(0);
    expect((await laptop2.ring.prepare(SPACE))!.epoch).toBe(began.epoch);
    await settle();
    expect((await sealedTo(laptop2, began.epoch)).has(cyBox2)).toBe(false);
    expect(await cys2.ring.open(SPACE, began.epoch)).toBeNull();
    // A lockbox Cy's own device makes for itself shows nothing: his are his own.
    await cys2.ring.sealToNamed();
    await settle();
    expect(laptop2.withheld.get(SPACE)?.has(cy.id)).toBe(true);
    // Bo's person agrees on his device (Identity.agree: withheld from no longer there), and it seals Cy the latest key.
    bos2.withheld.delete(SPACE);
    expect(await bos2.ring.sealToNamed()).toBeGreaterThan(0);
    await settle();
    expect(await cys2.ring.open(SPACE, began.epoch)).toEqual(began.key);
    // The laptop holds that lockbox, made by a reader it knew: Cy is withheld from no longer there either.
    await laptop2.ring.sealToNamed();
    expect(laptop2.withheld.has(SPACE)).toBe(false);
  });
});

describe('a space’s keys, as readers come and go (properties)', () => {
  const RUNS = Number(process.env.KURAA_FUZZ_RUNS ?? 25);
  const SEED = Number(process.env.KURAA_FUZZ_SEED ?? 792);
  type Step = { t: 'prepare'; d: number } | { t: 'readers'; bo: boolean; cy: boolean } | { t: 'meet'; a: number; b: number } | { t: 'settle' };
  const step: fc.Arbitrary<Step> = fc.oneof(
    { arbitrary: fc.record({ t: fc.constant('prepare' as const), d: fc.nat({ max: 3 }) }), weight: 4 },
    { arbitrary: fc.record({ t: fc.constant('readers' as const), bo: fc.boolean(), cy: fc.boolean() }), weight: 2 },
    { arbitrary: fc.record({ t: fc.constant('meet' as const), a: fc.nat({ max: 3 }), b: fc.nat({ max: 3 }) }), weight: 2 },
    { arbitrary: fc.record({ t: fc.constant('settle' as const) }), weight: 1 },
  );

  it('never seal for someone who stopped reading, and open for every reader once all have met', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(step, { minLength: 1, maxLength: 14 }), async (steps) => {
        world.devices = [];
        world.sealed = false;
        pending.length = 0;
        const readersOf = (withBo: boolean, withCy: boolean) => [ada, ...(withBo ? [bo] : []), ...(withCy ? [cy] : [])];
        let readers = readersOf(true, false);
        world.policy = policyWith({ t: 'space', id: SPACE, audience: readers.map((p) => p.id) });
        // Ada's laptop and phone, Bo's device and Cy's.
        const devices = [device(ada), device(ada), device(bo), device(cy)];
        const met = new Set<string>();
        const meet = async (a: number, b: number) => {
          const pair = `${Math.min(a, b)}-${Math.max(a, b)}`;
          if (a === b || met.has(pair)) return;
          met.add(pair);
          await join2(devices[a]!, devices[b]!);
        };
        /** Each epoch sealed under, the step it was, and who read the space then. */
        const sealedUnder: { epoch: string; at: number; readers: Set<string> }[] = [];
        /** Who read the space after each step. */
        const history: Set<string>[] = [];
        for (const [i, s] of steps.entries()) {
          if (s.t === 'prepare') {
            const r = await devices[s.d]!.ring.prepare(SPACE);
            if (r) sealedUnder.push({ epoch: r.epoch, at: i, readers: new Set(readers.map((p) => p.id)) });
          } else if (s.t === 'readers') {
            readers = readersOf(s.bo, s.cy);
            world.policy = policyWith({ t: 'space', id: SPACE, audience: readers.map((p) => p.id) });
          } else if (s.t === 'meet') await meet(s.a, s.b);
          else await settle();
          history.push(new Set(readers.map((p) => p.id)));
        }
        await settle();
        const opens = async (epoch: string, p: typeof bo) => {
          const all = (await Promise.all(devices.map((d) => d.ring.records(SPACE)))).flat();
          return new SpaceKeys(all, () => true).keyOf(epoch, [...devices.filter((d) => d.of === p).flatMap((d) => [d.box, ...(d.xwing ? [d.xwing] : [])]), p.backup, ...(p.backupXwing ? [p.backupXwing] : [])]);
        };

        // Never: from every record any device holds, by any key of someone who did not read as an epoch was sealed
        // under, and has not read since.
        for (const { epoch, at, readers: then } of sealedUnder) {
          for (const p of [bo, cy]) {
            if (then.has(p.id) || history.slice(at).some((h) => h.has(p.id))) continue;
            expect(await opens(epoch, p), `${p === bo ? 'Bo' : 'Cy'} opens ${epoch.slice(0, 8)}…`).toBeNull();
          }
        }

        // Once all have met: Ada's laptop seals, every reader's device opens it, and no one else.
        for (let a = 0; a < devices.length; a++) for (let b = a + 1; b < devices.length; b++) await meet(a, b);
        await settle();
        const ids = new Set(readers.map((p) => p.id));
        const last = await devices[0]!.ring.prepare(SPACE);
        expect(last).not.toBeNull();
        await settle();
        for (const d of devices) {
          if (ids.has(d.of!.id)) expect(await d.ring.open(SPACE, last!.epoch), 'a reader’s device opens the latest').toEqual(last!.key);
          else expect(await opens(last!.epoch, d.of!)).toBeNull();
        }
        // Asked again, by any reader's device: the same epoch.
        for (const d of devices.filter((x) => ids.has(x.of!.id))) expect((await d.ring.prepare(SPACE))?.epoch).toBe(last!.epoch);
      }),
      { numRuns: RUNS, seed: SEED },
    );
  }, 300_000);
});
