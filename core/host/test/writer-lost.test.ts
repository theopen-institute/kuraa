// The writer lost, and a device that joins late (1013; found by the review of 23 December): real identities and real
// checkpointing, on copies that pass each other their records.
import { afterEach, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import crypto from 'hypercore-crypto';
import { Identity } from '../src/peers/identity.js';
import { Checkpointing } from '../src/peers/checkpointing.js';
import { checkpointId } from '../src/peers/checkpoints.js';
import { checkpointMessage, recordKey, revokeKeyMessage, sign } from '../src/peers/records.js';
import { identityId, incept, rotate, type KeyEvent } from '../src/peers/kel.js';
import type { Person } from '../src/peers/person.js';
import type { WorkspaceIdentity } from '../src/peers/config.js';
import { repositoryAt } from '../src/repositoryAt.js';

type Key = ReturnType<typeof crypto.keyPair>;
const hex = (k: { publicKey: Buffer }) => k.publicKey.toString('hex');
const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); });

interface P { person: Person; key: Key; recovery: Key; events: KeyEvent[] }
function someone(name: string): P {
  const key = crypto.keyPair(), recovery = crypto.keyPair();
  const icp = incept(key, recovery);
  const events: KeyEvent[] = [icp];
  return { key, recovery, events, person: { id: identityId(icp), name, events, publicKey: key.publicKey, secretKey: key.secretKey } as unknown as Person };
}
const BOX = 'cd'.repeat(32);
async function copy(ws?: WorkspaceIdentity, pin?: string | null) {
  const dir = mkdtempSync(join(tmpdir(), 'kuraa-writer-'));
  dirs.push(dir);
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
  const id = new Identity(repositoryAt(dir), join(dir, '.git', 'kuraa'));
  if (ws) await id.adopt(ws); else await id.found();
  if (pin) await id.setPin(pin);
  const self = hex(await id.deviceKey());
  return { id, self };
}
type Copy = Awaited<ReturnType<typeof copy>>;
const writerOf = (c: Copy, key: Key) => new Checkpointing({ identity: c.id, self: () => c.self, signing: async () => key as never, mayWrite: () => true, told: async () => undefined, log: () => undefined });
const give = async (from: Copy, to: Copy) => { await to.id.takeRecords(JSON.parse(JSON.stringify(await from.id.records()))); };
async function meet(a: Copy, b: Copy) { await give(a, b); await give(b, a); }
async function says(c: Copy, p: P, key: Key) {
  await c.id.signsWith(key as never);
  await c.id.publishIdentity(p.events);
  await c.id.vouch(p.person, key as never, { box: BOX });
}
const revokeBy = async (c: Copy, p: P, key: Key, o = {}) =>
  c.id.revokeKey(p.person.id, hex(p.key), hex(key), sign(revokeKeyMessage(hex(key)), p.key as never, 'identity'), [], { secret: false, ...o });

/** Ada's workspace on her laptop (the writer) and her phone, both settled. */
async function adas() {
  const ada = someone('Ada');
  const [laptopKey, phoneKey] = [crypto.keyPair(), crypto.keyPair()];
  const laptop = await copy();
  await says(laptop, ada, laptopKey);
  await laptop.id.ensureGenesis(ada.person.id, laptopKey as never, true);
  const ws = (await laptop.id.workspace())!;
  const phone = await copy(ws, await laptop.id.pin());
  await says(phone, ada, phoneKey);
  await meet(laptop, phone);
  const lw = writerOf(laptop, laptopKey), pw = writerOf(phone, phoneKey);
  expect(await lw.writeNow()).not.toBeNull();
  await meet(laptop, phone);
  expect((await phone.id.settled()).tail).toEqual([]);
  expect((await pw.settling()).writer).toBe('elsewhere');
  return { ada, laptop, phone, laptopKey, phoneKey, lw, pw, ws };
}

