// A space's keys, by epoch (0073, step 2): epochs chained, lockboxes for every device of every reader and each reader's
// backup key, passed only among readers' devices, a new epoch before sealing where a box key reads no more, and the
// backup key opening a space again after a recovery. Devices here are keyrings joined by links in this process, each
// message checked as a link checks it (messages.ts).
import { afterEach, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import sodium from 'sodium-universal';
import fc from 'fast-check';
import { STATE_FOLDERS } from '../src/base/stateFolder.js';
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

/** A person: an identity's ID and key, their own sealing key where their identity named one (1041), and a backup key with its X-Wing half. */
const person = () => ({ key: crypto.keyPair(), id: crypto.keyPair().publicKey.toString('hex'), own: xwingMake() as BoxPair | null, backup: box(), backupXwing: xwingMake() as BoxPair | null });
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
  /** Its person's own keys as it has them (1041): the one named, unless it waits for it; and those of before. */
  owns: BoxPair[] | null;
  ring: SpaceKeyring;
  /** Another keyring on the same state (restarted). */
  again: () => SpaceKeyring;
  links: FakeLink[];
  /** Whether it reads itself as out and listens (nodeMembership.ts, listenOut): no device told anything until it is in again. */
  listeningOut: boolean;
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
    // To the person's own key alone (1041): one whose identity named none is sealed nothing.
    if (d.of.own && !e.seals.includes(hex(d.of.own))) e.seals.push(hex(d.of.own));
    if (d.xwing) sealOfKey.set(hex(d.signing), hex(d.xwing));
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

function device(of: ReturnType<typeof person> | null, o: { xwing?: boolean; carries?: boolean; owns?: BoxPair[] } = {}): Device {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-space-keys-'));
  dirs.push(dir);
  for (const f of STATE_FOLDERS) mkdirSync(join(dir, f));
  const d = { of, signing: crypto.keyPair(), box: box(), xwing: o.xwing === false ? null : xwingMake(), carries: !!o.carries, owns: o.owns ?? null, links: [] as FakeLink[], listeningOut: false, withheld: new Map<string, Set<string>>() } as unknown as Device;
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
  d.again = () => new SpaceKeyring({
    stateDir: () => dir,
    workspace: () => WS,
    identity,
    personOfDevice: (k) => world.devices.find((x) => hex(x.signing) === k)?.of?.id ?? null,
    links: () => (d.listeningOut ? [] : d.links) as unknown as PeerLink[],
    listeningOut: () => d.listeningOut,
    signingKeyNow: async () => d.signing,
    box: async () => d.box,
    xwing: async () => d.xwing,
    personKeys: async () => d.owns ?? (d.of?.own ? [d.of.own] : []),
    sealed: () => world.sealed,
    sealedSpace: () => world.sealed,
    carries: () => world.sealed && d.carries,
    log: () => undefined,
  });
  d.ring = d.again();
  world.devices.push(d);
  return d;
}

/** A device's app started again: a keyring reading what the one before wrote, nothing opened in memory. */
const restarted = (d: Device): SpaceKeyring => (d.ring = d.again());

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

  it('are sealed once for each reader, to the person’s own key (1041), passed among readers’ devices alone', async () => {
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
    expect(new Set(lockboxes.map((l) => l.for))).toEqual(new Set([ada.own!, bo.own!].map((k) => lockboxFor(hex(k)))));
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

  it('give no device anything while listening as out: no lockbox said or answered, until it is in again', async () => {
    world.devices = [];
    world.sealed = true;
    world.policy = policyWith({ t: 'space', id: SPACE, audience: [ada.id, bo.id] });
    const phone = device(ada);
    const bos = device(bo);
    // Ada's phone reads itself as out, and listens.
    phone.listeningOut = true;
    await join2(phone, bos);
    const made = await phone.ring.prepare(SPACE);
    expect(made).not.toBeNull();
    await settle();
    expect(await bos.ring.open(SPACE, made!.epoch)).toBeNull();
    // Bo's device says what it holds: answered nothing.
    await bos.ring.say(bos.links[0] as unknown as PeerLink);
    await settle();
    expect(await bos.ring.open(SPACE, made!.epoch)).toBeNull();
    // In again: what the phone holds is said, and Bo's device opens the key.
    phone.listeningOut = false;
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
    expect(all.filter((r) => r.kind === 'lockbox' && r.epoch === second.epoch).map((r) => r.kind === 'lockbox' && r.for)).toEqual([lockboxFor(hex(ada.own!))]);
    // A device new to Ada opens it at once, with her own key, nothing sealed for it (1041); and the first through the second.
    const fresh = device(ada);
    world.policy = policyWith({ t: 'space', id: SPACE, audience: [ada.id] });
    const held = (await laptop.ring.records(SPACE)).length;
    await join2(laptop, fresh);
    expect((await laptop.ring.records(SPACE)).length).toBe(held);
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

  it('open again after a recovery, by the person’s key of before, for a device that had none of them (1041)', async () => {
    world.devices = [];
    world.policy = policyWith({ t: 'space', id: SPACE, audience: [ada.id, bo.id] });
    const lost = device(ada);
    const bos = device(bo);
    await join2(lost, bos);
    const made = (await lost.ring.prepare(SPACE))!;
    await settle();
    // Every device of Ada's lost: a new one, with records from Bo's, and no key of hers yet.
    world.devices = world.devices.filter((d) => d !== lost);
    bos.links = [];
    const anew = device(ada, { owns: [] });
    await join2(bos, anew);
    expect(await anew.ring.open(SPACE, made.epoch)).toBeNull();
    expect(await anew.ring.prepare(SPACE)).toBeNull();
    // Her recovery opens the key she had with her backup key (self.ts), and names a new one.
    const was = ada.own!;
    ada.own = xwingMake();
    try {
      anew.owns = [ada.own, was];
      expect(await anew.ring.open(SPACE, made.epoch)).toEqual(made.key);
      // The key of before reads no more: the next sealing makes a new epoch, sealed to the new one.
      const next = (await anew.ring.prepare(SPACE))!;
      expect(next.epoch).not.toBe(made.epoch);
      await settle();
      expect(await bos.ring.open(SPACE, next.epoch)).toEqual(next.key);
      const forNext = (await bos.ring.records(SPACE)).filter((r): r is Lockbox => r.kind === 'lockbox' && r.epoch === next.epoch).map((l) => l.for);
      expect(new Set(forNext)).toEqual(new Set([ada.own, bo.own!].map((k) => lockboxFor(hex(k)))));
    } finally {
      ada.own = was;
    }
  });

  it('are sealed xwing-2 to a person’s own key, and nothing to someone whose identity named none; a device’s own key still opens what was sealed to it (1041, 2a)', async () => {
    world.devices = [];
    world.sealed = false;
    world.policy = policyWith({ t: 'space', id: SPACE, audience: [ada.id, bo.id] });
    const was = bo.own;
    bo.own = null;
    try {
      const laptop = device(ada);
      const bos = device(bo);
      await join2(laptop, bos);
      const made = (await laptop.ring.prepare(SPACE))!;
      await settle();
      const lockboxes = (await laptop.ring.records(SPACE)).filter((r): r is Lockbox => r.kind === 'lockbox');
      // One lockbox, for Ada: none to a device's key or a box key, and Bo, with no key named, is sealed nothing.
      expect(lockboxes.map((l) => l.for)).toEqual([lockboxFor(hex(ada.own!))]);
      expect(lockboxes[0]!.seal).toBe(XWING_SEAL);
      expect(openLockbox(lockboxes[0]!, ada.own!)).toEqual(made.key);
      expect(openLockbox(lockboxes[0]!, laptop.xwing!)).toBeNull();
      expect(await bos.ring.open(SPACE, made.epoch)).toBeNull();
      // His key named later: the same epoch sealed to it as the members change, nothing written.
      bo.own = xwingMake();
      expect(await laptop.ring.sealToNamed()).toBe(1);
      await settle();
      expect(await bos.ring.open(SPACE, made.epoch)).toEqual(made.key);
      expect((await laptop.ring.prepare(SPACE))!.epoch).toBe(made.epoch);
      // An epoch sealed to each device before people had keys: still opened, and sealed to their keys with no new epoch.
      const old = device(ada);
      const olds = device(bo);
      const before = makeEpoch(WS, SPACE, old.signing, [{ id: made.epoch, key: made.key }]);
      const boxes = [old.xwing!, olds.xwing!].map((k) => makeLockbox(WS, SPACE, before.epoch.id, before.key, hex(k), old.signing));
      await join2(old, olds);
      await old.ring.take(old.links[0] as unknown as PeerLink, { type: 'space-keys', records: [before.epoch, ...boxes] });
      await settle();
      expect(await olds.ring.open(SPACE, before.epoch.id)).toEqual(before.key);
      expect(await old.ring.sealToNamed()).toBe(2);
      expect((await old.ring.prepare(SPACE))!.epoch).toBe(before.epoch.id);
    } finally {
      bo.own = was;
    }
  });

  it('are sealed to the device that made them where its identity has named no key, so that it opens them once started again (0868, step 7)', async () => {
    world.devices = [];
    world.sealed = true;
    world.policy = policyWith({ t: 'space', id: SPACE, audience: [ada.id, bo.id] });
    const [adas, bos] = [ada.own, bo.own];
    ada.own = null;
    bo.own = null;
    try {
      const laptop = device(ada);
      device(bo);
      const made = (await laptop.ring.prepare(SPACE))!;
      expect((await laptop.ring.records(SPACE)).filter((r): r is Lockbox => r.kind === 'lockbox').map((l) => l.for)).toEqual([lockboxFor(hex(laptop.xwing!))]);
      // Started again: what it opened was in memory alone. It opens the same epoch, and seals under it still.
      const again = restarted(laptop);
      expect(await again.open(SPACE, made.epoch)).toEqual(made.key);
      expect((await again.prepare(SPACE))!.epoch).toBe(made.epoch);
      expect(await again.keyAwaitedSince()).toBeNull();
      // Their keys named later: the same epoch sealed to them.
      ada.own = xwingMake();
      bo.own = xwingMake();
      expect(await again.sealToNamed()).toBe(2);
      expect((await again.prepare(SPACE))!.epoch).toBe(made.epoch);
      // A device with no key to seal to at all makes no epoch, and says it waits.
      ada.own = null;
      world.devices = [];
      const bare = device(ada, { xwing: false });
      expect(await bare.ring.prepare(SPACE)).toBeNull();
      expect(await bare.ring.records(SPACE)).toEqual([]);
      expect(await bare.ring.keyAwaitedSince()).not.toBeNull();
    } finally {
      [ada.own, bo.own] = [adas, bos];
    }
  });

  it('are made anew, following those that open, where the latest is sealed for no one (0868, step 7)', async () => {
    world.devices = [];
    world.sealed = true;
    world.policy = policyWith({ t: 'space', id: SPACE, audience: [ada.id, bo.id] });
    const laptop = device(ada);
    const phone = device(ada);
    const bos = device(bo);
    const first = (await laptop.ring.prepare(SPACE))!;
    // As one made from 0871 until this: an epoch following the first, and no lockbox of it anywhere.
    const lost = makeEpoch(WS, SPACE, phone.signing, [{ id: first.epoch, key: first.key }]);
    await join2(laptop, phone);
    await laptop.ring.take(laptop.links[0] as unknown as PeerLink, { type: 'space-keys', records: [lost.epoch] });
    await settle();
    expect(await laptop.ring.open(SPACE, lost.epoch.id)).toBeNull();
    const next = (await laptop.ring.prepare(SPACE))!;
    expect([first.epoch, lost.epoch.id]).not.toContain(next.epoch);
    expect(((await laptop.ring.records(SPACE)).find((r) => r.kind === 'epoch' && r.id === next.epoch) as { after: string[] }).after).toEqual([first.epoch]);
    await settle();
    // Settled on by each device, with no epoch more, and opened by every reader, with what came before.
    await join2(phone, bos);
    for (const d of [laptop, phone, bos]) {
      expect((await d.ring.prepare(SPACE))!.epoch).toBe(next.epoch);
      expect(await d.ring.open(SPACE, first.epoch)).toEqual(first.key);
    }
    expect((await laptop.ring.records(SPACE)).filter((r) => r.kind === 'epoch')).toHaveLength(3);
  });

  it('are waited for, and it is said since when, where the latest is sealed for someone else (0777, 0868 step 7)', async () => {
    world.devices = [];
    world.sealed = true;
    world.policy = policyWith({ t: 'space', id: SPACE, audience: [ada.id, bo.id] });
    const was = bo.own;
    bo.own = null;
    try {
      const laptop = device(ada);
      const bos = device(bo);
      const made = (await laptop.ring.prepare(SPACE))!;
      await join2(laptop, bos);
      expect(await bos.ring.keyAwaitedSince()).toBeNull();
      const before = Date.now();
      expect(await bos.ring.prepare(SPACE)).toBeNull();
      const since = await bos.ring.keyAwaitedSince();
      expect(since).toBeGreaterThanOrEqual(before);
      // Asked again: since the first time. And no epoch made meanwhile.
      expect(await bos.ring.prepare(SPACE)).toBeNull();
      expect(await bos.ring.keyAwaitedSince()).toBe(since);
      expect((await bos.ring.records(SPACE)).filter((r) => r.kind === 'epoch')).toHaveLength(1);
      // Its key come: sealed under, and waited for no more.
      bo.own = xwingMake();
      await laptop.ring.sealToNamed();
      await settle();
      expect((await bos.ring.prepare(SPACE))!.epoch).toBe(made.epoch);
      expect(await bos.ring.keyAwaitedSince()).toBeNull();
      // Not of a space its person reads no more.
      bo.own = null;
      const other = device(bo);
      await join2(laptop, other);
      expect(await other.ring.prepare(SPACE)).toBeNull();
      world.policy = policyWith({ t: 'space', id: SPACE, audience: [ada.id] });
      expect(await other.ring.keyAwaitedSince()).toBeNull();
    } finally {
      bo.own = was;
    }
  });

  it('kept by carriers in a sealed workspace: epochs and xwing-2 lockboxes, never X25519 ones, given back to a reader who missed them (0755)', async () => {
    world.devices = [];
    world.sealed = true;
    world.policy = policyWith({ t: 'space', id: SPACE, audience: [ada.id, bo.id] });
    const laptop = device(ada, { xwing: true });
    const bos = device(bo, { xwing: true });
    const bosWaiting = device(bo, { owns: [] });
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
    // Bo's device, which never met Ada's, takes its key from the server; one of his that has his own key not yet does not.
    await join2(bos, server);
    expect(await bos.ring.open(SPACE, made.epoch)).toEqual(made.key);
    await join2(bosWaiting, server);
    expect(await bosWaiting.ring.open(SPACE, made.epoch)).toBeNull();
    // A carrier keeps only what a reader's key made: an epoch by Cy's is not carried on.
    const theirs = makeEpoch(WS, SPACE, cys.signing, [{ id: made.epoch, key: made.key }]);
    const fromCy = server.links.find((l) => l.to === laptop) ?? laptop.links.find((l) => l.to === server)!;
    await server.ring.take(fromCy as unknown as PeerLink, { type: 'space-keys', records: [theirs.epoch] });
    expect((await server.ring.records(SPACE)).some((r) => r.kind === 'epoch' && r.id === theirs.epoch.id)).toBe(false);
  });

  it('sealed to a reader’s own key named after them, which carriers give a reader who was away (0777, 0871, 1041)', async () => {
    world.devices = [];
    world.sealed = true;
    world.policy = policyWith({ t: 'space', id: SPACE, audience: [ada.id, bo.id] });
    const was = bo.own;
    bo.own = null;
    try {
      const laptop = device(ada);
      const bos = device(bo);
      const server = device(null, { carries: true });
      await join2(laptop, server);
      // Sealed while Bo's identity has named no key of his: nothing for him.
      const made = (await laptop.ring.prepare(SPACE))!;
      await settle();
      expect(await laptop.ring.sealToNamed()).toBe(0);
      // Named while his device is away: where Bo reads the space no more, nothing is sealed to it.
      bo.own = xwingMake();
      world.policy = policyWith({ t: 'space', id: SPACE, audience: [ada.id] });
      expect(await laptop.ring.sealToNamed()).toBe(0);
      // Where he reads it, the latest epoch is sealed to it as the members change, with nothing written (0871), and carried.
      world.policy = policyWith({ t: 'space', id: SPACE, audience: [ada.id, bo.id] });
      expect(await laptop.ring.sealToNamed()).toBe(1);
      await settle();
      const forBo = (await server.ring.records(SPACE)).find((r): r is Lockbox => r.kind === 'lockbox' && r.epoch === made.epoch && r.for === lockboxFor(hex(bo.own!)));
      expect(forBo?.seal).toBe(XWING_SEAL);
      // Bo's device, back, meets the server alone: its key is there.
      await join2(bos, server);
      expect(await bos.ring.open(SPACE, made.epoch)).toEqual(made.key);
      // Done once: nothing more to seal.
      expect(await laptop.ring.sealToNamed()).toBe(0);
    } finally {
      bo.own = was;
    }
  });

  it('open after a recovery that let go of every device that read them, from what a carrier kept of what they made (0806)', async () => {
    world.devices = [];
    world.sealed = true;
    world.policy = policyWith({ t: 'space', id: SPACE, audience: [ada.id] });
    const laptop = device(ada);
    const server = device(null, { carries: true });
    await join2(laptop, server);
    const was = ada.own!;
    try {
      // Ada alone reads the space: its epoch and lockboxes made by her laptop, carried by the server.
      const made = (await laptop.ring.prepare(SPACE))!;
      await settle();
      // Her laptop lost, and let go of in her recovery, which opened the key she had and named a new one: the laptop's
      // signing key no one's now.
      world.devices = world.devices.filter((d) => d !== laptop);
      laptop.links = [];
      server.links = [];
      ada.own = xwingMake();
      // Known only as no one's: what it made is not taken from the server, and nothing opens.
      const before = device(ada, { owns: [ada.own, was] });
      await join2(before, server);
      expect(await before.ring.records(SPACE)).toEqual([]);
      // Known as once hers (who.ts, cut): taken as hers then, and her key of before opens the space.
      world.devices = world.devices.filter((d) => d !== before);
      server.links = [];
      world.once.set(hex(laptop.signing), ada.id);
      const anew = device(ada, { owns: [ada.own, was] });
      await join2(anew, server);
      expect(await anew.ring.open(SPACE, made.epoch)).toEqual(made.key);
      // Not a head to seal under, its maker no reader now: the next sealing follows it with a new epoch.
      const next = (await anew.ring.prepare(SPACE))!;
      expect(next.epoch).not.toBe(made.epoch);
      expect(await anew.ring.open(SPACE, next.epoch)).toEqual(next.key);
    } finally {
      ada.own = was;
      world.once.clear();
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
    const cyBox = lockboxFor(hex(cy.own!));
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
    const cyBox2 = lockboxFor(hex(cy.own!));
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
