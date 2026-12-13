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
import { makeOp, type PolicyEntry, type PolicyOp } from '../src/peers/policyOps.js';
import type { Policy } from '../src/peers/policy.js';
import type { Identity } from '../src/peers/identity.js';
import type { PeerLink } from '../src/peers/link.js';
import { checkMessage } from '../src/peers/messages.js';
import { SpaceKeyring } from '../src/peers/spaceKeyring.js';
import { epochId, makeEpoch, makeLockbox, openBack, openLockbox, readSpaceKeyRecord, SpaceKeys, type BoxPair } from '../src/peers/spaceKeys.js';
import { evaluate, startAfter } from './policyOf.js';

const WS = 'cd'.repeat(16);
const SPACE = 'e'.repeat(32);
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

/** A person: an identity's ID and key, and a backup key. */
const person = () => ({ key: crypto.keyPair(), id: crypto.keyPair().publicKey.toString('hex'), backup: box() });
const ada = person();
const bo = person();
const cy = person();

/** The policy: Ada the owner, Bo and Cy members, and ops after. */
function policyWith(...ops: PolicyOp[]): Policy {
  const entries: PolicyEntry[] = [];
  const personOf = (k: string) => [ada, bo, cy].find((p) => hex(p.key) === k)?.id ?? null;
  const ctx = () => ({ workspace: WS, pin: entries[1]?.id ?? null, personOf });
  const add = (op: PolicyOp) => entries.push(makeOp(WS, op, op.t === 'genesis' ? [] : evaluate(entries, ctx()).heads, ada.key));
  add({ t: 'genesis', admins: [ada.id], legacy: false });
  entries.push(startAfter(WS, entries[0]!, ada.key));
  add({ t: 'grant', group: 'workspace', who: bo.id, role: 'member' });
  add({ t: 'grant', group: 'workspace', who: cy.id, role: 'member' });
  for (const op of ops) add(op);
  return evaluate(entries, ctx());
}

/** A device of a person: its signing key, its box key, and its keyring. */
interface Device {
  of: ReturnType<typeof person>;
  signing: { publicKey: Buffer; secretKey: Buffer };
  box: BoxPair;
  ring: SpaceKeyring;
  links: FakeLink[];
}

/** What every device knows of the workspace: one policy and one set of devices, changed by the test. */
const world = { policy: policyWith({ t: 'space', id: SPACE, audience: [ada.id, bo.id] }), devices: [] as Device[] };

const sealing = () => {
  const people = new Map<string, { boxes: string[]; backup: string | null }>();
  const personOfKey = new Map<string, string>();
  for (const d of world.devices) {
    personOfKey.set(hex(d.signing), d.of.id);
    const e = people.get(d.of.id) ?? { boxes: [], backup: hex(d.of.backup) };
    e.boxes.push(hex(d.box));
    people.set(d.of.id, e);
  }
  return { people, personOfKey };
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

function device(of: ReturnType<typeof person>): Device {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-space-keys-'));
  dirs.push(dir);
  const d = { of, signing: crypto.keyPair(), box: box(), links: [] as FakeLink[] } as unknown as Device;
  const identity = { policy: async () => world.policy, sealing: async () => sealing() } as unknown as Identity;
  d.ring = new SpaceKeyring({
    stateDir: () => dir,
    workspace: () => WS,
    identity,
    personOfDevice: (k) => world.devices.find((x) => hex(x.signing) === k)?.of.id ?? null,
    links: () => d.links as unknown as PeerLink[],
    signingKeyNow: async () => d.signing,
    box: async () => d.box,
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
    // A lockbox opens only for its box key, and only to its epoch's key: one naming another epoch gives nothing.
    const b = box();
    const l = makeLockbox(WS, SPACE, first.epoch.id, first.key, hex(b), signer);
    expect(openLockbox(l, b)).toEqual(first.key);
    expect(openLockbox(l, box())).toBeNull();
    const lie = makeLockbox(WS, SPACE, first.epoch.id, second.key, hex(b), signer);
    expect(openLockbox(lie, b)).toBeNull();
    expect(epochId(WS, SPACE, first.key)).toBe(first.epoch.id);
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
    expect(new Set(lockboxes.map((l) => l.for))).toEqual(new Set([hex(laptop.box), hex(phone.box), hex(bos.box), hex(ada.backup), hex(bo.backup)]));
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
    expect(all.filter((r) => r.kind === 'lockbox' && r.epoch === second.epoch).map((r) => r.kind === 'lockbox' && r.for)).not.toContain(hex(bos.box));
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
    expect(await anew.ring.recover(ada.backup)).toBe(1);
    expect(await anew.ring.open(SPACE, made.epoch)).toEqual(made.key);
    await settle();
    // Not a new epoch: the old one's lockboxes are all for those who still read (the lost device's box key, no more,
    // is not; so the next sealing makes one).
    const next = (await anew.ring.prepare(SPACE))!;
    expect(next.epoch).not.toBe(made.epoch);
    await settle();
    expect(await bos.ring.open(SPACE, next.epoch)).toEqual(next.key);
  });
});