const keyOf = (w: Checkpointing) => (w as unknown as { ctx: { signing(): Promise<Key> } }).ctx.signing();

describe('the writer lost', () => {
  it('its key revoked by the owner’s other device: that device becomes the writer by itself', async () => {
    const { ada, phone, laptopKey, pw } = await adas();
    await revokeBy(phone, ada, laptopKey, { lost: true });
    expect((await phone.id.settled()).notes).toEqual([`o:${hex(laptopKey)}`]);
    const wrote = await pw.writeNow();
    expect(wrote, 'the phone writes, as the writer’s key is revoked').not.toBeNull();
  });
  it('its key left behind by a recovery: the device recovered on becomes the writer by itself', async () => {
    const { ada, phone, phoneKey, pw } = await adas();
    const next = crypto.keyPair();
    ada.events.push(rotate(ada.events, ada.recovery, next, [hex(phoneKey)]));
    ada.key = ada.recovery;
    await phone.id.publishIdentity(ada.events);
    expect((await phone.id.settled()).notes).toHaveLength(1);
    expect(await pw.writeNow(), 'the phone writes, as the writer’s key was left behind').not.toBeNull();
  });
  it('its last checkpoint naming a record that never comes: signed out, the owner’s other device goes on past it', async () => {
    const { ada, phone, laptop, laptopKey, pw } = await adas();
    const last = (await laptop.id.settled()).chain.at(-1)!;
    const placed = [`p:${'ef'.repeat(32)}`], state = 'ab'.repeat(32);
    const cid = checkpointId(last.id, placed, state);
    await laptop.id.decide('checkpoint', cid, { placed, state, previous: last.id, signer: hex(laptopKey), proof: sign(checkpointMessage((await laptop.id.workspace())!.id, cid), laptopKey as never, 'device') });
    await give(laptop, phone);
    expect((await phone.id.settled()).waitingFor).toBe(placed[0]);
    // While the laptop's term stands, no one writes beside it (what it settled meanwhile would be put out).
    expect(await pw.writeNow()).toBeNull();
    await revokeBy(phone, ada, laptopKey, { lost: true });
    expect((await pw.writeNow())?.appoints?.n).toBe(2);
    expect((await pw.settling()).writer).toBe('here');
    expect((await phone.id.settled()).waitingFor).toBeNull();
  });
});

describe('a device that joins later', () => {
  it('holds every record the chain places, whoever passed them on and is out since', async () => {
    const { ada, laptop, laptopKey, lw, ws } = await adas();
    // Bo, in, with a tablet he revokes from his computer; settled; then Bo is taken out.
    const bo = someone('Bo');
    const [boKey, tabletKey] = [crypto.keyPair(), crypto.keyPair()];
    const bos = await copy(ws, await laptop.id.pin());
    await says(bos, bo, boKey);
    const tablet = await copy(ws, await laptop.id.pin());
    await says(tablet, bo, tabletKey);
    await meet(bos, tablet);
    await laptop.id.adminOp({ t: 'grant', group: 'workspace', who: bo.person.id, role: 'member' }, laptopKey as never);
    await meet(laptop, bos);
    await revokeBy(bos, bo, tabletKey);
    await meet(laptop, bos);
    await lw.writeNow();
    expect((await laptop.id.settled()).keys).toContain(`o:${hex(tabletKey)}`);
    await laptop.id.adminOp({ t: 'revoke', group: 'workspace', who: bo.person.id, cutoff: [] } as never, laptopKey as never);
    await lw.writeNow();
    const chain = (await laptop.id.settled()).chain.length;
    // Ada's new computer, joining now, is sent everything.
    const late = await copy(ws, await laptop.id.pin());
    const lateKey = crypto.keyPair();
    await says(late, ada, lateKey);
    for (let i = 0; i < 4; i++) await meet(laptop, late);
    const read = await late.id.settled();
    const missing = (await laptop.id.records()).map(recordKey);
    const has = new Set((await late.id.records()).map(recordKey));
    expect({ waitingFor: read.waitingFor, chain: read.chain.length, lacks: missing.filter((k) => !has.has(k)).length }).toEqual({ waitingFor: null, chain, lacks: 0 });
  });
});

describe('who writes', () => {
  it('a writer away, its key the owner’s still, is not taken over from: what it settles meanwhile stays', async () => {
    const { phone, phoneKey, pw } = await adas();
    await phone.id.adminOp({ t: 'grant', group: 'workspace', who: someone('Dee').person.id, role: 'member' }, phoneKey as never);
    expect(await pw.writeNow()).toBeNull();
    expect(await pw.settling()).toMatchObject({ writer: 'elsewhere', ownersOther: true });
    expect((await phone.id.settled()).tail).toHaveLength(1);
  });
  it('the writer that notes its own key as signed out is no longer the writer', async () => {
    const { ada, laptop, laptopKey, phone, lw, pw } = await adas();
    await revokeBy(phone, ada, laptopKey, { lost: true });
    await give(phone, laptop);
    await lw.writeNow();
    expect((await laptop.id.settled()).tail).toEqual([]);
    await give(laptop, phone);
    const at = (await phone.id.settled()).chain.length;
    // Someone let in by the phone; the revoked laptop places it all the same, and every device follows.
    await phone.id.adminOp({ t: 'grant', group: 'workspace', who: someone('Dee').person.id, role: 'member' }, (await keyOf(pw)) as never);
    await give(phone, laptop);
    const more = await lw.writeNow();
    if (more) await give(laptop, phone);
    expect((await phone.id.settled()).chain.length, 'a checkpoint by the revoked key, after its revocation, followed').toBe(at);
  });
  it('a device that reads the first checkpoint otherwise begins no chain of its own by itself', async () => {
    const ada = someone('Ada');
    const [laptopKey, phoneKey] = [crypto.keyPair(), crypto.keyPair()];
    const laptop = await copy();
    await says(laptop, ada, laptopKey);
    await laptop.id.ensureGenesis(ada.person.id, laptopKey as never, true);
    const ws = (await laptop.id.workspace())!;
    const phone = await copy(ws, await laptop.id.pin());
    await says(phone, ada, phoneKey);
    await meet(laptop, phone);
    const placed = (await laptop.id.settled()).tail.map((r) => (r.kind === 'vouch' ? `c:${r.person}${r.subject}${r.personKey}` : recordKey(r)));
    const state = 'ab'.repeat(32), key = hex(laptopKey);
    const cid = checkpointId(null, placed, state, { n: 1, key });
    await laptop.id.decide('checkpoint', cid, { placed, state, n: 1, signer: key, proof: sign(checkpointMessage(ws.id, cid), laptopKey as never, 'device') });
    await give(laptop, phone);
    expect((await phone.id.settled()).disagrees).toEqual([cid]);
    expect(await writerOf(phone, phoneKey).writeNow(), 'a rival first checkpoint, unasked').toBeNull();
  });
});

describe('two devices of the owner’s, each writing before they meet', () => {
  // As at an update that begins the chain again (0.37), each device opening apart: found by the audit of 23 December.
  it('read one writer between them, and it is no dispute', async () => {
    const ada = someone('Ada');
    const [laptopKey, phoneKey] = [crypto.keyPair(), crypto.keyPair()];
    const laptop = await copy();
    await says(laptop, ada, laptopKey);
    await laptop.id.ensureGenesis(ada.person.id, laptopKey as never, true);
    const phone = await copy((await laptop.id.workspace())!, await laptop.id.pin());
    await says(phone, ada, phoneKey);
    await meet(laptop, phone);
    const lw = writerOf(laptop, laptopKey), pw = writerOf(phone, phoneKey);
    expect((await lw.writeNow())?.appoints?.n).toBe(1);
    // Said to on each, apart: neither takes it up by itself but the one that made the genesis.
    expect((await pw.writeNow(true))?.appoints?.n).toBe(1);
    await meet(laptop, phone);
    const [ls, ps] = [await lw.settling(), await pw.settling()];
    expect([ls.writer, ps.writer].sort()).toEqual(['elsewhere', 'here']);
    expect([ls.dispute, ps.dispute]).toEqual([undefined, undefined]);
    expect((await laptop.id.settled()).tail).toEqual([]);
    expect((await phone.id.settled()).tail).toEqual([]);
  });
});

describe('a late device, further', () => {
  async function bosRevocationPlaced(leaves: boolean) {
    const w = await adas();
    const { laptop, laptopKey, lw, ws, ada } = w;
    const bo = someone('Bo');
    const [boKey, tabletKey] = [crypto.keyPair(), crypto.keyPair()];
    const bos = await copy(ws, await laptop.id.pin());
    await says(bos, bo, boKey);
    const tablet = await copy(ws, await laptop.id.pin());
    await says(tablet, bo, tabletKey);
    await meet(bos, tablet);
    await laptop.id.adminOp({ t: 'grant', group: 'workspace', who: bo.person.id, role: 'admin' }, laptopKey as never);
    await meet(laptop, bos);
    await revokeBy(bos, bo, tabletKey);
    await meet(laptop, bos);
    await lw.writeNow();
    if (leaves) {
      await laptop.id.adminOp({ t: 'revoke', group: 'workspace', who: bo.person.id, cutoff: [] } as never, laptopKey as never);
      await lw.writeNow();
    }
    const late = await copy(ws, await laptop.id.pin());
    const lateKey = crypto.keyPair();
    await says(late, ada, lateKey);
    for (let i = 0; i < 4; i++) await meet(laptop, late);
    return { ...w, bo, bos, boKey, late, lateKey };
  }
  it('Bo still in: the late device reads the whole chain', async () => {
    const { laptop, late } = await bosRevocationPlaced(false);
    expect((await late.id.settled()).waitingFor).toBeNull();
    expect((await late.id.settled()).chain.length).toBe((await laptop.id.settled()).chain.length);
  });
  it('Bo out, the old writer gone: the owner’s new computer can settle anything', async () => {
    const w = await bosRevocationPlaced(true);
    const { late, lateKey } = w;
    const { ada, laptopKey } = w;
    const lw2 = writerOf(late, lateKey);
    expect((await late.id.settled()).waitingFor).toBeNull();
    await revokeBy(late, ada, laptopKey, { lost: true });
    expect(await lw2.writeNow(true)).not.toBeNull();
    expect((await lw2.settling()).writer).toBe('here');
  });
  it('the late device reads the same people in as the others', async () => {
    for (let go = 0; go < 6; go++) {
      const w = await bosRevocationPlaced(false);
      const { laptop, phone, phoneKey, lw, bo, bos, boKey, ws, ada } = w;
      await meet(laptop, phone); await meet(laptop, bos);
      // Bo, an admin, lets Dee in; settled. Ada's phone, apart, took Bo out: it comes after, and is settled after.
      const dee = someone('Dee').person.id;
      await bos.id.adminOp({ t: 'grant', group: 'workspace', who: dee, role: 'member' }, boKey as never);
      await phone.id.adminOp({ t: 'revoke', group: 'workspace', who: bo.person.id, cutoff: [] } as never, phoneKey as never);
      await give(bos, laptop); await lw.writeNow();
      await give(phone, laptop); await lw.writeNow();
      const late = await copy(ws, await laptop.id.pin());
      await says(late, ada, crypto.keyPair());
      for (let i = 0; i < 4; i++) await meet(laptop, late);
      const there = (await laptop.id.policy()).role(dee), here = (await late.id.policy()).role(dee);
      expect({ go, late: here }).toEqual({ go, late: there });
    }
  }, 60_000);
});
